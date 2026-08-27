# Contador de comentarios para Kick (widget de StreamElements)

Widget personalizado para StreamElements que cuenta en vivo los mensajes del
chat de Kick y los compara contra una meta (ej: `0 / 1000`). El contador se
reinicia solo, aproximadamente, cada stream, y la meta se puede cambiar en
segundos sin tocar código.

## Propósito

Ni Botrix ni StreamElements tienen una forma nativa de contabilizar cuántos
mensajes se escriben en un chat de **Kick** durante un stream, ni de mostrar
ese número como una meta visual tipo `0 / 1000` en el overlay. Este proyecto
resuelve exactamente eso: un contador de comentarios en vivo, pensado para
streamers de Kick que quieren gamificar la participación de su chat (por
ejemplo, desbloquear algo cuando se llega a cierta cantidad de mensajes) sin
depender de un bot externo que no tiene esa función.

## Ventajas

- **No necesita servidor propio ni backend.** Corre entero dentro del
  navegador del overlay (OBS/StreamElements); no hay nada que alquilar,
  desplegar ni mantener corriendo.
- **No pide login, API key ni cuenta de desarrollador.** Se conecta al
  mismo chat público que cualquiera puede ver en la web de Kick.
- **Reinicio automático por stream**, sin tener que acordarse de resetear
  el contador a mano cada vez que se empieza a transmitir.
- **Meta editable en segundos**, desde el panel de ajustes de StreamElements
  o con un comando en el propio chat (`!meta 1500`), sin tocar código.
- **Filtra mensajes de bajo esfuerzo** antes de contarlos: un solo emote,
  palabras repetidas en bucle (`Kappa Kappa Kappa`), texto de "golpear el
  teclado" (`asdasdasd`) — para que el número refleje participación real,
  no spam.
- **Filtra insultos y contenido discriminatorio**, con detección de
  variantes tipo leetspeak (`n1gg4`, `b1tch`), así esos mensajes tampoco
  cuentan como participación "positiva".
- **Se autocorrige si un mensaje ya contado es borrado después** (por un
  moderador, por Botrix o por el AutoMod de Kick): el contador lo resta
  automáticamente en vez de quedarse con un número inflado.
- **100% personalizable**: colores, título, comandos, umbrales de los
  filtros — todo editable desde los ajustes del widget, sin programar.
- **Gratis y de código abierto**: es HTML/CSS/JS plano, se puede leer,
  auditar y modificar libremente.

---

## Cómo usarlo

Las siguientes secciones explican, paso a paso, cómo instalar el widget en
StreamElements y cómo funciona cada una de sus partes.

## Por qué un widget "personalizado" y no Botrix o el bot de StreamElements

Ni Botrix ni StreamElements tienen integración nativa con el chat de **Kick**
(ambos están pensados sobre todo para Twitch/YouTube). Por eso este widget no
depende de esos bots para contar: se conecta directamente al sistema de chat
en vivo que usa la propia web de Kick (un servicio llamado **Pusher**) desde
el navegador donde corre el widget. Botrix y StreamElements pueden seguir
usándose exactamente igual que ahora para moderación, comandos, etc. — este
widget solo agrega el contador.

No hace falta ninguna cuenta de desarrollador, API key personal ni login: es
el mismo canal de chat público que cualquiera puede ver en la web de Kick.

## Qué archivos hay aquí

StreamElements divide un "widget personalizado" en 4 partes. Cada archivo de
esta carpeta corresponde a una pestaña dentro del editor de StreamElements:

| Archivo         | Pestaña en StreamElements |
|------------------|---------------------------|
| `widget.html`    | HTML                      |
| `widget.css`     | CSS                       |
| `widget.js`      | JS                        |
| `fields.json`    | Fields                    |

No hay que instalar nada ni ejecutar nada: es copiar y pegar cada archivo en
su pestaña correspondiente (se explica abajo, paso a paso).

---

## Paso 1 — Crear el widget en StreamElements

1. Entra a https://streamelements.com/ y abre **Overlays** (o el overlay que
   ya usas en OBS).
2. Abre (o crea) el overlay donde quieres que aparezca el contador.
3. En el panel de widgets, busca **"Custom Widget"** (Widget personalizado) y
   arrástralo al overlay.
4. Haz doble clic sobre el widget para abrir el **editor de código**. Vas a
   ver 4 pestañas: `HTML`, `CSS`, `JS`, `Fields`.
