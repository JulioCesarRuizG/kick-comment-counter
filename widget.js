/*
  Pestaña "JS" del widget personalizado de StreamElements.
  Copia y pega TODO este contenido en esa pestaña.

  Que hace:
  - Se conecta directamente al chat en vivo de Kick (via Pusher, el mismo
    servicio que usa la web de Kick) sin necesitar login ni API keys propias.
  - Cuenta cada mensaje de chat como un "comentario".
  - Guarda el contador en el almacenamiento persistente de StreamElements
    (SE_API.store) para que sobreviva si se reinicia OBS.
  - Si pasan muchas horas sin mensajes, asume que empezo un stream nuevo
    y reinicia el contador a 0 automaticamente.
  - El streamer puede escribir un comando en el chat de Kick para reiniciar
    el contador o cambiar la meta manualmente, sin tocar el widget.
  - Filtra mensajes de bajo esfuerzo (pocas palabras, palabras repetidas en
    bucle tipo "Kappa Kappa Kappa", o texto sin sentido tipo "asdasdasd")
    antes de sumarlos.
  - Si un mensaje ya contado es borrado despues (por un moderador, Botrix,
    o el AutoMod de Kick), el widget lo resta del contador automaticamente.
*/

const STORE_KEY = 'kickCommentCounter';

let fieldData = {};
let socket = null;
let reconnectTimer = null;
let reconnectDelay = 3000;

let count = 0;
let goal = 1000;
let fieldGoal = 1000;
let chatroomId = '';
let broadcasterSlug = '';
let ignoredUsers = [];
let resetCommand = '!resetcontador';
let goalCommand = '!meta';
let inactivityResetMs = 5 * 60 * 60 * 1000;
let wordVarietyThreshold = 0.5;
let minWords = 3;

let storeDirty = false;

// IDs de los ultimos mensajes que SI se contaron, para poder restarlos si
// Kick avisa que fueron borrados (moderacion, Botrix, AutoMod). Se limita
// el tamano para no acumular memoria indefinidamente en streams largos.
const MAX_TRACKED_MESSAGES = 500;
let countedMessageIds = [];
let countedMessageIdSet = new Set();

window.addEventListener('onWidgetLoad', function (obj) {
  fieldData = obj.detail.fieldData || {};
  init();
});

async function init() {
  goal = parseInt(fieldData.goal, 10) || 1000;
  fieldGoal = goal;
  chatroomId = String(fieldData.chatroomId || '').trim();
  broadcasterSlug = String(fieldData.kickChannel || '').trim().toLowerCase();
  ignoredUsers = String(fieldData.ignoredUsers || '')
    .split(',')
    .map(function (s) { return s.trim().toLowerCase(); })
    .filter(Boolean);
  resetCommand = String(fieldData.resetCommand || '!resetcontador').trim().toLowerCase();
  goalCommand = String(fieldData.goalCommand || '!meta').trim().toLowerCase();
  inactivityResetMs = (parseFloat(fieldData.inactivityResetHours) || 5) * 60 * 60 * 1000;
  wordVarietyThreshold = clamp01(parseFloat(fieldData.wordVarietyThreshold), 0.5);
  minWords = parseInt(fieldData.minWords, 10) || 3;

  blockedWordsEnabled = fieldData.blockedWordsEnabled !== false;
  const extraBlockedWords = String(fieldData.extraBlockedWords || '')
    .split(',')
    .map(function (w) { return normalizeForBlockedWords(w.trim()); })
    .filter(Boolean);
  blockedWords = new Set(BASE_BLOCKED_WORDS.concat(extraBlockedWords));

  setStatus('Cargando contador guardado...');

  const saved = await readStore();
  const now = Date.now();

  if (saved && typeof saved.count === 'number' && saved.lastMessageAt &&
      (now - saved.lastMessageAt) < inactivityResetMs) {
    count = saved.count;
  } else {
    count = 0;
  }

  // Si la meta configurada en los ajustes del widget no cambio desde la
  // ultima vez, respeta una meta que haya sido modificada por comando de
  // chat mientras tanto. Si el usuario SI cambio el campo "Meta de
  // comentarios" en el editor, ese nuevo valor manda.
  if (saved && typeof saved.goal === 'number' && saved.fieldGoal === goal) {
    goal = saved.goal;
  }

  render();
  persist();
  setInterval(function () {
    if (storeDirty) {
      persist();
      storeDirty = false;
    }
  }, 5000);

  if (!chatroomId) {
    setStatus('Falta configurar el "Chatroom ID de Kick" en los ajustes del widget.');
    return;
  }

  connect();
}

