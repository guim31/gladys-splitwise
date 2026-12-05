// -----------------------------------------------------------------------------
// Small persistence under /data (the only writable path of the container): the
// expenses already seen (so a restart fires no scene trigger twice), the last
// expense, and the expenses the scene action created or tried to create in
// the last 24 hours (its cap, and the requests never replayed). Losing the
// file is harmless for the triggers (the next reading is the new starting
// point); the cap of the scene action then starts again from zero.
// -----------------------------------------------------------------------------

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'splitwise-store' });
const FILE_NAME = 'splitwise.json';

export class Store {
  constructor(directory = process.env.SPLITWISE_DATA_DIR || '/data') {
    this.directory = directory;
    this.path = join(directory, FILE_NAME);
    this.pending = null;
    this.writing = null;
    // A failing disk would fail every save: logged once, then at debug.
    this.writeFailed = false;
  }

  async load() {
    try {
      const data = JSON.parse(await readFile(this.path, 'utf8'));
      return data && typeof data === 'object' ? data : {};
    } catch (err) {
      if (err.code !== 'ENOENT') {
        logger.warn(`Cannot read ${this.path}: ${err.message}`);
      }
      return {};
    }
  }

  // Writes are coalesced and atomic (temporary file + rename): a crash never
  // leaves half a JSON file behind.
  save(data) {
    this.latest = data;
    if (!this.pending) {
      // Chained after the write in progress, if any: one writer at a time.
      this.pending = (this.writing ?? Promise.resolve()).then(async () => {
        const snapshot = this.latest;
        this.pending = null;
        try {
          await mkdir(this.directory, { recursive: true });
          const temporary = `${this.path}.tmp`;
          await writeFile(temporary, JSON.stringify(snapshot));
          await rename(temporary, this.path);
          if (this.writeFailed) {
            this.writeFailed = false;
            logger.info(`${this.path} written again`);
          }
        } catch (err) {
          if (this.writeFailed) {
            logger.debug(`Cannot write ${this.path}: ${err.message}`);
          } else {
            this.writeFailed = true;
            logger.warn(`Cannot write ${this.path}: ${err.message}`);
          }
        }
      });
      this.writing = this.pending;
    }
    return this.pending;
  }

  /**
   * Writes now and rejects when the write fails: for what must be on disk
   * before acting (an attempt of add_expense, before its request leaves).
   */
  saveNow(data) {
    // In the same queue as save(): one writer at a time on the temporary
    // file, and no older snapshot renamed over a newer one.
    const write = (this.writing ?? Promise.resolve()).then(async () => {
      await mkdir(this.directory, { recursive: true });
      const temporary = `${this.path}.tmp`;
      await writeFile(temporary, JSON.stringify(data));
      await rename(temporary, this.path);
    });
    // The queue goes on after a failure; the caller gets the rejection.
    this.writing = write.catch(() => {});
    return write;
  }

  /** Resolves once every write requested so far is on disk. */
  flush() {
    return this.writing ?? Promise.resolve();
  }
}