5. Copia el contenido de cada archivo de esta carpeta en su pestaña
   correspondiente (tabla de arriba) y reemplaza todo lo que haya por
   defecto.
6. Guarda (`Save`).

## Paso 2 — Conseguir el "Chatroom ID" de tu canal de Kick

El widget necesita un número interno que identifica la sala de chat de tu
canal (no es lo mismo que tu nombre de usuario).

1. Con tu navegador normal (no hace falta estar logueado), visita:
   `https://kick.com/api/v2/channels/TU_USUARIO`
   Reemplaza `TU_USUARIO` por tu nombre de usuario de Kick tal como aparece
   en la URL de tu canal (ej: si tu canal es `kick.com/elrubius`, usa
   `https://kick.com/api/v2/channels/elrubius`).
2. Va a aparecer una página con mucho texto (JSON). Busca en esa página la
   palabra `"chatroom"` (Ctrl+F). Vas a ver algo como:
   ```json
   "chatroom": { "id": 123456, ... }
   ```
3. Ese número (`123456` en el ejemplo) es tu **Chatroom ID**.

> Si esa URL no carga o te bloquea, prueba abrirla en una ventana normal del
> navegador (no incógnito) y espera unos segundos — a veces Kick muestra una
> verificación de seguridad antes de mostrar el JSON.

## Paso 3 — Configurar el widget

De vuelta en el editor de StreamElements, ve a la pestaña **Fields**. Ahí
vas a ver todos los ajustes en una lista simple (sin tocar código):

| Campo | Qué poner |
|---|---|
| **Usuario del canal de Kick** | Tu nombre de usuario de Kick, en minúsculas (ej: `elrubius`) |
| **Chatroom ID de Kick** | El número que conseguiste en el Paso 2 |
| **Meta de comentarios** | El objetivo, ej: `1000` |
| **Título del contador** | El texto que aparece arriba de los números |
| **Usuarios a ignorar** | Nombres de bots separados por coma, para que sus mensajes no sumen (por defecto ya incluye `botrix,streamelements`) |
| **Comando para reiniciar** | Lo que tú escribes en tu propio chat para poner el contador en 0 (por defecto `!resetcontador`) |
| **Comando para cambiar la meta** | Lo que tú escribes para cambiar la meta sin abrir StreamElements, ej. `!meta 1500` |
| **Horas sin mensajes...** | Después de cuántas horas sin chat se asume que empezó un stream nuevo (por defecto 5) |
| **Filtro anti-spam** | Qué tan estricto es el filtro que descarta mensajes repetitivos (0 a 1, por defecto `0.5`) — ver sección dedicada más abajo |
| **Mínimo de palabras** | Cuántas palabras "reales" necesita un mensaje como mínimo para contar (por defecto `3`) |
| **Filtrar insultos y discriminación** | Casilla para activar/desactivar el filtro de groserías/discriminación (por defecto activado) — ver sección dedicada más abajo |
| **Palabras extra a bloquear** | Palabras adicionales que quieras bloquear tú, separadas por coma |
| Colores | Personaliza barra, fondo y texto a tu gusto |
| **Avanzado: Pusher App Key / Cluster** | No los toques salvo que el contador deje de funcionar (ver Solución de problemas) |

Guarda los cambios. El widget debería aparecer en la vista previa del
overlay mostrando `0 / [tu meta]`.

## Paso 4 — Verlo en OBS

Si tu overlay de StreamElements ya está agregado como **Browser Source** en
OBS, no tienes que hacer nada más: el contador va a aparecer solo la próxima
vez que ese overlay se actualice. Si es la primera vez que usas ese overlay
en OBS, agrégalo igual que cualquier otro overlay de StreamElements
(Fuentes → `+` → Fuente de navegador → pega la URL del overlay de
StreamElements).

**Importante:** en las propiedades de esa fuente de navegador en OBS, la
casilla **"Cerrar fuente cuando no esté visible"** (Shutdown source when not
visible) debe estar **desmarcada**. Si está marcada, el contador deja de
recibir mensajes cada vez que cambias de escena y no te des cuenta.

---

## Cómo funciona el reinicio automático por stream

El widget no sabe "cuándo empieza tu stream" de forma directa (Kick no
avisa eso al widget), así que usa un truco simple y confiable:

- Guarda el contador de forma persistente (sobrevive si cierras OBS).
- Cada vez que se carga el overlay, revisa cuánto tiempo pasó desde el
  **último mensaje de chat contado**.