function connect() {
  const appKey = fieldData.pusherAppKey || '32cbd69e4b950bf97679';
  const cluster = fieldData.pusherCluster || 'us2';
  const url = 'wss://ws-' + cluster + '.pusher.com/app/' + appKey +
    '?protocol=7&client=js&version=8.4.0&flash=false';

  setStatus('Conectando al chat de Kick...');

  try {
    socket = new WebSocket(url);
  } catch (e) {
    setStatus('No se pudo abrir la conexion. Reintentando...');
    scheduleReconnect();
    return;
  }

  socket.onopen = function () {
    reconnectDelay = 3000;
    socket.send(JSON.stringify({
      event: 'pusher:subscribe',
      data: { channel: 'chatrooms.' + chatroomId + '.v2' }
    }));
    setStatus('');
  };

  socket.onmessage = function (rawEvent) {
    let frame;
    try {
      frame = JSON.parse(rawEvent.data);
    } catch (e) {
      return;
    }
    if (!frame || !frame.event) return;

    let payload;
    try {
      payload = JSON.parse(frame.data);
    } catch (e) {
      return;
    }

    // El evento de borrado de Kick es "App\Events\MessageDeletedEvent"
    // (SIN "Chat" en el nombre), confirmado conectando en vivo al chat de
    // un canal real. Se revisa primero por las dudas de que en el futuro
    // Kick use un nombre que tambien contenga "ChatMessage".
    if (frame.event.indexOf('MessageDeleted') !== -1) {
      handleMessageDeleted(payload);
    } else if (frame.event.indexOf('ChatMessage') !== -1) {
      handleMessage(payload);
    }
  };

  socket.onclose = function () {
    setStatus('Conexion cerrada. Reconectando...');
    scheduleReconnect();
  };

  socket.onerror = function () {
    if (socket) socket.close();
  };
}

function scheduleReconnect() {
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(connect, reconnectDelay);
  reconnectDelay = Math.min(reconnectDelay * 1.5, 30000);
}

function handleMessage(payload) {
  if (!payload) return;

  const username = String(
    (payload.sender && payload.sender.username) ||
    (payload.user && payload.user.username) ||
    ''
  ).toLowerCase();

  const text = String(
    payload.content ||
    (payload.message && payload.message.message) ||
    ''
  ).trim();

  const messageId = String(
    payload.id ||
    (payload.message && payload.message.id) ||
    ''
  );

  if (!username) return;
  if (ignoredUsers.indexOf(username) !== -1) return;

  const isBroadcaster = broadcasterSlug && username === broadcasterSlug;
  const lowerText = text.toLowerCase();

  if (isBroadcaster && lowerText === resetCommand) {
    count = 0;
    render();
    storeDirty = true;
    persist();
    setStatus('Contador reiniciado manualmente.', 4000);
    return;
  }

  if (isBroadcaster && lowerText.indexOf(goalCommand + ' ') === 0) {
    const newGoal = parseInt(text.slice(goalCommand.length).trim(), 10);
    if (!isNaN(newGoal) && newGoal > 0) {
      goal = newGoal;
      render();
      storeDirty = true;
      persist();
      setStatus('Meta actualizada a ' + newGoal + '.', 4000);
    }
    return;
  }

  if (!isCountableMessage(text)) return;

  count += 1;
  trackCountedMessage(messageId);
  render();
  storeDirty = true;
}

