# Splitwise

Sus saldos de [Splitwise](https://www.splitwise.com) en Gladys Assistant: lo
que usted debe, lo que le deben, el saldo con cada amigo y en cada grupo, el
último gasto, disparadores de escena para los gastos nuevos y los pagos
recibidos, y una acción de escena que añade un gasto repartido a partes
iguales en un grupo.

Desarrollada sin cuenta de Splitwise: se agradecen los comentarios. La
integración se probó contra un Splitwise simulado que sigue la documentación
oficial de la API, no contra el servicio real. Sin afiliación con Splitwise.

## Lo que obtiene

- Un dispositivo **Splitwise** para su cuenta: usted debe, le deben, saldo
  total, último gasto (descripción e importe) y su importe solo.
- Un dispositivo por **amigo**: el saldo con ese amigo (positivo: el amigo le
  debe, negativo: usted le debe).
- Un dispositivo por **grupo** seguido: su saldo en ese grupo.
- Un **widget** de panel con los totales, el último gasto y los amigos y
  grupos añadidos.
- Dos **disparadores de escena**: gasto nuevo, pago recibido.
- Dos **acciones de escena**: añadir un gasto (desactivada hasta que la
  active), leer los saldos en una frase.

## Requisitos

- Gladys Assistant 5.1.0 o posterior.
- Una cuenta de Splitwise, y que Gladys pueda llegar a `secure.splitwise.com`
  por Internet (servicio en la nube: nada se ejecuta en su red local).

## Configuración

### Crear una clave de API

1. Inicie sesión en
   [secure.splitwise.com/apps](https://secure.splitwise.com/apps) y pulse
   **Register your application**.
2. Póngale el nombre, la descripción y la dirección que quiera (por ejemplo
   `https://gladysassistant.com`): solo la usa usted.
3. En la página de la aplicación, genere la **clave de API** (API key) y
   cópiela.

La clave da acceso a toda su cuenta de Splitwise: guárdela como una
contraseña. Si se filtra, genere una nueva en la misma página; la antigua deja
de funcionar.

### Ajustes

- **Clave de API**: la clave del paso anterior.
- **Grupos seguidos**: nombres o identificadores de los grupos a seguir,
  separados por comas (por ejemplo `Piso, 12345`). Vacío: todos los grupos.
- **Divisa**: el código de tres letras de los importes mostrados y de los
  gastos añadidos (`EUR`, `USD`, `CHF`…). Vacío: la divisa por defecto de su
  cuenta de Splitwise. Un saldo en otra divisa no se convierte: se deja fuera
  (vea Límites).
- **Intervalo de actualización**: 15, 30 o 60 minutos.
- **Idioma de los textos**: nombres de las funciones (fijados al añadir un
  dispositivo) y textos enviados a las escenas.
- **Permitir que las escenas añadan gastos**: desactivado por defecto (vea
  Acciones de escena).
- **Gastos por 24 horas, como máximo** e **Importe máximo de un gasto**: los
  límites de la acción de escena.

Guarde, pulse **Probar la conexión** y después añada los dispositivos que
desee desde la pestaña **Descubrir**.

## Dispositivos

| Dispositivo | Función                  | Significado                                      |
| ----------- | ------------------------ | ------------------------------------------------ |
| Splitwise   | Usted debe               | Suma de lo que debe a sus amigos                 |
| Splitwise   | Le deben                 | Suma de lo que sus amigos le deben               |
| Splitwise   | Saldo total              | Le deben menos usted debe                        |
| Splitwise   | Último gasto             | Descripción e importe del último gasto           |
| Splitwise   | Importe del último gasto | Su importe, cuando está en la divisa configurada |
| Amigo       | Saldo                    | Positivo: el amigo le debe                       |
| Grupo       | Saldo                    | Positivo: el grupo le debe                       |

Los totales se cuentan sobre sus amigos, como hace Splitwise: todos los grupos
están incluidos. El grupo 0 de Splitwise (gastos fuera de un grupo) no es un
dispositivo; esos saldos están en los amigos.

## Widget del panel

**Saldos de Splitwise** muestra lo que usted debe y lo que le deben, el último
gasto, y los amigos y grupos añadidos (ocho filas como máximo, los saldos
mayores primero): en verde cuando le deben, en rojo cuando usted debe. Cada
bloque puede ocultarse en los ajustes del widget. Los nombres son los dados en
Gladys.

## Disparadores de escena

- **Splitwise: nuevo gasto**: se añadió un gasto que le concierne en un grupo
  seguido o entre amigos. Filtros: el grupo o el amigo, y quién lo añadió
  (usted u otra persona). Variables: descripción, importe, su parte, divisa,
  pagado por, grupo y una frase lista.
- **Splitwise: pago recibido**: un amigo registró un pago a su favor
  («saldar»). Filtro: el amigo. Variables: nombre, importe, divisa y una
  frase.

La primera lectura es el punto de partida: lo que existía antes no dispara
nada. Cada gasto dispara una sola vez, incluso tras un reinicio. Los gastos
añadidos por la acción de escena de abajo no disparan nada: una escena no
puede entrar en bucle con ellos.

## Acciones de escena

- **Splitwise: leer los saldos**: lo que usted debe y lo que le deben, y
  después cada amigo y grupo añadido, en una frase para enviar o leer en voz
  alta. Salidas: la frase, usted debe, le deben, saldo total.
- **Splitwise: añadir un gasto**: un gasto pagado por usted, repartido a
  partes iguales entre todos los miembros del grupo elegido, en la divisa
  configurada. Campos: el grupo, el importe (`12,50` o `12.50`) y una
  descripción. Salidas: una frase, el identificador Splitwise del gasto, el
  importe.

### Añadir un gasto con seguridad

Esta acción escribe en su cuenta de Splitwise, y sus amigos ven el gasto. Por
eso:

- está **desactivada** hasta que la active en la configuración;
- rechaza un importe por encima del importe máximo configurado, y más gastos
  que el número configurado en 24 horas (móviles, conservados tras un
  reinicio);
- el mismo gasto enviado dos veces en dos minutos sale una sola vez, y se
  rechaza durante 24 horas mientras uno anterior no esté confirmado;
- cuando Splitwise no confirma el gasto (tiempo agotado, conexión cortada,
  error del servidor), **nunca se vuelve a enviar**: la acción falla y le
  pide que lo compruebe en Splitwise. Cuenta en el límite de 24 horas.

Cada rechazo aparece en rojo en los registros de la escena, con su motivo.

## Ejemplos de escenas

- El día uno de cada mes a las 9:00, añadir el alquiler del piso compartido:
  acción **añadir un gasto** en el grupo y después enviar su frase por
  mensaje.
- Cuando **nuevo gasto** se dispare con «otra persona», enviar la frase a su
  teléfono.
- Cuando **pago recibido** se dispare, decir la frase en un altavoz.
- Cada domingo por la noche, **leer los saldos** y enviarlos por mensaje.

## Privacidad y datos

La integración solo llama a la API oficial,
`https://secure.splitwise.com/api/v3.0`, con su clave de API:
`get_current_user`, `get_friends`, `get_groups`, `get_expenses` en cada
lectura, y `create_expense` solo cuando se ejecuta la acción de escena. Gladys
guarda la clave; nunca se escribe en los registros.

En `/data` (el volumen de la integración) guarda: los identificadores de los
gastos ya vistos, la descripción y el importe del último gasto, y los gastos
añadidos por la acción de escena en las últimas 24 horas. Los registros
contienen identificadores y tipos de error, nunca nombres, importes ni
descripciones.

Se aplican las [condiciones de la API de Splitwise](https://dev.splitwise.com):
uso personal, no comercial, con límites de frecuencia que Splitwise puede
cambiar.

## Solución de problemas

- **«Splitwise rechaza la clave de API»**: genere una nueva clave en la página
  de su aplicación y péguela de nuevo.
- **«Splitwise pide ir más despacio»**: límite de frecuencia alcanzado; la
  próxima lectura lo vuelve a intentar. Elija un intervalo más largo si se
  repite.
- **Un saldo se queda en 0**: está en otra divisa distinta de la configurada.
- **Falta un grupo**: revise **Grupos seguidos** (los nombres se comparan sin
  distinguir mayúsculas).
- **«Splitwise no confirmó el gasto»**: mire en Splitwise si existe antes de
  volver a lanzar la escena.

Para más detalle, ajuste `LOG_LEVEL=debug` y lea los registros de la
integración.

## Límites

- Una divisa a la vez: sin conversión de los saldos en otras divisas.
- Un gasto nuevo se ve en la lectura siguiente (15 minutos como máximo por
  defecto). Cuando más de 50 gastos cambian entre dos lecturas, los más
  antiguos no disparan nada.
- La acción de escena solo reparte a partes iguales, pagado por usted, entre
  todos los miembros de un grupo.
- Desarrollada y probada sin cuenta de Splitwise, según la documentación de la
  API.