- Si pasaron más horas que las configuradas en "Horas sin mensajes..."
  (5 por defecto), asume que fue un stream distinto y arranca en `0`.
- Si fueron menos horas, sigue sumando donde iba (por si se reinició OBS a
  mitad de stream).

Si alguna vez quieres reiniciarlo a mano (por ejemplo, si empezaste a
transmitir hace menos de esas horas), simplemente escribe el comando de
reinicio (`!resetcontador` por defecto) **en tu propio chat de Kick**. Solo
funciona si lo escribe la cuenta configurada en "Usuario del canal de Kick",
para que nadie más pueda reiniciarlo.

## Cómo cambiar la meta fácilmente

Hay dos formas, ambas simples:

1. **Desde StreamElements:** abre el widget → pestaña `Fields` → cambia
   "Meta de comentarios" → guarda. Se aplica al instante.
2. **Desde el chat, sin salir de Kick:** escribe (solo tú, como streamer)
   `!meta 1500` (o el número que quieras) en tu chat. El widget lo detecta y
   actualiza la meta en el momento.

## Filtro anti-spam (mensajes de bajo esfuerzo)

No todos los mensajes suman. Antes de contar, el widget descarta los que no
aportan una interacción real:

- **Menos del mínimo de palabras no cuenta.** Por defecto hacen falta al
  menos **3** palabras (configurable en "Mínimo de palabras"). Esto
  descarta de paso un solo emote (Kick los envía como un bloque de texto
  sin espacios, aunque en pantalla se vean como imagen), ya que un emote
  solo es 1 "palabra".
- **La misma palabra repetida no cuenta.** `Kappa Kappa Kappa`, `jajaja
  jajaja jajaja`, `no no no no` — se descartan por falta de variedad.
- **Alternar 2-3 palabras en bucle tampoco cuenta.** `Kappa Pogchamp Kappa
  Pogchamp` tiene 4 palabras pero solo 2 distintas: se detecta como el mismo
  patrón de spam.
- **Texto de "golpear el teclado" no cuenta.** Palabras largas sin vocales
  o casi sin vocales (`kjsdfnkjsdfn`), o formadas por 2-3 letras repetidas
  en bucle (`asdasdasdasd`, `adadada`), se descartan como si no se hubieran
  escrito. Las risas normales (`jajaja`, `jejeje`, `hahaha`, `xdxdxd`) están
  exceptuadas y sí cuentan como palabra válida.
- **Un mensaje con variedad real de palabras sí cuenta.** `"que gran jugada
  crack"` suma normalmente.

Los símbolos y signos de puntuación (`!`, `?`, `.`, `,`, `¿`, `¡`, etc.) se
ignoran al comparar palabras: solo importan las letras y números de cada
una. Por eso `"no! no? no."` se detecta como spam igual que `"no no no"`, y
un mensaje que sea puro símbolos (`"!!!"`, `":)"`) no cuenta como palabra.

La regla exacta: primero se descartan las palabras de "golpear el teclado";
de las que quedan, el mensaje cuenta solo si hay al menos el mínimo de
palabras configurado **y** la proporción de palabras distintas sobre el
total es mayor a un umbral (0.5 por defecto, es decir, más de la mitad del
mensaje debe ser variado).

El umbral de variedad se controla desde el campo **"Filtro anti-spam"** en
`Fields`:

- Subirlo (ej. `0.6`) lo hace **más estricto** — exige más variedad para
  contar un mensaje.
- Bajarlo (ej. `0.3`) lo hace **más permisivo** — deja pasar mensajes con
  menos variedad.

> El detector de "golpear el teclado" es una heurística simple (mira
> proporción de vocales y de letras distintas), no perfecta. Es posible que
> alguna palabra rara real caiga filtrada por error en casos puntuales; si
> notás eso muy seguido, avisame y ajustamos el umbral.

## Filtro de insultos y discriminación

Un mensaje que contenga un insulto directo o un término racista/homófobo/
discriminatorio **no cuenta**, sin importar cuántas palabras tenga.

La lista base viene de
[LDNOOBW](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words)
(una lista abierta usada por proyectos de moderación), en inglés y español,
curada a mano para quedarse solo con insultos y términos discriminatorios —
**no** con vocabulario sexual explícito en general (ese vocabulario no se
bloquea porque no es un insulto en sí y habría generado demasiados falsos
positivos, ej. mensajes con doble sentido inofensivo).