// Kick avisa los borrados con un evento aparte (App\Events\MessageDeletedEvent)
// que llega DESPUES de que el mensaje ya fue contado (el borrado siempre
// pasa despues del envio). El id del mensaje borrado viene en
// payload.message.id (el payload tambien trae un payload.id propio, pero
// ese es el id del EVENTO de borrado, no el del mensaje -> no sirve para
// buscarlo en la lista de contados). Si el mensaje borrado es uno que
// contamos, se resta del contador. Si no estaba en la lista (porque ya fue
// filtrado antes, o porque salio de la ventana de mensajes recientes), no
// hace nada.
function handleMessageDeleted(payload) {
  if (!payload) return;

  const deletedId = String(
    (payload.message && payload.message.id) ||
    (payload.deletedMessage && payload.deletedMessage.id) ||
    ''
  );

  if (!deletedId || !countedMessageIdSet.has(deletedId)) return;

  countedMessageIdSet.delete(deletedId);
  count = Math.max(0, count - 1);
  render();
  storeDirty = true;
}

function trackCountedMessage(id) {
  if (!id) return;
  countedMessageIds.push(id);
  countedMessageIdSet.add(id);
  if (countedMessageIds.length > MAX_TRACKED_MESSAGES) {
    const oldest = countedMessageIds.shift();
    countedMessageIdSet.delete(oldest);
  }
}

// Descarta mensajes de bajo esfuerzo antes de sumarlos:
//  - menos del minimo de palabras configurado (por defecto 3; incluye el
//    caso de un solo emote, que llega como un token sin espacios aunque en
//    pantalla se vea como imagen)
//  - palabras con muy poca variedad entre ellas, ej. "Kappa Kappa Kappa"
//    (unica=1) o "Kappa Pogchamp Kappa Pogchamp" (unicas=2 de 4)
//  - palabras "de relleno" tipo golpear el teclado (asdasdasd, kjsdfnkjsdf)
// Los simbolos/puntuacion (!,?,.,",- etc.) se ignoran: solo se comparan las
// letras y numeros de cada palabra, para que "no! no? no." se detecte igual
// que "no no no", y un mensaje que sea puro simbolos (ej. "!!!" o ":)") no
// cuente como palabra.
function isCountableMessage(text) {
  const rawWords = text.trim().split(/\s+/).filter(Boolean);
  if (rawWords.length === 0) return false;

  // El chequeo de insultos usa su propia normalizacion (deshace leetspeak
  // tipo n1gg4 -> nigga) sobre las palabras originales, ANTES de que
  // normalizeWord() les quite los numeros.
  if (containsBlockedWord(rawWords.map(normalizeForBlockedWords))) return false;

  const words = rawWords
    .map(normalizeWord)
    .filter(Boolean)
    .filter(function (w) { return !looksLikeGibberish(w); });

  if (words.length < minWords) return false;

  const unique = new Set(words);
  const ratio = unique.size / words.length;

  return ratio > wordVarietyThreshold;
}

