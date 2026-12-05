// -----------------------------------------------------------------------------
// The `overview` widget: what is shown is what was added in Gladys, under the
// name given in Gladys, in the language asked, within the budget of the core,
// and each block can be hidden.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { CONFIG, createAll, createWorld, deviceOf } from './helpers/world.js';

const plain = (value) => JSON.parse(JSON.stringify(value).replace(/[\u00a0\u202f]/g, ' '));

async function world(t, options = {}) {
  const w = await createWorld(options);
  t.after(() => w.app.stop());
  return w;
}

const content = async (w, language = 'en', settings = {}) => {
  const { success, data } = await w.fake.widgetGet('overview', { language, settings });
  assert.equal(success, true);
  return plain(data.content);
};

test('the widget shows the totals, the last expense and the friends and groups added', async (t) => {
  const w = await world(t);
  await createAll(w);
  for (const language of ['en', 'fr', 'de', 'es']) {
    assert.deepEqual(validateWidgetContent(await content(w, language)), [], language);
  }
  const data = await content(w, 'fr');
  const status = data.components.find((c) => c.type === 'status');
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value, item.color]),
    [
      ['Vous devez', '12,50 €', 'danger'],
      ['On vous doit', '27,30 €', 'success'],
      ['Dernière dépense', 'Courses Biocoop · 45,00 €', 'neutral'],
    ],
  );
  const list = data.components.find((c) => c.type === 'card-list');
  assert.deepEqual(
    list.items.map((item) => [item.title, item.subtitle, item.badge?.text, item.badge?.color]),
    [
      ['Camille Durand', 'vous doit', '20,00 €', 'success'],
      ['Léo Bernard', 'vous devez', '12,50 €', 'danger'],
      ['Coloc rue des Lilas', 'Groupe · vous doit', '7,50 €', 'success'],
      ['Bob Petit', 'vous doit', '7,30 €', 'success'],
      ['Sam', 'réglé', undefined, undefined],
      ['Week-end Annecy', 'Groupe · réglé', undefined, undefined],
      ['Vacances 2025', 'Groupe · réglé', undefined, undefined],
    ],
  );
  assert.match(data.components.at(-1).text, /^Splitwise · Lu le 05\/12 10:00/);
});

test('the widget uses the name given in Gladys, and hides the blocks turned off', async (t) => {
  const w = await world(t);
  const friend = deviceOf(w, 'friend', 1000002);
  await w.fake.deviceCreated({ ...friend, name: 'Coloc Camille' });
  let data = await content(w, 'en');
  assert.deepEqual(
    data.components.find((c) => c.type === 'card-list').items.map((item) => item.title),
    ['Coloc Camille'],
  );
  data = await content(w, 'en', { show_last_expense: false, show_friends: false });
  assert.equal(data.components.find((c) => c.type === 'status').items.length, 2);
  assert.equal(
    data.components.find((c) => c.type === 'card-list'),
    undefined,
  );
});

test('the widget before any answer', async (t) => {
  const down = await world(t, { config: { ...CONFIG, api_key: 'wrong' } });
  assert.deepEqual((await content(down, 'de')).components, [
    { type: 'text', variant: 'heading', text: 'Splitwise antwortet nicht' },
  ]);
});