Dos decisiones de curado que vale la pena que sepas:

- **"negro" no está bloqueada.** En inglés esa palabra suelta es un slur
  racial grave, pero en español es simplemente el color — bloquearla
  habría rechazado muchísimos mensajes inocentes.
- **"puta" tampoco está bloqueada por defecto.** En varios países se usa
  como muletilla/intensificador coloquial ("qué puta locura esa jugada")
  más que como insulto dirigido a alguien. Si vos preferís bloquearla de
  todas formas, agregala en el campo "Palabras extra a bloquear".

El filtro también detecta variantes con números en vez de letras
(leetspeak), por ejemplo `n1gg4` o `b1tch` se detectan igual que `nigga` o
`bitch`. No es infalible contra cualquier forma de disimular una palabra
(símbolos poco comunes, espacios entre letras, etc.), pero cubre los casos
típicos.

Para agregar tus propias palabras (jerga local, algo que se te escapó a
la lista base, etc.), usá el campo **"Palabras extra a bloquear"** en
`Fields`, separadas por coma. Para desactivar el filtro por completo,
desmarcá la casilla **"Filtrar insultos y palabras discriminatorias"**.

## Mensajes borrados por moderación

Si un mensaje ya contado es borrado después —por un moderador, por Botrix,
o por el AutoMod de Kick (lo vas a ver como *"This message was deleted"* o
*"Deleted by a moderator"* en el chat de Kick)— el widget se entera por un
evento aparte que manda Kick y **resta ese mensaje del contador
automáticamente**. No importa el motivo del borrado: el widget no distingue
entre borrado manual, de Botrix o de AutoMod, así que cualquiera de los tres
corrige el contador igual.

> Esto se verificó conectándose en vivo al chat de un canal real de Kick y
> capturando un borrado real hecho por el AutoMod (por regla "hate"), para
> confirmar el nombre exacto del evento y la forma del mensaje — la
> documentación de terceros sobre esto tenía datos inconsistentes/viejos,
> así que se prefirió confirmarlo contra el chat real en vez de confiar en
> esas fuentes.

Esto es necesario porque el borrado siempre llega *después* de que el
mensaje ya fue enviado y contado — no hay forma de "adivinar" antes de
tiempo que un mensaje va a ser borrado. El widget solo recuerda los
últimos ~500 mensajes contados para poder hacer este ajuste; mensajes muy
viejos que se borran mucho después ya no se pueden restar (caso muy poco
común en la práctica).

## Solución de problemas

**El contador no se mueve / no llega a 0 comentarios:**
- Revisa que el "Chatroom ID" sea el correcto (Paso 2).
- Asegúrate de que la fuente de navegador en OBS no tenga marcado
  "Cerrar fuente cuando no esté visible".
- Espera unos segundos: el widget se reconecta solo si pierde la conexión.

**Dejó de funcionar de un día para otro (antes andaba bien):**
Kick cambia de vez en cuando la "app key" del servicio de chat interno.
Para conseguir la nueva:
1. Abre `kick.com` en Chrome, entra a cualquier stream en vivo.
2. Abre las herramientas de desarrollador (F12) → pestaña **Network**.
3. Filtra por `pusher`.
4. Vas a ver una conexión a algo como
   `wss://ws-us2.pusher.com/app/XXXXXXXXXXXXXXXXXXXX?...`.
5. Copia esa parte `XXXXXXXXXXXXXXXXXXXX` y pégala en el campo
   "Avanzado: Pusher App Key de Kick" del widget.

**Cuenta mensajes de bots (Botrix, StreamElements, etc.):**
Agrégalos al campo "Usuarios a ignorar", separados por coma, con su nombre
de usuario exacto en Kick.

## Notas

- Todo corre dentro del navegador del overlay (OBS/StreamElements), no hay
  ningún servidor propio que mantener ni credenciales sensibles involucradas.
- El contador cuenta **mensajes**, no personas distintas: si alguien escribe
  3 veces, suma 3.
- Esta integración usa un endpoint interno de Kick (no la API pública
  oficial), por eso puede necesitar el ajuste puntual descrito arriba si
  Kick cambia algo de su lado. Es el mismo enfoque que usan la mayoría de
  bots/overlays de Kick hechos por la comunidad, ya que Kick todavía no
  ofrece un evento oficial de "nuevo mensaje de chat" tan simple como el de
  Twitch.