function normalizeWord(word) {
  return word.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

// Expresiones de risa comunes (jaja, jeje, haha, xd...) que NO se tratan
// como "texto sin sentido" aunque sean una silaba repetida varias veces.
const LAUGH_PATTERN = /^(?:ja|je|ji|jo|ha|he|hi|ho|aj|ej|ij|oj|ah|eh|ih|oh|xd){2,}$/;

// Heuristica simple de "mash de teclado": palabras largas con muy pocas
// vocales en proporcion a su tamano (ej. "kjsadnfbkjsdfnkjs", casi sin
// vocales) o con muy poca variedad de letras propias, o sea que se repiten
// las mismas 2-3 letras (ej. "asdasdasdasd", "adadada"). No es perfecta ->
// puede marcar alguna palabra rara real como sin sentido; se puede afinar
// cambiando los umbrales de abajo si da falsos positivos.
const GIBBERISH_MIN_LENGTH = 6;
const GIBBERISH_MIN_VOWEL_RATIO = 0.15;
const GIBBERISH_VARIETY_RATIO = 0.4;

function looksLikeGibberish(word) {
  if (word.length < GIBBERISH_MIN_LENGTH) return false;
  if (LAUGH_PATTERN.test(word)) return false;

  const vowelCount = (word.match(/[aeiouáéíóúü]/g) || []).length;
  if (vowelCount / word.length < GIBBERISH_MIN_VOWEL_RATIO) return true;

  const uniqueChars = new Set(word.split(''));
  const varietyRatio = uniqueChars.size / word.length;
  return varietyRatio <= GIBBERISH_VARIETY_RATIO;
}

// --- Filtro de insultos / palabras discriminatorias --------------------
// Lista base curada a partir de LDNOOBW (github.com/LDNOOBW/List-of-Dirty-
// Naughty-Obscene-and-Otherwise-Bad-Words, en+es), quedandonos solo con
// insultos directos y terminos discriminatorios/racistas/homofobicos.
// A proposito se dejo AFUERA el vocabulario sexual/vulgar general de esa
// lista (sex, porn, cum, vagina, horny, etc.) porque no son insultos en si
// y habrian generado demasiados falsos positivos en un chat normal.
// Tambien se dejo afuera "negro" (en espanol es simplemente el color, no
// un insulto) y "puta" (en varios paises se usa como muletilla/intensificador
// coloquial, no siempre como insulto dirigido a alguien) para evitar
// bloquear mensajes inofensivos; si tu quieres bloquearlas igual, agregalas
// en el campo "Palabras extra a bloquear" de los ajustes del widget.
const BASE_BLOCKED_WORDS = ["arsehole","asno","asshole","bastard","bastardo","beaner","beaners","bitch","bitches","bollera","bulldyke","cabron","capullo","carpetmuncher","coon","coons","cunt","darkie","dick","fag","faggot","fucktards","fudgepacker","gilipichis","gilipollas","hijaputa","hijoputa","honkey","idiota","imbecil","jigaboo","jiggaboo","jiggerboo","jilipollas","kapullo","kike","lameculos","marica","maricon","mariconazo","mierda","mong","motherfucker","nazi","neonazi","nigga","nigger","paki","pendejo","pikey","poof","pussy","raghead","ramera","shemale","slanteye","soplagaitas","soplapollas","spastic","spic","swastika","tosser","towelhead","tranny","twat","wetback","whore"];

let blockedWordsEnabled = true;
let blockedWords = new Set();

const LEET_MAP = {
  '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's',
  '7': 't', '8': 'b', '@': 'a', '$': 's', '+': 't'
};

// Convierte variantes tipo leetspeak (n1gg4, b1tch) a letras normales antes
// de comparar, para que no sea tan facil esquivar el filtro con numeros.
function normalizeForBlockedWords(word) {
  let out = '';
  for (const ch of word.toLowerCase()) {
    out += LEET_MAP[ch] || ch;
  }
  return out.replace(/[^\p{L}]+/gu, '');
}

function containsBlockedWord(normalizedWords) {
  if (!blockedWordsEnabled || blockedWords.size === 0) return false;
  for (let i = 0; i < normalizedWords.length; i++) {
    if (blockedWords.has(normalizedWords[i])) return true;
  }
  return false;
}

function clamp01(value, fallback) {
  if (isNaN(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

function render() {
  const countEl = document.getElementById('count');
  const goalEl = document.getElementById('goal');
  const barEl = document.getElementById('bar');
  const widgetEl = document.getElementById('widget');

  if (!countEl || !goalEl || !barEl || !widgetEl) return;

  countEl.textContent = count.toLocaleString('es-ES');
  goalEl.textContent = goal.toLocaleString('es-ES');

  const pct = goal > 0 ? Math.min(100, (count / goal) * 100) : 0;
  barEl.style.width = pct.toFixed(2) + '%';

  widgetEl.classList.toggle('goal-reached', goal > 0 && count >= goal);
}

let statusClearTimer = null;

function setStatus(text, autoClearMs) {
  const statusEl = document.getElementById('status');
  if (!statusEl) return;
  statusEl.textContent = text;
  clearTimeout(statusClearTimer);
  if (text && autoClearMs) {
    statusClearTimer = setTimeout(function () { statusEl.textContent = ''; }, autoClearMs);
  }
}

function persist() {
  if (typeof SE_API === 'undefined' || !SE_API.store) return;
  SE_API.store.set(STORE_KEY, {
    count: count,
    goal: goal,
    fieldGoal: fieldGoal,
    lastMessageAt: Date.now()
  }).catch(function () {});
}

function readStore() {
  if (typeof SE_API === 'undefined' || !SE_API.store) return Promise.resolve(null);
  return SE_API.store.get(STORE_KEY).catch(function () { return null; });
}

window.addEventListener('beforeunload', function () {
  if (storeDirty) persist();
});
