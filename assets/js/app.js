/* Flitsvingers – cursus-app (lessen 1-30, proefexamen, examen, badges, ouderaccounts). */
(() => {
'use strict';

/* ================= instellingen ================= */
const CFG = {
  API_URL: (window.FV_CFG && window.FV_CFG.API_URL) || '',   // Google Apps Script-webapp (assets/js/config.js)
  SITE_URL: (window.FV_CFG && window.FV_CFG.SITE_URL) || 'https://flitsvingers.nl/',
  FREE: 3,                           // gratis proeflessen
  TEST_HASH: 'fd100fe306a2c9538c203a2bbc4e30ae40698f4cfa53bdeb0b650ff09bc2cb95',  // sha-256 van de testcode van Tim (vóór de lancering verwijderen)
  DAY_GOAL: 12 * 60,
  PROEF_SEC: 180, EXAM_SEC: 300, CHECK_SEC: 120,
  NORM: 100, NORM_DYS: 75, MAX_FOUT: 3,
  PROEF_FROM: 24 /* proefexamen open na les 24: les 25 zegt "vanaf nu mag je het proefexamen proberen" */
};
const VOICE_DIR = 'assets/audio/stem/';
const IMG = p => 'assets/img/flits_' + p + '.webp';

/* ================= opslag ================= */
const LS = 'flitsvingers_app_v2';
const DEF_SETTINGS = { voice: true, sfx: true, muziek: true, errSound: false, dys: false, calm: false, kbd: true, hands: true, world3d: true, spiek: false };
const rid = (n = 10) => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; let s = ''; const r = crypto.getRandomValues(new Uint8Array(n)); for (const x of r) s += a[x % a.length]; return s; };
function newProfile(nick, color) {
  return { id: rid(10), nick: nick || 'Speler', color: color || '#3a5bff', settings: { ...DEF_SETTINGS }, lessons: {}, xp: 0, days: {}, errs: {}, badges: {}, best: { apm: 0 }, proef: [], diploma: null, munten: 0, kart: {}, bezit: {}, vinger: {}, updated: Date.now() };
}
function loadDB() {
  let db = null;
  try { db = JSON.parse(localStorage.getItem(LS)); } catch (e) {}
  if (!db || !db.profiles) db = { profiles: {}, current: null, session: null, testUnlock: false };
  if (!Object.keys(db.profiles).length) {
    try {
      const old = JSON.parse(localStorage.getItem('flitsvingers_v1'));
      if (old && old.nick) {
        const p = newProfile(old.nick, old.color);
        Object.assign(p, { settings: { ...DEF_SETTINGS, ...(old.settings || {}) }, lessons: old.lessons || {}, xp: old.xp || 0, days: old.days || {}, errs: old.errs || {} });
        db.profiles[p.id] = p; db.current = p.id;
      }
    } catch (e) {}
  }
  return db;
}
let DB = loadDB();
let S = DB.current && DB.profiles[DB.current] ? DB.profiles[DB.current] : null;
function fixProfile(p) {
  p.settings = { ...DEF_SETTINGS, ...(p.settings || {}) };
  ['lessons', 'days', 'errs', 'badges'].forEach(k => { p[k] = p[k] || {}; });
  p.best = p.best || { apm: 0 }; p.proef = p.proef || []; p.xp = p.xp || 0;
  p.munten = p.munten || 0; p.kart = p.kart || {}; p.bezit = p.bezit || {}; p.vinger = p.vinger || {};
  return p;
}
if (S) fixProfile(S);
function persist() { try { localStorage.setItem(LS, JSON.stringify(DB)); } catch (e) {} }
function save() { if (!S) return; S.updated = Date.now(); DB.profiles[S.id] = S; DB.current = S.id; persist(); scheduleSync(); }

/* ================= helpers ================= */
const $ = s => document.querySelector(s);
const mk = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const esc = s => (window.CSS && CSS.escape) ? CSS.escape(s) : s.replace(/([\\'";\[\]`.,\/!?:-])/g, '\\$1');
async function sha256(t) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);   // testingang werkt alleen op de eigen testomgeving
const isTestCode = async c => LOCAL && !!c && (await sha256(c)) === CFG.TEST_HASH;
const H = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rnd = a => a[Math.floor(Math.random() * a.length)];
const pad = n => String(n).padStart(2, '0');
const dayKey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => dayKey(new Date());
const fmtTime = s => Math.floor(s / 60) + ':' + pad(Math.max(0, Math.floor(s % 60)));
const ICON = {
  star: '<svg viewBox="0 0 24 24" class="i fill"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  lock: '<svg viewBox="0 0 24 24" class="i"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  award: '<svg viewBox="0 0 24 24" class="i"><circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/></svg>',
  zap: '<svg viewBox="0 0 24 24" class="i fill"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
  eyeoff: '<svg viewBox="0 0 24 24" class="i"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
  speaker: '<svg viewBox="0 0 24 24" class="i"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>',
  redo: '<svg viewBox="0 0 24 24" class="i"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>',
  target: '<svg viewBox="0 0 24 24" class="i"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>',
  clock: '<svg viewBox="0 0 24 24" class="i"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
  flag: '<svg viewBox="0 0 24 24" class="i"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>',
  check: '<svg viewBox="0 0 24 24" class="i"><polyline points="20 6 9 17 4 12"/></svg>'
};
const starsHTML = (n, max = 3) => '<span class="stars">' + Array.from({ length: max }, (_, i) => i < n ? ICON.star : ICON.star.replace('class="i fill"', 'class="i fill off"')).join('') + '</span>';

/* ================= toetsenbord en vingers ================= */
const ROWS = [
  [['`'],['1'],['2'],['3'],['4'],['5'],['6'],['7'],['8'],['9'],['0'],['-'],['='],['⌫',2,'backspace']],
  [['Tab',1.5,'tab'],['q'],['w'],['e'],['r'],['t'],['y'],['u'],['i'],['o'],['p'],['['],[']'],['\\',1.5]],
  [['Caps',1.75,'caps'],['a'],['s'],['d'],['f'],['g'],['h'],['j'],['k'],['l'],[';'],["'"],['Enter',2.25,'enter']],
  [['Shift',2.25,'lshift'],['z'],['x'],['c'],['v'],['b'],['n'],['m'],[','],['.'],['/'],['Shift',2.75,'rshift']],
  [['',6.5,' ']]
];
const SHOW = { '1': '!<small>1</small>', '/': '?<small>/</small>', ';': ':<small>;</small>', "'": '"<small>\'</small>' };
const FMAP = {};
const assign = (f, keys) => keys.forEach(k => { FMAP[k] = f; });
assign('lp', ['`','1','q','a','z','tab','caps','lshift']);
assign('lr', ['2','w','s','x']);
assign('lm', ['3','e','d','c']);
assign('li', ['4','5','r','t','f','g','v','b']);
assign('ri', ['6','7','y','u','h','j','n','m']);
assign('rm', ['8','i','k',',']);
assign('rr', ['9','o','l','.']);
assign('rp', ['0','-','=','p','[',']','\\',';',"'",'/','enter','rshift','backspace']);
assign('th', [' ']);
const FCLASS = { lp:'pink', rp:'pink', lr:'ring', rr:'ring', lm:'middle', rm:'middle', li:'index', ri:'index', th:'thumb' };
const FNAME = { lp:'linker pink', lr:'linker ringvinger', lm:'linker middelvinger', li:'linker wijsvinger', ri:'rechter wijsvinger', rm:'rechter middelvinger', rr:'rechter ringvinger', rp:'rechter pink', th:'duim' };
const HOME = ['a','s','d','f','j','k','l',';'];
const HOMEKEY = { lp:'a', lr:'s', lm:'d', li:'f', ri:'j', rm:'k', rr:'l', rp:'l' };
const SHIFTED = { '?': '/', '!': '1', ':': ';', '"': "'" };
const CHARNAME = { ' ': 'Spatie', ',': 'Komma', '.': 'Punt', '?': 'Vraagteken', '!': 'Uitroepteken', '-': 'Streepje', ':': 'Dubbele punt', "'": 'Apostrof' };
const CLIPNAME = { ' ': 'spatie', ',': 'komma', '.': 'punt', '?': 'vraagteken', '!': 'uitroepteken', '-': 'streepje', ':': 'dubbelepunt', "'": 'apostrof' };
function keyOf(ch) {
  if (/[A-Z]/.test(ch)) return { key: ch.toLowerCase(), shift: true };
  if (SHIFTED[ch]) return { key: SHIFTED[ch], shift: true };
  return { key: ch, shift: false };
}
const shiftFor = key => (FMAP[key] || 'r')[0] === 'l' ? 'rshift' : 'lshift';
function clipsFor(ch) {
  if (/[A-Z]/.test(ch)) return [shiftFor(ch.toLowerCase()) === 'rshift' ? 'shift_rechts' : 'shift_links', 'toets_' + ch.toLowerCase()];
  return ['toets_' + (CLIPNAME[ch] || ch)];
}

function renderKeyboard(el) {
  el.innerHTML = '';
  ROWS.forEach(row => {
    const r = mk('div', 'krow');
    row.forEach(([label, w = 1, id]) => {
      const key = id != null ? id : label;
      const k = mk('div', 'key f-' + FCLASS[FMAP[key]]);
      k.style.setProperty('--w', w);
      k.dataset.key = key;
      if (SHOW[key]) k.innerHTML = SHOW[key]; else k.textContent = label.length === 1 ? label.toUpperCase() : label;
      if (key === 'f' || key === 'j') k.classList.add('bump');
      if (HOME.includes(key)) k.classList.add('home');
      r.appendChild(k);
    });
    el.appendChild(r);
  });
}
const keyEl = (el, k) => el.querySelector('[data-key="' + esc(k) + '"]');
function setNextKeys(el, keys) {
  el.querySelectorAll('.next').forEach(n => n.classList.remove('next'));
  keys.forEach(k => { const e = keyEl(el, k); if (e) e.classList.add('next'); });
}
function flashKey(el, k, cls) {
  const e = keyEl(el, k); if (!e) return;
  e.classList.add(cls); setTimeout(() => e.classList.remove(cls), cls === 'wrong' ? 260 : 120);
}
/* handen: vingers als afgeronde vormen met nagels */
function renderHands(svg) {
  const NS = 'http://www.w3.org/2000/svg';
  svg.innerHTML = '';
  const add = (parent, tag, attrs) => { const e = document.createElementNS(NS, tag); for (const a in attrs) e.setAttribute(a, attrs[a]); parent.appendChild(e); return e; };
  const finger = (f, x, y, w, h, rot) => {
    const outer = add(svg, 'g', { transform: 'rotate(' + rot + ' ' + (x + w / 2) + ' ' + (y + h) + ')' });
    const g = add(outer, 'g', { class: 'fg f-' + FCLASS[f], 'data-f': f });
    add(g, 'rect', { class: 'f', x, y, width: w, height: h, rx: w / 2 });
    add(g, 'ellipse', { class: 'nail', cx: x + w / 2, cy: y + w * 0.62, rx: w * 0.26, ry: w * 0.32 });
  };
  const L = [['lp', 46, 74, 30, 92, -9], ['lr', 84, 46, 32, 116, -4], ['lm', 124, 34, 34, 128, 0], ['li', 166, 50, 33, 112, 5]];
  L.forEach(([f, x, y, w, h, r]) => { finger(f, x, y, w, h, r); finger('r' + f.slice(1), 560 - x - w, y, w, h, -r); });
  finger('th', 214, 112, 30, 70, 48);
  finger('th', 316, 112, 30, 70, -48);
  add(svg, 'path', { class: 'palm', d: 'M44 150 Q40 128 66 126 L196 126 Q222 128 222 154 L214 196 Q210 208 196 208 L66 208 Q50 208 48 194 Z' });
  add(svg, 'path', { class: 'palm', d: 'M516 150 Q520 128 494 126 L364 126 Q338 128 338 154 L346 196 Q350 208 364 208 L494 208 Q510 208 512 194 Z' });
}
const setFingers = (svg, ids) => svg.querySelectorAll('.fg').forEach(f => f.classList.toggle('on', ids.includes(f.dataset.f)));

/* ================= geluid ================= */
let curAudio = null, queue = [];
function stopAudio() { queue = []; if (curAudio) { try { curAudio.pause(); } catch (e) {} curAudio = null; } if (W && W.duik) W.duik(false); }
function play(ids, force) {
  if ((!S || !S.settings.voice) && !force) return;
  stopAudio();
  queue = Array.isArray(ids) ? ids.slice() : [ids];
  playNext();
}
function playNext() {
  const id = queue.shift(); if (!id) { if (W && W.duik) W.duik(false); return; }
  try {
    const a = new Audio(VOICE_DIR + id + '.mp3'); if (W && W.duik) W.duik(true);
    curAudio = a; a.onended = playNext; a.onerror = playNext;
    a.play().catch(() => { if (W && W.duik) W.duik(false); });
  } catch (e) {}
}
function playSoft(ids) { if (curAudio && !curAudio.paused && !curAudio.ended) return; play(ids); }
let AC = null;
function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } return AC; }
function beep(freq, dur, type, vol, when) {
  const a = ac(); if (!a) return;
  const t = a.currentTime + (when || 0), o = a.createOscillator(), g = a.createGain();
  o.type = type || 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(vol || .04, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .02);
}
function sfx(kind) {
  if (!S) return;
  if (kind === 'tick' && S.settings.sfx) beep(900, .035, 'sine', .018);
  if (kind === 'err' && S.settings.errSound) beep(190, .12, 'square', .022);
  if (kind === 'win' && S.settings.sfx) [523, 659, 784, 1047].forEach((f, i) => beep(f, .2, 'triangle', .04, i * .09));
  if (kind === 'step' && S.settings.sfx) [659, 880].forEach((f, i) => beep(f, .14, 'triangle', .035, i * .08));
}

/* ================= tijd en reeksen ================= */
const addSeconds = sec => { const k = today(); S.days[k] = (S.days[k] || 0) + sec; };
function streak(p = S) {
  let n = 0; const d = new Date();
  if ((p.days[dayKey(d)] || 0) < 60) d.setDate(d.getDate() - 1);
  while ((p.days[dayKey(d)] || 0) >= 60) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function weekSeconds(p = S) { let s = 0; const d = new Date(); for (let i = 0; i < 7; i++) { s += p.days[dayKey(d)] || 0; d.setDate(d.getDate() - 1); } return s; }

/* ================= data ================= */
let LES = [], ZONES = [], WORDS = [], NAMES = [], SENT = [], TEXTS = {}, EXAMS = [], GEK = [];
const lessonById = id => LES.find(l => l.id === id);
const isDone = id => !!(S.lessons[id] && S.lessons[id].done);
function firstOpen() { for (const l of LES) if (!isDone(l.id)) return l.id; return null; }
const unlocked = () => !!(DB.session && DB.session.token) || (LOCAL && !!DB.testUnlock);
const paidOk = id => id <= CFG.FREE || unlocked();
function reachable(id) {
  if (LOCAL && DB.testUnlock) return true;
  if (isDone(id)) return true;
  const fo = firstOpen();
  if (id === 29) return isDone(CFG.PROEF_FROM) || isDone(28);
  if (id === 30) return isDone(28);
  return fo != null && id <= fo;
}

/* ================= oefeningen maken ================= */
function allowedFor(id) {
  const set = new Set([' ']); let shift = false;
  for (const l of LES) { if (l.id > id) break; for (const k of l.nieuw) { if (k === 'SHIFT') shift = true; else set.add(k); } }
  return { set, shift };
}
function okChars(text, al) {
  for (const ch of text) {
    if (/[A-Z]/.test(ch)) { if (!al.shift || !al.set.has(ch.toLowerCase())) return false; }
    else if (!al.set.has(ch)) return false;
  }
  return true;
}
const newLettersOf = L => L.nieuw.filter(k => k.length === 1 && /[a-z,.]/.test(k));
function genDrill(L) {
  const keys = newLettersOf(L).slice(0, 3); const parts = [];
  keys.forEach(k => { const h = HOMEKEY[FMAP[k]] || 'f'; parts.push(k + k + k, h + k + h, k + h + k, k + k); });
  return parts.join(' ');
}
function genCombi(L, al) {
  const keys = newLettersOf(L); const homes = ['a', 's', 'd', 'f', 'j', 'k', 'l'].filter(c => al.set.has(c)); const parts = [];
  for (let i = 0; i < 8; i++) { const k = keys[i % keys.length]; const a = rnd(homes), b = rnd(homes); parts.push(i % 2 ? a + k + b : k + a + k); }
  return parts.join(' ');
}
function genWords(L, al, n) {
  const pool = WORDS.filter(w => w.length <= 11 && okChars(w, al));
  const nl = newLettersOf(L).filter(c => /[a-z]/.test(c));
  const withNew = nl.length ? shuffle(pool.filter(w => nl.some(k => w.includes(k)))) : [];
  const nNew = Math.min(withNew.length, Math.ceil(n * 0.65));
  const chosen = withNew.slice(0, nNew);
  const rest = shuffle(pool.filter(w => !chosen.includes(w)));
  while (chosen.length < n && rest.length) chosen.push(rest.pop());
  while (chosen.length < n && pool.length) chosen.push(rnd(pool));
  return shuffle(chosen).join(' ');
}
const sentPool = al => SENT.filter(s => okChars(s.t, al) && (!al.shift || /^[A-Z]/.test(s.t)));
function genSentences(L, al, n, thema) {
  const pool = sentPool(al);
  const pref = thema ? shuffle(pool.filter(s => s.thema === thema)) : [];
  const nl = newLettersOf(L).concat(L.nieuw.filter(k => /^[?!:'\-0-9]$/.test(k)));
  const withNew = nl.length ? shuffle(pool.filter(s => nl.some(k => s.t.includes(k)))) : [];
  const chosen = [];
  [pref, withNew, shuffle(pool)].forEach(src => { for (const s of src) { if (chosen.length >= n) break; if (!chosen.includes(s)) chosen.push(s); } });
  let txt = chosen.map(s => s.t).join(' ');
  if (chosen.length < n) txt = (txt ? txt + ' ' : '') + genWords(L, al, (n - chosen.length) * 4);
  return txt;
}
/* gekke zinnetjes (assets/data/grappig.json, gemaakt met tools/grappig.py): alleen zinnen die het kind in deze les al kan typen */
function genGek(L, al, n) {
  const pool = GEK.filter(z => z.vanaf <= L.id && okChars(z.t, al) && (!al.shift || /^[A-Z]/.test(z.t)));
  if (!pool.length) return genWords(L, al, n * 4);
  const nieuw = shuffle(pool.filter(z => z.vanaf >= L.id - 2)), rest = shuffle(pool.filter(z => z.vanaf < L.id - 2));
  return nieuw.concat(rest).slice(0, n).map(z => z.t).join(' ');
}
function genNames(al, n) {
  const pool = NAMES.filter(w => okChars(w, al));
  return shuffle(pool).slice(0, n).join(' ');
}
function genLong(L, al, minLen) {
  let out = '';
  const pool = shuffle(sentPool(al));
  let i = 0;
  while (out.length < minLen && pool.length) { out += (out ? ' ' : '') + pool[i % pool.length].t; i++; }
  return out || genWords(L, al, 40);
}
function buildExercise(L, spec) {
  const al = allowedFor(L.id);
  const base = { label: spec.label, blind: !!spec.blind, kind: 'normal' };
  switch (spec.soort) {
    case 'vast': return { ...base, text: spec.tekst };
    case 'drill': return { ...base, text: genDrill(L) };
    case 'combi': return { ...base, text: genCombi(L, al) };
    case 'woorden': return { ...base, text: genWords(L, al, spec.aantal || 7) };
    case 'zinnen': return { ...base, text: genSentences(L, al, spec.aantal || 2, spec.thema) };
    case 'namen': return { ...base, text: genNames(al, spec.aantal || 6) };
    case 'gek': return { ...base, text: genGek(L, al, spec.aantal || 2) };
    case 'tekst': return { ...base, text: TEXTS[spec.thema] || genLong(L, al, 300), long: true };
    case 'race': return { ...base, kind: 'race', tempo: spec.tempo || 50, text: genWords(L, al, spec.aantal || 8) };
    case 'snelheid': return { ...base, kind: 'speed', seconds: spec.seconden || 60, text: genLong(L, al, 700), long: true };
    default: return { ...base, text: genWords(L, al, 6) };
  }
}
function buildExam(kind) {
  const a = shuffle(EXAMS);
  return { label: kind === 'examen' ? 'Examen' : 'Proefexamen', kind: 'exam', exam: kind, seconds: kind === 'examen' ? CFG.EXAM_SEC : CFG.PROEF_SEC, text: a.join(' '), long: true };
}

/* ================= raceweekend ================= */
/* Elke les is een raceweekend: Garage (nieuwe toetsen) -> Training -> Tunnel (blind) -> Race tegen Flits.
   De oefeningen uit lessen.json blijven gelijk; alleen de volgorde wordt garage/training/tunnel/race,
   en een les zonder race krijgt er een aan het eind (woorden uit de les zelf, Flits net iets sneller dan de training). */
const FASEN = [['garage', 'Garage'], ['training', 'Training'], ['tunnel', 'Tunnel'], ['race', 'Race']];
const FASENAAM = Object.fromEntries(FASEN);
const DELEN = [['spoiler', 'spoiler'], ['strepen', 'racestrepen'], ['uitlaat', 'turbo-uitlaat'], ['velgen', 'velgen']];
function weekendPlan(L) {
  if (!L || L.soort === 'proef' || L.soort === 'examen' || !L.oefeningen || !L.oefeningen.length) return [];
  const f = { garage: [], training: [], tunnel: [], race: [] };
  L.oefeningen.forEach((o, i) => {
    if (o.soort === 'race') f.race.push({ spec: o, fase: 'race' });
    else if (o.blind) f.tunnel.push({ spec: o, fase: 'tunnel' });
    else if (i === 0 && L.nieuw.length && (o.soort === 'drill' || o.soort === 'vast')) f.garage.push({ spec: o, fase: 'garage' });
    else f.training.push({ spec: o, fase: 'training' });
  });
  if (!f.race.length) f.race.push({ spec: { soort: 'race', label: 'Race tegen Flits', eigen: true }, fase: 'race' });
  return [...f.garage, ...f.training, ...f.tunnel, ...f.race];
}
/* race-tekst voor een les zonder eigen race: woorden die het kind in deze les al typte */
function eigenRaceTekst(L) {
  const echt = new Set(WORDS.concat(GEK.flatMap(z => z.t.split(' '))));   // echte woorden eerst, rijtjes als 'rfr' alleen als het niet anders kan
  const alle = shuffle([...new Set(R.words.filter(w => w.length >= 2 && w.length <= 10))]);
  const uniq = alle.filter(w => echt.has(w)).concat(alle.filter(w => !echt.has(w)));
  const doel = L.id <= 3 ? 24 : L.id <= 14 ? 40 : 52;
  const out = []; let len = 0;
  for (const w of uniq) { if (len >= doel) break; out.push(w); len += w.length + 1; }
  if (out.length >= 3) return out.join(' ');
  return genWords(L, allowedFor(L.id), 7) || 'fj jf fj jf';
}
/* Flits rijdt net iets sneller dan het kind in de training (de stem zegt dat ook) */
function raceTempo(standaard) {
  const t = R.trainApm.filter(x => x > 0);
  if (!t.length) return standaard || 40;
  return Math.max(12, Math.min(130, Math.round(t.reduce((a, b) => a + b, 0) / t.length * 1.04)));
}
let W = null;   // de 3D-wereld; false = lukt niet op deze computer
const want3D = () => !!(S && S.settings.world3d && !S.settings.calm && !matchMedia('(prefers-reduced-motion: reduce)').matches);
function world() {
  if (W && W.mislukt && W.mislukt()) { W.pauze(true); W = false; }
  if (!want3D() || !window.FV3D || W === false) return null;
  if (!W) { try { W = window.FV3D.maak($('#wereld'), { nick: S.nick, kleur: S.color, geluid: S.settings.sfx, muziek: S.settings.muziek }) || false; } catch (e) { W = false; } }
  return W || null;
}
function wtoast(t) { $('#wereld').querySelectorAll('.w-toast').forEach(x => x.remove()); const d = mk('div', 'w-toast', t); $('#wereld').appendChild(d); setTimeout(() => d.remove(), 2300); }
function renderFasen() {
  const box = $('#ex-fasen');
  if (!R || R.examLike || R.drill || !R.plan.length) { box.innerHTML = ''; return; }
  const cur = R.plan[R.idx].fase;
  const aanwezig = FASEN.filter(([k]) => R.plan.some(p => p.fase === k));
  const ci = aanwezig.findIndex(([k]) => k === cur);
  box.innerHTML = aanwezig.map(([k, n], i) => {
    const mijn = R.plan.map((p, j) => [p, j]).filter(([p]) => p.fase === k);
    const dots = mijn.length > 1 ? '<em>' + mijn.map(([, j]) => '<i class="' + (j < R.idx ? 'done' : j === R.idx ? 'cur' : '') + '"></i>').join('') + '</em>' : '';
    return '<div class="fase ' + (i < ci ? 'klaar' : i === ci ? 'nu' : '') + '"><b>' + (i + 1) + '</b><span>' + n + '</span>' + dots + '</div>';
  }).join('<span class="fpijl">›</span>');
}
function hud() {
  if (!R || !R.w3) return;
  const f = R.item ? R.item.fase : 'training';
  let h;
  if (R.ex.kind === 'race') h = '<span id="w-pos">Start</span>' + (S.settings.dys ? '' : '<span>Flits rijdt ' + R.ex.tempo + ' per minuut</span>');
  else if (f === 'garage') h = '<span>Garage · onderdelen ' + R.delen + '/4</span>';
  else if (f === 'tunnel') h = '<span>Tunnel · niet kijken</span>';
  else h = '<span>' + (R.ex.kind === 'speed' ? 'Snelheidsronde' : 'Trainingsrondje') + ' · eigen tempo</span>';
  $('#w-hud').innerHTML = h;
}
function comboShow() {
  const c = $('#w-combo'); $('#w-combo-n').textContent = R.combo;
  c.classList.toggle('heet', R.combo >= 10 && R.combo < 25); c.classList.toggle('vuur', R.combo >= 25);
  c.classList.add('pop'); setTimeout(() => c.classList.remove('pop'), 110);
}
/* 3-2-1-GO in de 3D-wereld; de klok (en Flits) starten pas bij GO */
function aftellen() {
  R.wachtGo = true; const a = $('#w-aftel'); const piep = (f, d) => { if (S.settings.sfx) beep(f, d, 'square', .04); };
  [3, 2, 1].forEach((n, k) => R.timers.push(setTimeout(() => { a.innerHTML = '<span>' + n + '</span>'; piep(440, .15); }, 400 + k * 700)));
  R.timers.push(setTimeout(() => { a.innerHTML = '<span>GO!</span>'; piep(880, .3); R.wachtGo = false; startClock(); focusSink(); setFlits('juich', 'Daar gaan we! Netjes typen, dan haal je me in.'); }, 2500));
  R.timers.push(setTimeout(() => { a.innerHTML = ''; }, 3300));
}

/* ================= munten, eigen kart en vingersterren (sinds 15-10-2026) =================
   Munten: elk woord dat je af typt = een munt (goud = zonder fout, 2 munten; zilver = met fout, 1 munt). Race gewonnen = +10.
   Les klaar = +5 per ster. Netjes typen levert dus het meest op, niet snel typen ("netjes gaat voor snel").
   Garage-winkel: met munten koop je blijvende spullen voor je kart; na bepaalde lessen komt er iets nieuws in de winkel.
   Vingersterren: elke vinger (en de duimen) heeft een ster. Typt die vinger lang genoeg (STER_MIN toetsen) heel netjes
   (lopend gemiddelde >= STER_ACC), dan wordt zijn ster goud. Alle 9 goud = de gouden lak (niet te koop). */
const VAKKEN = [['lak', 'Lak'], ['helm', 'Helm'], ['spoiler', 'Spoiler'], ['velgen', 'Velgen'], ['vlam', 'Turbovlam'], ['spoor', 'Spoor'], ['vlag', 'Vlag']];
// [id, vak, naam, prijs, beschikbaar na les, uiterlijk]
const WINKEL = [
  ['lak-eigen', 'lak', 'Jouw eigen kleur', 0, 0, null],
  ['lak-rood', 'lak', 'Brandweerrood', 40, 1, { kleur: '#e5484d' }],
  ['lak-groen', 'lak', 'Grasgroen', 40, 1, { kleur: '#12a26b' }],
  ['lak-roze', 'lak', 'Kauwgomroze', 40, 2, { kleur: '#ff6fa8' }],
  ['lak-oranje', 'lak', 'Mandarijn', 40, 2, { kleur: '#ff9f2f' }],
  ['lak-paars', 'lak', 'Paars', 50, 3, { kleur: '#7b4dff' }],
  ['lak-zwart', 'lak', 'Nachtzwart', 60, 4, { kleur: '#2b2f45' }],
  ['lak-wit', 'lak', 'Sneeuwwit', 60, 5, { kleur: '#f4f5fa' }],
  ['lak-neon', 'lak', 'Neongeel', 90, 6, { kleur: '#d9ff3c' }],
  ['lak-tijger', 'lak', 'Tijgerstrepen', 150, 10, { patroon: 'tijger' }],
  ['lak-vlammen', 'lak', 'Vlammen', 200, 15, { patroon: 'vlammen' }],
  ['lak-luipaard', 'lak', 'Luipaardvlekken', 220, 19, { patroon: 'luipaard' }],
  ['lak-regenboog', 'lak', 'Regenboog', 300, 23, { patroon: 'regenboog' }],
  ['lak-goud', 'lak', 'Gouden lak', 0, 'goud', { patroon: 'goud' }],
  ['helm-wit', 'helm', 'Witte helm', 0, 0, { kleur: '#ffffff' }],
  ['helm-rood', 'helm', 'Rode helm', 30, 1, { kleur: '#e5484d' }],
  ['helm-geel', 'helm', 'Gele helm', 30, 2, { kleur: '#ffc93c' }],
  ['helm-zwart', 'helm', 'Zwarte helm', 30, 3, { kleur: '#2b2f45' }],
  ['helm-streep', 'helm', 'Racestreep', 70, 5, { kleur: '#ffffff', patroon: 'streep' }],
  ['helm-vlekken', 'helm', 'Luipaardhelm', 120, 12, { kleur: '#ffc93c', patroon: 'vlekken' }],
  ['helm-ruimte', 'helm', 'Ruimtehelm', 220, 20, { kleur: '#ffffff', patroon: 'bol' }],
  ['spoiler-klein', 'spoiler', 'Kleine spoiler', 0, 0, { type: 'klein' }],
  ['spoiler-groot', 'spoiler', 'Grote spoiler', 90, 6, { type: 'groot' }],
  ['spoiler-dubbel', 'spoiler', 'Dubbeldekker', 150, 14, { type: 'dubbel' }],
  ['spoiler-vleugels', 'spoiler', 'Vleugels', 250, 24, { type: 'vleugels' }],
  ['velg-zilver', 'velgen', 'Zilveren velgen', 0, 0, { kleur: '#d9dbe6' }],
  ['velg-zwart', 'velgen', 'Zwarte velgen', 40, 2, { kleur: '#2b2f45' }],
  ['velg-rood', 'velgen', 'Rode velgen', 50, 4, { kleur: '#e5484d' }],
  ['velg-neon', 'velgen', 'Neon velgen', 120, 9, { kleur: '#3cffd0', neon: true }],
  ['velg-goud', 'velgen', 'Gouden velgen', 200, 16, { kleur: '#ffc93c', neon: true }],
  ['vlam-oranje', 'vlam', 'Oranje turbovlam', 0, 0, { kleur: '#ff9f2f' }],
  ['vlam-blauw', 'vlam', 'Blauwe turbovlam', 60, 3, { kleur: '#3aa0ff' }],
  ['vlam-groen', 'vlam', 'Groene turbovlam', 80, 8, { kleur: '#38e07b' }],
  ['vlam-regenboog', 'vlam', 'Regenboogvlam', 180, 18, { kleur: 'regenboog' }],
  ['spoor-geen', 'spoor', 'Geen spoor', 0, 0, null],
  ['spoor-vonken', 'spoor', 'Vonkenspoor', 100, 7, { soort: 'vonk' }],
  ['spoor-sterren', 'spoor', 'Sterrenspoor', 150, 13, { soort: 'ster' }],
  ['spoor-confetti', 'spoor', 'Confettispoor', 220, 22, { soort: 'confetti' }],
  ['vlag-geen', 'vlag', 'Geen vlag', 0, 0, null],
  ['vlag-geel', 'vlag', 'Gele vlag', 80, 11, { kleur: '#ffc93c' }],
  ['vlag-finish', 'vlag', 'Finishvlag', 140, 17, { kleur: 'geblokt' }]
];
const STANDAARD = { lak: 'lak-eigen', helm: 'helm-wit', spoiler: 'spoiler-klein', velgen: 'velg-zilver', vlam: 'vlam-oranje', spoor: 'spoor-geen', vlag: 'vlag-geen' };
const VINGERS = ['lp', 'lr', 'lm', 'li', 'th', 'ri', 'rm', 'rr', 'rp'];
const VNAAM = { lp: 'Linker pink', lr: 'Linker ringvinger', lm: 'Linker middelvinger', li: 'Linker wijsvinger', th: 'Duimen', ri: 'Rechter wijsvinger', rm: 'Rechter middelvinger', rr: 'Rechter ringvinger', rp: 'Rechter pink' };
const STER_MIN = 120, STER_ACC = 0.97;
const MUNT_ICON = '<svg viewBox="0 0 24 24" class="i munt"><circle cx="12" cy="12" r="9.5" fill="#ffc93c" stroke="#1b1f3a" stroke-width="2"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="#a8790a" stroke-width="2"/></svg>';
const item = id => WINKEL.find(x => x[0] === id);
const alleGoud = (p = S) => VINGERS.every(f => p.vinger[f] && p.vinger[f].goud);
function beschikbaar(it, p = S) { const v = it[4]; return v === 'goud' ? alleGoud(p) : !v || !!(p.lessons[v] && p.lessons[v].done); }
const heeft = (id, p = S) => !!(p.bezit[id] || (item(id) && item(id)[3] === 0 && beschikbaar(item(id), p)));
function kartLook(p = S, pas) {
  const k = { ...STANDAARD, ...(p.kart || {}), ...(pas || {}) };
  const v = id => { const it = item(id); return it ? it[5] : null; };
  return { lak: k.lak === 'lak-eigen' ? { kleur: p.color } : v(k.lak) || { kleur: p.color }, helm: v(k.helm) || { kleur: '#ffffff' },
    spoiler: (v(k.spoiler) || {}).type || 'klein', velgen: v(k.velgen) || { kleur: '#d9dbe6' }, vlam: (v(k.vlam) || {}).kleur || '#ff9f2f',
    spoor: v(k.spoor) || null, vlag: (v(k.vlag) || {}).kleur || null, nummer: (p.kart && p.kart.nummer) || 0,
    sterren: VINGERS.map(f => (p.vinger[f] && p.vinger[f].goud ? 1 : 0)) };
}
/* vinger bijhouden: de vinger die de toets HAD moeten typen krijgt de goede of foute aanslag */
function telVinger(doel, goed) {
  if (!S || !R || R.examLike || doel == null) return;
  const f = doel === ' ' ? 'th' : FMAP[keyOf(doel).key]; if (!f || !VINGERS.includes(f)) return;
  const v = S.vinger[f] || (S.vinger[f] = { n: 0, a: 0.9, goud: false });
  v.n++; v.a = Math.round((v.a + ((goed ? 1 : 0) - v.a) * 0.03) * 1e4) / 1e4;
  if (!v.goud && v.n >= STER_MIN && v.a >= STER_ACC) {
    v.goud = true;
    const tekst = 'Gouden ster voor je ' + VNAAM[f].toLowerCase() + '!';
    if (R.w3) { wtoast(tekst); W.uiterlijk(kartLook()); W.ster(); } else toast(tekst);
    playSoft('rw_ster_goud');
    if (alleGoud()) setTimeout(() => toast('Alle vingersterren goud! De gouden lak ligt in je garage.'), 2800);
  }
}
/* munt voor een afgetypt woord */
function muntVoorWoord() {
  const goud = !R.woordFout; const w = goud ? 2 : 1;
  R.munten += w; S.munten += w; R.woordFout = false;
  if (R.w3) { if (R.muntOpBaan) W.pak(R.woordNr, goud); else W.pakNu(goud); }
  R.woordNr++;
  if (S.settings.sfx) { beep(goud ? 1320 : 990, .06, 'triangle', .03); beep(goud ? 1760 : 1320, .09, 'triangle', .03, .05); }
  muntShow();
}
function muntShow() {
  const m = $('#w-munt-n'); if (m) m.textContent = R ? R.munten : 0;
  const s = $('#st-munt'); if (s) s.textContent = R ? R.munten : 0;
  const c = $('#w-munt'); if (c) { c.classList.add('pop'); setTimeout(() => c.classList.remove('pop'), 110); }
}
/* woord-einden van de tekst als plek op de baan (0..1) */
function woordPlekken(t) { const f = []; for (let i = 0; i < t.length; i++) if (t[i] !== ' ' && (t[i + 1] === ' ' || i === t.length - 1)) f.push((i + 1) / t.length); return f; }

/* ---------- de garage ---------- */
let WG = null, gVak = 'lak', gPas = null;
function garage3D() {
  if (WG && WG.mislukt && WG.mislukt()) { WG.pauze(true); WG = false; }
  if (!want3D() || !window.FV3D || WG === false) return null;
  if (!WG) { try { WG = window.FV3D.maak($('#garage-3d'), { nick: S.nick, kleur: S.color, geluid: S.settings.sfx }) || false; } catch (e) { WG = false; } }
  return WG || null;
}
function swatch(it) {
  const v = it[5] || {}, k = v.kleur;
  const PAT = { tijger: 'repeating-linear-gradient(115deg,#ff9f2f 0 7px,#1b1f3a 7px 11px)', vlammen: 'linear-gradient(0deg,#e5484d 0 40%,#ff9f2f 40% 70%,#ffd23f 70%)',
    luipaard: 'radial-gradient(circle at 30% 30%,#6b4210 0 3px,transparent 4px),radial-gradient(circle at 70% 65%,#6b4210 0 3px,transparent 4px),#ffc93c',
    regenboog: 'linear-gradient(180deg,#e5484d,#ff9f2f,#ffd23f,#12a26b,#3a5bff,#7b4dff)', goud: 'linear-gradient(135deg,#fff3c4,#e8b923 45%,#a8790a)',
    streep: 'linear-gradient(0deg,#fff 0 38%,#e5484d 38% 62%,#fff 62%)', vlekken: 'radial-gradient(circle at 35% 35%,#6b4210 0 3px,transparent 4px),radial-gradient(circle at 68% 62%,#6b4210 0 3px,transparent 4px),#ffc93c',
    bol: 'radial-gradient(circle at 35% 30%,#fff 0 30%,#cfe9ff 31%)', geblokt: 'repeating-conic-gradient(#1b1f3a 0 25%,#fff 0 50%) 0 0/12px 12px',
    vonk: 'radial-gradient(circle,#fff 0 15%,#ffd23f 16% 40%,#ff9f2f 41% 60%,transparent 61%),#1b1f3a', ster: 'radial-gradient(circle,#fff 0 20%,#7ad7ff 21% 45%,transparent 46%),#1b1f3a',
    confetti: 'radial-gradient(circle at 25% 30%,#e5484d 0 3px,transparent 4px),radial-gradient(circle at 70% 35%,#3a5bff 0 3px,transparent 4px),radial-gradient(circle at 45% 72%,#12a26b 0 3px,transparent 4px),#ffc93c' };
  let bg = '#e9e4da';
  if (it[0] === 'lak-eigen') bg = S.color;
  else if (v.patroon && PAT[v.patroon]) bg = PAT[v.patroon];
  else if (v.soort && PAT[v.soort]) bg = PAT[v.soort];
  else if (k === 'geblokt' || k === 'regenboog') bg = PAT[k];
  else if (v.type) bg = { klein: '#cfd4e2', groot: '#a7b0c8', dubbel: '#8a94b0', vleugels: '#6c7799' }[v.type];
  else if (k) bg = k;
  const ic = it[1] === 'spoiler' ? '<i class="sp sp-' + (v.type || 'klein') + '"></i>' : '';
  return '<span class="sw-k" style="background:' + bg + '">' + ic + '</span>';
}
function openGarage() {
  if (!S) return;
  stopAudio(); gPas = null;
  renderGarage(); show('garage');
  const w = garage3D();
  $('#garage-3d').classList.toggle('plat', !w);
  if (w) { w.naam(S.nick); w.delen(4); w.uiterlijk(kartLook()); w.modus('toonzaal'); w.pauze(false); } else if (WG) WG.pauze(true);
  if (!S.garageGezien) { S.garageGezien = today(); save(); play('rw_garage_welkom'); }
}
function renderGarage() {
  $('#g-titel').textContent = 'Garage van ' + S.nick;
  $('#g-munten').innerHTML = MUNT_ICON + '<b>' + S.munten + '</b> munten';
  $('#g-tabs').innerHTML = VAKKEN.map(([k, n]) => '<button class="g-tab' + (k === gVak ? ' on' : '') + '" data-vak="' + k + '">' + n + '</button>').join('');
  $('#g-tabs').querySelectorAll('[data-vak]').forEach(b => b.onclick = () => { gVak = b.dataset.vak; gPas = null; renderGarage(); if (WG) WG.uiterlijk(kartLook()); });
  const nu = { ...STANDAARD, ...S.kart }[gVak];
  $('#g-items').innerHTML = WINKEL.filter(it => it[1] === gVak && (it[4] !== 'goud' || alleGoud())).map(it => {
    const [id, , naam, prijs, vanaf] = it; const kan = beschikbaar(it), bezit = heeft(id);
    let knop, cls = '';
    if (bezit && nu === id) { knop = '<button class="btn small" disabled>In gebruik</button>'; cls = ' aan'; }
    else if (bezit) knop = '<button class="btn small" data-kies="' + id + '">Kies</button>';
    else if (!kan) { knop = '<span class="g-slot">' + ICON.lock + 'Na les ' + vanaf + '</span>'; cls = ' slot'; }
    else if (S.munten >= prijs) knop = '<button class="btn small yellow" data-koop="' + id + '">Koop ' + MUNT_ICON + prijs + '</button>';
    else knop = '<span class="g-slot">Nog ' + (prijs - S.munten) + ' munten</span>';
    return '<div class="g-item' + cls + (gPas === id ? ' pas' : '') + '" data-pas="' + id + '">' + swatch(it) + '<b>' + H(naam) + '</b>' + (prijs && !bezit ? '<small>' + MUNT_ICON + prijs + '</small>' : '<small>' + (bezit ? 'Van jou' : 'Gratis') + '</small>') + knop + '</div>';
  }).join('');
  $('#g-items').querySelectorAll('[data-pas]').forEach(el => el.addEventListener('click', e => {
    if (e.target.closest('button')) return;
    gPas = el.dataset.pas; if (WG) WG.uiterlijk(kartLook(S, { [gVak]: gPas }));
    $('#g-items').querySelectorAll('.g-item').forEach(x => x.classList.toggle('pas', x === el));
  }));
  $('#g-items').querySelectorAll('[data-kies]').forEach(b => b.onclick = () => { S.kart[gVak] = b.dataset.kies; gPas = null; save(); renderGarage(); if (WG) WG.uiterlijk(kartLook()); sfx('step'); });
  $('#g-items').querySelectorAll('[data-koop]').forEach(b => b.onclick = () => {
    const it = item(b.dataset.koop); if (!it || S.munten < it[3] || !beschikbaar(it)) return;
    S.munten -= it[3]; S.bezit[it[0]] = today(); S.kart[gVak] = it[0]; gPas = null; save();
    toast('Gekocht: ' + it[2] + '!'); sfx('win'); renderGarage(); renderTop(); if (WG) { WG.uiterlijk(kartLook()); WG.ster(); }
  });
  $('#g-nummer').value = S.kart.nummer || '';
  $('#g-vingers').innerHTML = VINGERS.map(f => {
    const v = S.vinger[f] || { n: 0, a: 0.9, goud: false };
    const voortgang = v.goud ? 100 : Math.round(Math.min(1, v.n / STER_MIN) * Math.min(1, Math.max(0, (v.a - 0.9) / (STER_ACC - 0.9))) * 100);
    return '<div class="g-vinger' + (v.goud ? ' goud' : '') + '"><span class="g-ster f-' + (FCLASS[f] || 'thumb') + '">' + ICON.star + '</span><div><b>' + VNAAM[f] + '</b><div class="bar"><i style="width:' + voortgang + '%"></i></div><small>' + (v.goud ? 'Goud!' : v.n < 20 ? 'Nog niet genoeg getypt' : voortgang + '% op weg naar goud') + '</small></div></div>';
  }).join('');
}
$('#g-nummer').addEventListener('change', e => { const n = Math.max(0, Math.min(99, parseInt(e.target.value, 10) || 0)); S.kart.nummer = n; e.target.value = n || ''; save(); if (WG) WG.uiterlijk(kartLook()); });


/* ---------- race met vier (sinds 15-10-2026) ----------
   Flits rijdt net iets sneller dan het kind in de training, Vlam (vos) iets langzamer, Hop (haas) het langzaamst.
   Plek = hoeveel rivalen eerder over de finish waren. (De cup per gebied is op 15-10-2026 op verzoek weer weggehaald.) */
const RIVALEN = [['flits', 'Flits'], ['vlam', 'Vlam'], ['hop', 'Hop']];   // van snel naar langzaam
const zoneVan = id => ZONES.find(z => id >= z.van && id <= z.tot);
const woordBaan = t => { const a = []; let start = 0; for (let i = 0; i <= t.length; i++) if (i === t.length || t[i] === ' ') { if (i > start) a.push({ f: i / t.length, w: t.slice(start, i) }); start = i + 1; } return a; };

/* ================= algemene UI ================= */
function applySettings() {
  const b = document.body.classList;
  b.toggle('dys', S.settings.dys); b.toggle('calm', S.settings.calm);
  b.toggle('nokbd', !S.settings.kbd); b.toggle('nohands', !S.settings.hands);
  [W, WG].forEach(w => { if (w && w.geluid) w.geluid(S.settings.sfx); if (w && w.muziek) w.muziek(S.settings.muziek); });
}
function renderTop() {
  if (!S) return;
  const st = streak();
  $('#chip-streak').innerHTML = ICON.zap + st + (st === 1 ? ' dag' : ' dagen');
  $('#chip-xp').innerHTML = MUNT_ICON + S.munten + ' munten';
  $('#chip-nick').innerHTML = '<span class="avatar" style="background:' + S.color + '">' + H(S.nick.charAt(0).toUpperCase()) + '</span><span class="hide-sm">' + H(S.nick) + '</span>';
}
let screen = 'loading';
/* tabblad op de achtergrond: 3D-wereld (motor, muziek) stilzetten; terug: weer aan als die wereld in beeld hoort */
document.addEventListener('visibilitychange', () => {
  if (W) W.pauze(document.hidden || screen !== 'ex' || !R || !R.w3);
  if (WG) WG.pauze(document.hidden || screen !== 'garage');
});
function show(id) {
  if (id !== 'ex') kijkUit();   // spiek-check: camera uit zodra je de les verlaat
  screen = id;
  $('#loading').style.display = 'none';
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === 's-' + id));
  document.body.classList.toggle('rw3d-on', id === 'ex' && $('#s-ex').classList.contains('rw3d'));
  if (W) W.pauze(id !== 'ex');
  if (WG) WG.pauze(id !== 'garage');
  window.scrollTo({ top: 0, behavior: 'auto' });
  renderTop();
}
const toastQ = [];
function toast(msg) { toastQ.push(msg); if (toastQ.length === 1) showToast(); }
function showToast() {
  const t = $('#toast'); t.textContent = toastQ[0]; t.classList.add('on');
  setTimeout(() => { t.classList.remove('on'); setTimeout(() => { toastQ.shift(); if (toastQ.length) showToast(); }, 300); }, 2600);
}
function confetti() {
  if (S.settings.calm || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cols = ['#ffc93c', '#3a5bff', '#16b277', '#ff6fa8', '#ff9f43'];
  for (let i = 0; i < 70; i++) {
    const c = mk('div', 'confetti');
    c.style.left = Math.random() * 100 + 'vw'; c.style.background = cols[i % cols.length];
    c.style.animationDuration = (1.6 + Math.random() * 1.6) + 's'; c.style.animationDelay = (Math.random() * .4) + 's';
    document.body.appendChild(c); setTimeout(() => c.remove(), 3800);
  }
}
document.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.closest('.sheet')) setTimeout(() => b.blur(), 0); });

/* ================= route ================= */
const PATH = [[330,640],[430,605],[550,625],[670,630],[780,600],[860,575],[905,520],[930,490],[985,450],[1050,415],[1115,372],[1165,345],[1235,333],[1300,352],[1330,402],[1305,458],[1282,508],[1300,560],[1350,592],[1425,606],[1505,598],[1580,573],[1640,540],[1700,470]];
function pathPoints(n) {
  const seg = []; let tot = 0;
  for (let i = 1; i < PATH.length; i++) { const d = Math.hypot(PATH[i][0] - PATH[i - 1][0], PATH[i][1] - PATH[i - 1][1]); seg.push(d); tot += d; }
  const pts = [];
  for (let k = 0; k < n; k++) {
    let t = tot * k / (n - 1), i = 0;
    while (i < seg.length - 1 && t > seg[i]) { t -= seg[i]; i++; }
    const f = seg[i] ? t / seg[i] : 0;
    pts.push([(PATH[i][0] + (PATH[i + 1][0] - PATH[i][0]) * f) / 2000 * 100, (PATH[i][1] + (PATH[i + 1][1] - PATH[i][1]) * f) / 848 * 100]);
  }
  return pts;
}
function nodeState(i) {
  const L = lessonById(i);
  const st = { cls: '', label: String(i), title: 'Les ' + i + ': ' + L.titel };
  if (isDone(i)) st.cls = 'done';
  else if (!paidOk(i)) st.cls = 'locked';
  else if (reachable(i)) st.cls = 'open';
  else st.cls = 'locked';
  if (i === firstOpen() && paidOk(i)) st.cls += ' next';
  if (i === 30) st.cls += ' exam';
  return st;
}
function onNode(i) {
  if (!paidOk(i)) return lockedModal(i);
  if (!reachable(i)) return toast('Eerst les ' + firstOpen() + ' afmaken, dan gaat deze open.');
  openLesson(i);
}
function renderMap() {
  const fo = firstOpen();
  const secs = S.days[today()] || 0, dayDone = secs >= CFG.DAY_GOAL;
  $('#hello-title').textContent = 'Hoi ' + S.nick + '!';
  let sub;
  const eerstCheck = fo === 1 && !S.typcheck && !Object.keys(S.lessons).length;   // nieuw: eerst de typ-check (twee minuten)
  if (eerstCheck) sub = 'Ik ben Flits. Eerst wil ik zien hoe jij nu typt: dat duurt twee minuten. Daarna beginnen we met les 1.';
  else if (fo === 1) sub = 'Ik ben Flits. Samen leer je typen met tien vingers, zonder te kijken. Een les duurt ongeveer 10 minuten, en fouten maken mag.';
  else if (fo && !paidOk(fo)) sub = 'Je hebt de gratis proeflessen gedaan. Knap hoor! Met de volledige cursus leer je alle letters, en haal je je diploma.';
  else if (fo === 30) sub = 'Je bent klaar voor het examen! Oefen eerst met het proefexamen als je wilt.';
  else if (fo) sub = 'Lekker bezig! Klaar voor les ' + fo + '? Fouten maken mag: je hoeft nooit opnieuw te beginnen.';
  else sub = 'Je hebt alles gehaald. Je bent een echte Flitsvingers!';
  $('#hello-sub').textContent = sub;
  $('#hello-img').src = IMG(dayDone ? 'rust' : (S.diploma ? 'diploma' : 'zwaai'));
  const btn = $('#btn-continue');
  if (eerstCheck) { btn.innerHTML = 'Start de typ-check <span class="kbdhint">Enter</span>'; btn.onclick = () => openTypcheck(); }
  else if (fo && paidOk(fo)) { btn.innerHTML = (fo === 30 ? 'Naar het examen' : 'Verder met les ' + fo) + ' <span class="kbdhint">Enter</span>'; btn.onclick = () => openLesson(fo); }
  else if (fo) { btn.innerHTML = 'Ontgrendel de cursus'; btn.onclick = () => lockedModal(fo); }
  else { btn.innerHTML = 'Bekijk je diploma'; btn.onclick = () => openDiploma(); }
  const pb = $('#btn-proef');
  pb.hidden = !(paidOk(29) && reachable(29));
  pb.onclick = () => openLesson(29);
  $('#btn-garage').onclick = () => openGarage();
  const rb = $('#btn-rapport'); rb.hidden = !S.typcheck; rb.onclick = () => openRapport();
  $('#dayring').style.setProperty('--p', Math.min(100, secs / CFG.DAY_GOAL * 100));
  $('#daymin').textContent = Math.floor(secs / 60);
  $('#day-msg').textContent = dayDone ? 'Je dag is af! Extra oefenen mag, maar hoeft niet. Morgen verder.' : '12 minuten per dag is genoeg. Daarna is je dag af.';
  const nb = Object.keys(S.badges).length;
  $('#minis').innerHTML = '<span class="chip">' + ICON.star + nb + ' stickers</span>' + (S.best.apm ? '<span class="chip">' + ICON.zap + 'record ' + S.best.apm + '/min</span>' : '');
  $('#route-sub').textContent = Object.keys(S.lessons).filter(k => S.lessons[k].done).length + ' van 30 lessen gehaald';
  /* kaart */
  const mw = $('#mapwrap');
  mw.querySelectorAll('.mnode,.mflits').forEach(e => e.remove());
  const pts = pathPoints(30);
  pts.forEach(([x, y], k) => {
    const i = k + 1, st = nodeState(i);
    const n = mk('button', 'mnode ' + st.cls);
    n.style.left = x + '%'; n.style.top = y + '%';
    n.innerHTML = i === 30 ? ICON.award : (st.cls.includes('locked') && !isDone(i) ? ICON.lock : i);
    n.title = st.title; n.setAttribute('aria-label', st.title);
    n.onclick = () => onNode(i);
    mw.appendChild(n);
  });
  const here = pts[Math.max(0, (fo || 30) - 1)];
  const fl = mk('img', 'mflits'); fl.src = IMG('zwaai'); fl.alt = ''; fl.style.left = here[0] + '%'; fl.style.top = here[1] + '%';
  mw.appendChild(fl);
  /* rooster (smalle schermen) */
  const route = $('#route'); route.innerHTML = '';
  for (let i = 1; i <= 30; i++) {
    const st = nodeState(i), n = mk('button', 'node ' + st.cls);
    if (i === 30) n.innerHTML = ICON.award;
    else if (isDone(i)) n.innerHTML = i + starsHTML(S.lessons[i].stars);
    else n.innerHTML = st.cls.includes('locked') ? ICON.lock : String(i);
    n.title = st.title; n.onclick = () => onNode(i);
    route.appendChild(n);
  }
  /* gebieden */
  $('#zones').innerHTML = ZONES.map(z => {
    const tot = z.tot - z.van + 1; let d = 0;
    for (let i = z.van; i <= z.tot; i++) if (isDone(i)) d++;
    return '<div class="zone"><b>' + H(z.naam) + '</b><span>Les ' + z.van + ' t/m ' + z.tot + ' · ' + d + '/' + tot + '</span><div class="bar"><i style="width:' + Math.round(d / tot * 100) + '%"></i></div></div>';
  }).join('');
  /* oproep */
  const cta = $('#cta');
  if (unlocked()) {
    $('#cta-title').textContent = S.diploma ? 'Je diploma' : 'Op weg naar je diploma';
    $('#cta-text').textContent = S.diploma ? 'Gefeliciteerd! Bekijk, print of deel je diploma.' : 'Bij het examen typ je 5 minuten lang. Haal je ' + (S.settings.dys ? CFG.NORM_DYS : CFG.NORM) + ' aanslagen per minuut met maximaal 3% fouten, dan krijg je je diploma.';
    const b = $('#cta-btn'); b.textContent = S.diploma ? 'Bekijk diploma' : 'Bekijk je stickers'; b.removeAttribute('href');
    b.onclick = e => { e.preventDefault(); S.diploma ? openDiploma() : openBadges(); };
  } else {
    $('#cta-title').textContent = 'Vond je het leuk?';
    $('#cta-text').textContent = 'De volledige cursus: 30 lessen, races, proefexamens en een diploma. ' + PRIJS_ZIN() + ', geen abonnement.';
    const b = $('#cta-btn'); b.textContent = 'Bekijk de cursus'; b.href = 'index.html#prijs'; b.onclick = null;
  }
  cta.hidden = false;
}

/* ================= lessen openen ================= */
let curLesson = null;
/* bezoekersteller (GoatCounter, zonder cookies): alleen totalen per gebeurtenis, geen namen of codes */
const tel = (path, title) => { try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path, title, event: true }); } catch (e) {} };
function openLesson(id) {
  const L = lessonById(id); if (!L) return;
  if (!paidOk(id)) return lockedModal(id);
  if (id <= 3) tel('les-' + id + '-gestart', 'Les ' + id + ' gestart');
  stopTimers(); curLesson = L; R = null;
  const zone = ZONES.find(z => id >= z.van && id <= z.tot);
  $('#intro-kicker').textContent = 'Les ' + id + ' van 30' + (zone ? ' · ' + zone.naam : '');
  $('#intro-title').textContent = L.titel;
  const kn = $('#intro-keys'); kn.innerHTML = '';
  L.nieuw.forEach(k => {
    const c = mk('div', 'kcap', k === 'SHIFT' ? 'Shift' : (k === ' ' ? 'Spatie' : k.toUpperCase()));
    const f = FMAP[k === 'SHIFT' ? 'lshift' : k];
    c.style.background = 'var(--f-' + (FCLASS[f] || 'thumb') + ')';
    kn.appendChild(c);
  });
  $('#intro-text').textContent = L.intro;
  const exl = $('#intro-exlist');
  const examLike = L.soort === 'proef' || L.soort === 'examen';
  exl.innerHTML = examLike ? '' : lesPlan(L).map((p, i) => '<span>' + (i + 1) + '. ' + (p.fase === 'race' ? '' : FASENAAM[p.fase] + ': ') + H(p.spec.label) + '</span>').join('');
  $('#intro-visual').hidden = examLike;
  const prep = $('#exam-prep');
  prep.hidden = !examLike;
  const startBtn = $('#intro-start');
  startBtn.disabled = false;
  startBtn.innerHTML = 'Ik ben er klaar voor <span class="kbdhint">Spatie</span>';
  if (examLike) {
    const norm = S.settings.dys ? CFG.NORM_DYS : CFG.NORM;
    const isExam = L.soort === 'examen';
    prep.innerHTML = '<div class="grid4" style="grid-template-columns:repeat(3,1fr)">' +
      '<div class="stat"><b>' + (isExam ? 5 : 3) + ' min</b><span>typen</span></div>' +
      '<div class="stat"><b>' + norm + '</b><span>aanslagen per minuut</span></div>' +
      '<div class="stat"><b>max 3%</b><span>fouten</span></div></div>' +
      (S.settings.dys ? '<p style="font-weight:700">De dyslexie-modus staat aan, dus de eis is ' + CFG.NORM_DYS + ' aanslagen per minuut.</p>' : '') +
      (S.proef.length ? '<p style="font-weight:700;margin-top:8px">Je beste proefexamen: ' + Math.max(...S.proef.map(p => p.apm)) + ' aanslagen per minuut.</p>' : '') +
      (isExam ? '<label class="fl" for="dipname">Naam op het diploma (alleen de voornaam is genoeg)</label><input class="field" id="dipname" maxlength="30" placeholder="Bijvoorbeeld: Sam" autocomplete="off">' +
        '<label class="check"><input type="checkbox" id="parentok"><span>Ik ben de ouder of verzorger en kijk mee tijdens het examen. Mijn kind typt zelf, zonder hulp.</span></label>' : '');
    if (isExam) {
      startBtn.disabled = true;
      const chk = $('#parentok');
      chk.onchange = () => { startBtn.disabled = !chk.checked; };
    }
    startBtn.innerHTML = isExam ? 'Start het examen' : 'Start het proefexamen';
  } else {
    const kb = $('#kbd-intro'); renderKeyboard(kb);
    const keysShown = L.nieuw.map(k => k === 'SHIFT' ? ['lshift', 'rshift'] : [k]).flat();
    kb.querySelectorAll('.key').forEach(k => { if (!keysShown.includes(k.dataset.key) && !HOME.includes(k.dataset.key) && k.dataset.key !== ' ') k.classList.add('dim'); });
    setNextKeys(kb, keysShown);
    const h = $('#hands-intro'); renderHands(h); setFingers(h, keysShown.map(k => FMAP[k]).filter(Boolean));
  }
  spiekLijn();
  show('intro');
  play('intro_' + id);
}
$('#intro-speak').onclick = () => curLesson && play('intro_' + curLesson.id, true);
$('#intro-start').onclick = () => startLesson();

/* ================= Flits in de oefening ================= */
let flitsTimer = null;
function setFlits(pose, say, ms) {
  const img = $('#flits-img'); clearTimeout(flitsTimer);
  if (!img.src.endsWith(IMG(pose))) img.src = IMG(pose);
  if (!S.settings.calm) { img.classList.remove('bounce'); void img.offsetWidth; img.classList.add('bounce'); }
  if (say != null) $('#flits-say').textContent = say;
  /* in de 3D-wereld praat Flits via een ballon rechtsboven in beeld */
  const bi = $('#w-ballon-img'); if (!bi.src.endsWith(IMG(pose))) bi.src = IMG(pose);
  if (say != null) { $('#w-ballon-say').textContent = say; const bl = $('#w-ballon'); bl.classList.remove('pop'); void bl.offsetWidth; bl.classList.add('pop'); }
  if (ms) flitsTimer = setTimeout(() => { if (R && R.ex) setFlits(R.ex.blind ? 'blind' : 'typen', R.ex.blind ? 'Niet spieken!' : 'Lekker bezig!'); }, ms);
}

/* ================= oefenen ================= */
let R = null;
const sink = $('#sink');
let composing = false, capsOn = false;
function focusSink() { if (screen === 'ex' && R && !R.waiting) { try { sink.focus({ preventScroll: true }); } catch (e) { sink.focus(); } } }
sink.addEventListener('compositionstart', () => { composing = true; });
sink.addEventListener('compositionend', () => { composing = false; drainSink(); });
sink.addEventListener('input', () => { if (!composing) drainSink(); });
sink.addEventListener('blur', () => { setTimeout(() => { $('#typebox').classList.toggle('unfocused', screen === 'ex' && R && !R.waiting && document.activeElement !== sink && $('#modal').hidden); }, 60); });
sink.addEventListener('focus', () => $('#typebox').classList.remove('unfocused'));
$('#typebox').addEventListener('mousedown', e => { if (!e.target.closest('button')) { e.preventDefault(); focusSink(); } });
function drainSink() {
  const v = sink.value; sink.value = '';
  for (let ch of v) {
    if (ch === '\u2019' || ch === '\u2018') ch = "'";
    if (ch === '\u00a0') ch = ' ';
    typeChar(ch);
  }
}
sink.addEventListener('keydown', e => {
  capsOn = e.getModifierState && e.getModifierState('CapsLock');
  if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); return; }
  if (e.key === 'Enter') { e.preventDefault(); if (R && R.waiting) nextStep(); return; }
  if (e.key === ' ' && R && R.waiting) { e.preventDefault(); nextStep(); }
});

function stopTimers() { if (R) { clearInterval(R.tick); R.tick = null; (R.timers || []).forEach(clearTimeout); R.timers = []; R.wachtGo = false; } const a = $('#w-aftel'); if (a) a.innerHTML = ''; }

/* ================= meting per toets (sinds 1-11-2026) =================
   Per letter: hoe vaak getypt, hoe vaak eerst een andere toets, en de zoektijd (van de vorige goede toets tot de eerste druk
   op deze plek). Pauzes langer dan 5 s tellen niet mee (dan was het kind even weg). In S.meting: [n, fout, msSom, msN];
   bij n >= 200 halveren we alles, zodat de meting over de laatste lessen gaat. In S.wissel: 'rt' = moest R, typte T. */
const ZOEK_MAX = 5000;
function meetToets(doel, zoek, fouten, mis) {
  if (R.check) {   // de typ-check bewaart alles per plek, voor het rapport
    R.chk.zoek[R.pos] = zoek; R.chk.fout[R.pos] = fouten;
    mis.forEach(c => { if (/[a-z]/.test(c) && /[a-z]/.test(doel)) R.chk.w[doel + c] = (R.chk.w[doel + c] || 0) + 1; });
    return;
  }
  if (R.drill || !/^[a-z ]$/.test(doel)) return;
  if (zoek != null) { const lz = R.lesZoek[doel] || (R.lesZoek[doel] = [0, 0]); lz[0] += zoek; lz[1]++; }   // voor de tip van Flits na de les
  mis.forEach(c => { if (/[a-z]/.test(c) && doel !== ' ') R.lesWissel[doel + c] = (R.lesWissel[doel + c] || 0) + 1; });
  S.meting = S.meting || {}; S.wissel = S.wissel || {};
  const m = S.meting[doel] || (S.meting[doel] = [0, 0, 0, 0]);
  m[0]++; if (fouten) m[1]++;
  if (zoek != null) { m[2] += Math.round(zoek); m[3]++; }
  if (m[0] >= 200) S.meting[doel] = m.map(x => Math.round(x / 2));
  mis.forEach(c => { if (/[a-z]/.test(c) && doel !== ' ') S.wissel[doel + c] = (S.wissel[doel + c] || 0) + 1; });
}

/* ================= aanpassen per kind (sinds 1-11-2026) =================
   Wat het typrapport belooft, gebeurt hier: (1) zag de ouder het kind naar de handen kijken, dan krijgen les 2 en 3 een extra
   blind-rondje; (2) zoekletters uit de typ-check krijgen een extra blind-rondje in de les waarin ze erbij komen; (3) letters die
   door elkaar gaan krijgen extra woorden zodra het kind ze allebei kent (die les en de twee lessen erna). Hooguit twee extra's per
   les, zodat een les rond de tien minuten blijft. Het opwarmen kiest de zwakste letters uit de meting van alle lessen. */
function zoekLettersCheck() {
  const tc = S.typcheck; if (!tc || !tc.l || !window.FVRapport) return [];
  return Object.keys(tc.l).filter(c => window.FVRapport.soort(tc.l[c]) === 'zoekt');
}
function wisselParen() {   // [a, b]-paren die door elkaar gaan, sterkste eerst (typ-check en lessen samen)
  const m = {};
  [(S.typcheck || {}).w || {}, S.wissel || {}].forEach(w => Object.entries(w).forEach(([k, n]) => {
    if (!/^[a-z]{2}$/.test(k)) return; const key = [k[0], k[1]].sort().join(''); m[key] = (m[key] || 0) + n;
  }));
  return Object.entries(m).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).map(([k]) => [k[0], k[1]]);
}
function paarTekst(a, b, al) {
  const w = shuffle(WORDS.filter(x => x.length <= 9 && okChars(x, al) && x.includes(a) && x.includes(b)));
  if (w.length >= 4) return w.slice(0, 8).join(' ');
  const een = shuffle(WORDS.filter(x => x.length <= 8 && okChars(x, al) && (x.includes(a) || x.includes(b))));
  return [a + b, b + a, a + a + b, b + b + a, ...w, ...een.slice(0, 5 - w.length)].join(' ');
}
function letterTekst(c, al) {
  const w = shuffle(WORDS.filter(x => x.length <= 9 && okChars(x, al) && x.includes(c)));
  return w.length >= 3 ? w.slice(0, 6).join(' ') : makeDrill([c]);
}
function extrasVoor(L) {
  if (!L || !L.oefeningen || !L.oefeningen.length) return [];
  const uit = [], al = allowedFor(L.id), lv = lesVanLetter(), tc = S.typcheck;
  if (tc && (tc.kijkt === 'handen' || tc.kijkt === 'allebei') && (L.id === 2 || L.id === 3))
    uit.push({ spec: { label: 'Extra blind-rondje', extra: genWords(L, al, 6), blind: true }, fase: 'tunnel' });
  zoekLettersCheck().filter(c => lv[c] === L.id).forEach(c =>
    uit.push({ spec: { label: 'Extra blind-rondje: de ' + c.toUpperCase(), extra: letterTekst(c, al), blind: true }, fase: 'tunnel' }));
  wisselParen().forEach(([a, b]) => {
    const vanaf = Math.max(lv[a] || 99, lv[b] || 99);
    if (L.id >= vanaf && L.id <= vanaf + 2 && al.set.has(a) && al.set.has(b))
      uit.push({ spec: { label: 'Extra: de ' + a.toUpperCase() + ' en de ' + b.toUpperCase() + ' uit elkaar', extra: paarTekst(a, b, al) }, fase: 'training' });
  });
  return uit.slice(0, 2);
}
/* het raceweekend van deze les, met de extra's van dit kind erin: training-extra's na de training, blind-extra's na de tunnel */
function lesPlan(L) {
  const plan = weekendPlan(L);
  extrasVoor(L).forEach(x => {
    const na = x.fase === 'training' ? ['garage', 'training'] : ['garage', 'training', 'tunnel'];
    let i = 0; plan.forEach((p, j) => { if (na.includes(p.fase)) i = j + 1; });
    plan.splice(i, 0, x);
  });
  return plan;
}
/* zwakste letters uit de meting van alle lessen: foutkans plus aarzelen (boven 0,45 s) */
function zwaksteLetters(al, nieuw) {
  const m = S.meting || {};
  return Object.entries(m).filter(([c, x]) => /[a-z]/.test(c) && al.set.has(c) && !nieuw.includes(c) && x[0] >= 8)
    .map(([c, x]) => [c, x[1] / x[0] + Math.max(0, (x[3] ? x[2] / x[3] : 0) - 450) / 1500])
    .filter(([, s]) => s >= 0.12).sort((a, b) => b[1] - a[1]).map(([c]) => c);
}
/* tip van Flits na de les (vaste regels): eerst een letter die het kind door een andere vervangt, anders een letter die het zoekt */
function tipVanFlits() {
  const fn = c => FNAME[FMAP[c]] || 'vinger', U = c => c.toUpperCase();
  const w = Object.entries(R.lesWissel || {}).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1])[0];
  if (w) {
    const [a, b] = w[0];
    return 'Je drukte ' + w[1] + ' keer de ' + U(b) + ' als je de ' + U(a) + ' bedoelde. ' +
      (fn(a) === fn(b) ? 'Ze horen allebei bij je ' + fn(a) + ': let goed op welke kant je vinger op gaat.' : 'De ' + U(a) + ' is voor je ' + fn(a) + ', de ' + U(b) + ' voor je ' + fn(b) + '.');
  }
  const z = Object.entries(R.lesZoek || {}).filter(([c, x]) => /[a-z]/.test(c) && x[1] >= 3).map(([c, x]) => [c, x[0] / x[1]]).sort((a, b) => b[1] - a[1])[0];
  if (z && z[1] > 1000) return 'De ' + U(z[0]) + ' zoek je nog even. Die hoort bij je ' + fn(z[0]) + '. Laat je vingers op de thuisrij liggen en voel de weg naar de ' + U(z[0]) + '.';
  return '';
}
/* nieuwe meting na les 3 (de laatste gratis les): per letter uit de lessen, en de score in de tunnel */
function naMeting(id) {
  const al = allowedFor(id), m = S.meting || {}, l = {};
  al.set.forEach(c => { const x = m[c]; if (/[a-z]/.test(c) && x && x[0] >= 5) l[c] = { n: x[0], fout: Math.round(x[1] / x[0] * 1000) / 10, ms: x[3] ? Math.round(x[2] / x[3]) : 0 }; });
  let g = 0, f = 0; Object.values(S.blind || {}).forEach(b => { g += b.g; f += b.f; });
  return { d: today(), les: id, l, blind: g + f >= 20 ? Math.floor(g / (g + f) * 100) : null };
}

/* ================= typ-check (sinds 1-11-2026) =================
   Vóór les 1: twee minuten typen op de eigen manier, zonder toetsenbord op het scherm. Daarna een rapport voor de ouder
   (assets/js/typrapport.js). De eerste vier zinnen bevatten samen alle 26 letters. */
const TYPCHECK = ['de zebra en de yak eten pizza', 'wij gaan met de taxi naar de quiz', 'de clown in het circus valt', 'mijn opa heeft een gele fiets',
  'max de boxer doet elke dag yoga', 'de vis in het aquarium is blij', 'de hond van de buren blaft heel hard', 'wij kijken een film over een walvis'];   // in de eerste zes zinnen staat elke letter minstens twee keer
const CHECK_LES = { id: 0, titel: 'Typ-check', soort: 'check', nieuw: [], oefeningen: [] };
function openTypcheck() {
  tel('typcheck-uitleg', 'Typ-check uitleg');
  openModal('<img class="welcomeimg" src="' + IMG('wijs') + '" alt="">' +
    '<h2 style="text-align:center">Eerst de typ-check</h2>' +
    '<p style="margin:8px 0 6px">Ik wil zien hoe jij nu typt. Typ twee minuten de zinnen die je ziet, <b>op jouw eigen manier</b>. Het toetsenbord op het scherm is even weg.</p>' +
    '<p style="margin:0 0 6px">Fouten maken mag: druk dan gewoon de goede toets. Na twee minuten stopt het vanzelf.</p>' +
    '<p style="margin:0 0 16px;font-size:14px">Daarna is er een rapport voor je ouder: zo weet die waar ik met je aan ga werken.</p>' +
    '<button class="btn" id="tc-go" style="width:100%">Start de typ-check</button>' +
    '<p style="text-align:center;margin-top:12px;font-size:14px"><a href="#" id="tc-skip">Overslaan, meteen naar les 1</a></p>');
  $('#tc-go').onclick = () => { closeModal(); startTypcheck(); };
  $('#tc-skip').onclick = e => { e.preventDefault(); closeModal(); openLesson(1); };
}
function startTypcheck() {
  stopAudio(); ac(); stopTimers();
  tel('typcheck-gestart', 'Typ-check gestart');
  curLesson = CHECK_LES;
  R = { lesson: CHECK_LES, idx: 0, results: [], lessonErrs: {}, shortenNext: false, examLike: true, check: true, dipName: '', dys: !!S.settings.dys,
        plan: [], words: [], trainApm: [], delen: 0, combo: 0, timers: [], munten: 0, woordNr: 0, woordFout: false,
        chk: { zoek: [], fout: [], w: {} } };
  renderKeyboard($('#kbd-ex')); renderHands($('#hands-ex'));
  show('ex');
  startExercise();
}
function finishTypcheck(apm, fout) {
  const text = R.text, n = R.pos, l = {}, z = R.chk.zoek, f = R.chk.fout;
  let ws = 0, wsn = 0, iw = 0, iwn = 0;
  const begin = i => i === 0 || text[i - 1] === ' ';
  for (let i = 0; i < n; i++) {
    if (!/[a-z]/.test(text[i]) || z[i] == null) continue;
    if (begin(i)) { ws += z[i]; wsn++; } else { iw += z[i]; iwn++; }
  }
  /* per letter: de vaste pauze aan het begin van een woord gaat er eerst af, anders lijkt elke beginletter (de d van "de") een zoekletter */
  const extra = wsn && iwn ? Math.max(0, ws / wsn - iw / iwn) : 0, tijden = {};
  for (let i = 0; i < n; i++) {
    const c = text[i]; if (!/[a-z]/.test(c)) continue;
    const x = l[c] || (l[c] = { n: 0, f: 0, ms: 0, mn: 0 }); x.n++; if (f[i]) x.f++;
    if (z[i] != null) (tijden[c] = tijden[c] || []).push(begin(i) ? Math.max(0, z[i] - extra) : z[i]);
  }
  Object.keys(l).forEach(c => { const s = tijden[c] || []; l[c].mn = s.length; l[c].ms = s.length ? Math.round(s.reduce((a, b) => a + b, 0) / s.length) : 0; });
  /* zin voor het ritme: liefst "mijn opa heeft een gele fiets", anders de laatste zin die helemaal af is */
  let start = 0, gekozen = null;
  TYPCHECK.forEach((t, k) => { const eind = start + t.length; if (eind <= n && (k === 3 || !gekozen || gekozen.k !== 3)) gekozen = { k, start, t }; start = eind + 1; });
  const zin = gekozen ? { t: gekozen.t, ms: [...gekozen.t].map((_, j) => Math.round(z[gekozen.start + j] || 0)) } : null;
  S.typcheck = { v: 1, d: today(), sec: Math.round(elapsedMin() * 60), apm, fout, n, l, w: R.chk.w,
    ws: wsn ? Math.round(ws / wsn) : 0, wsn, iw: iwn ? Math.round(iw / iwn) : 0, iwn, zin, kijkt: (S.typcheck || {}).kijkt || null };
  save();
  tel('typcheck-klaar', 'Typ-check klaar');
  R.waiting = true;
  $('#result').className = 'rv';
  $('#result').innerHTML =
    '<img class="rv-flits" src="' + IMG('juich') + '" alt="Flits juicht">' +
    '<div class="rv-tekst"><h1>Typ-check klaar!</h1>' +
    '<p class="rv-groot">Dank je, ' + H(S.nick) + '! Nu weet ik hoe jij typt. Je haalde <b>' + apm + ' aanslagen per minuut</b>. ' +
    'Nu ga je leren typen zonder te kijken.</p>' +
    '<p>Laat het rapport aan je ouder zien. Daar staat precies in waar we mee aan de slag gaan.</p>' +
    '<div class="rv-knop"><button class="btn" id="tc-rapport">Rapport voor je ouder</button></div>' +
    '<p class="rv-links"><button class="rv-link" id="tc-les1">Begin met les 1</button></p></div>';
  show('result');
  $('#tc-rapport').onclick = () => openRapport();
  $('#tc-les1').onclick = () => { R = null; openLesson(1); };
  sfx('win');
}
/* ================= spiek-check (sinds 20-12-2026, voorloper: de proefles "kijkles" van 1-11-2026) =================
   Flits ziet via de camera (assets/js/kijkcheck.js, gezichtsherkenningspunten van Google MediaPipe, draait in deze browser) of het
   kind naar het scherm kijkt of naar de toetsen. Staat standaard UIT; een ouder zet hem aan bij Instellingen of op het lesscherm
   (settings.spiek) en kan hem altijd weer uitzetten. Met de check aan: voor de les camera aan en ijken (scherm, dan toetsen),
   daarna de gewone les. Telt niet in de garage (nieuwe letters leren: kijken mag), in het herhaal-rondje, bij de typ-check en
   bij examens, en ook niet in de eerste seconde van een oefening (vingers klaarleggen).
   Lukt de camera of het ijken niet, dan gaat de les gewoon door zonder. Er wordt nooit beeld bewaard of verstuurd; alleen per les
   hoe vaak en hoe lang Flits het kind zag kijken (S.spiek, hooguit 60 lessen). */
let KC = null, spiekBeurt = 0, spiekNaWelkom = false, kijkHerinner = 0, kijkT = 0, kijkTraag = 0;
/* kart remt af (Tim, 2-11-2026, "Kart remt af" i.p.v. typen blokkeren): in de tunnel en de race telt elke milliseconde kijken als
   straftijd. De kart rijdt dan op de plek waar je typen was, zoveel tijd geleden (hij remt dus zolang je kijkt en blijft daarna
   zoveel achter). In de race telt de straftijd ook mee voor wie er wint. In de training blijft het bij de waarschuwing. */
const kijkRemt = () => !!(R && R.kijk && R.kijk.nu && R.ex && (R.ex.blind || R.ex.kind === 'race'));
const kijkTelt = () => !!(KC && R && R.kijk && R.kijk.nu && R.t0 && !R.waiting && screen === 'ex' && performance.now() - R.t0 > 1000);
function kijkPos(t) { const h = R.kijk.hist; for (let i = h.length - 1; i >= 0; i--) if (h[i][0] <= t) return h[i][1]; return 0; }
const kijkKidF = () => kijkRemt() && R.t0 && R.kijk.straf > 0 ? kijkPos(performance.now() - R.kijk.straf) / R.text.length : R.pos / R.text.length;
function kijkPreview() {
  let w = $('#kijk-cam'); if (w) return w.querySelector('video');
  w = mk('div'); w.id = 'kijk-cam';
  // rechtsboven, onder de munten en de combo: linksonder zit in 3D de tekstballon van Flits
  w.style.cssText = 'position:fixed;right:26px;top:118px;z-index:9999;width:124px;text-align:center;font:600 12px Fredoka,sans-serif;color:#17245a;pointer-events:none';
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.setAttribute('playsinline', '');
  v.style.cssText = 'width:124px;aspect-ratio:4/3;object-fit:cover;transform:scaleX(-1);border-radius:10px;border:2px solid #17245a;background:#2a2f45;display:block';
  const t = mk('div'); t.style.cssText = 'margin-top:4px;background:#fff7ec;border-radius:6px;padding:2px 4px';
  const b = mk('button', '', 'zet uit'); b.type = 'button'; b.id = 'kijk-uit'; b.tabIndex = -1;
  b.style.cssText = 'pointer-events:auto;background:none;border:0;padding:0 2px;font:inherit;color:inherit;text-decoration:underline;cursor:pointer';
  b.onmousedown = e => e.preventDefault();   // de typ-focus blijft waar hij is
  b.onclick = () => spiekLesUit('knop');
  t.append('Flits let op · ', b);
  w.append(v, t); document.body.append(w); return v;
}
/* in de gewone weergave (zonder 3D) staat het camerabeeld rechtsonder in het typvak; in 3D blijft het rechtsboven zweven */
function kijkPlek() {
  const w = $('#kijk-cam'), vak = $('#typebox'); vak.classList.toggle('metcam', !!w && !R.w3); if (!w) return;
  Object.assign(w.style, R.w3 ? { position: 'fixed', right: '26px', top: '118px', bottom: 'auto', zIndex: 9999 } : { position: 'absolute', right: '16px', top: 'auto', bottom: '14px', zIndex: 1 });
  const thuis = R.w3 ? document.body : vak; if (w.parentNode !== thuis) { thuis.append(w); const v = w.querySelector('video'); if (v && v.paused) v.play().catch(() => {}); }
}
/* camera uit en alles wat nog aan het laden is afbreken */
function kijkUit() { spiekBeurt++; if (KC) { try { KC.stop(); } catch (e) {} KC = null; } const w = $('#kijk-cam'); if (w) w.remove(); $('#typebox').classList.remove('metcam'); }
addEventListener('pagehide', kijkUit);
function kijkModal(pose, kop, tekst, extra = '') {
  openModal('<img class="welcomeimg" src="' + IMG(pose) + '" alt="">' + '<h2 style="text-align:center">' + H(kop) + '</h2>' +
    '<p style="margin:8px 0 14px;text-align:center">' + tekst + '</p>' + extra, { noClose: true });
}
const kijkBalk = ms => '<div style="height:4px;background:rgba(23,36,90,.15);border-radius:2px;overflow:hidden"><span style="display:block;height:100%;width:0;background:#17245a;animation:kijkbalk ' + ms + 'ms linear forwards"></span></div>' +
  '<style>@keyframes kijkbalk{to{width:100%}}</style>';

/* per camerabeeldje: kijkmoment tellen, Flits laten waarschuwen en in de tunnel en de race de kart laten remmen */
function spiekBeeld(b) {
  const nu = performance.now(), ruw = kijkT ? Math.min(1000, nu - kijkT) : 0, dt = Math.min(400, ruw); kijkT = nu;
  if (!kijkTelt()) { if (R && R.kijk) R.kijk.bezig = false; kijkTraag = 0; return; }
  kijkTraag = KC.fps && KC.fps < (KC.model && KC.model.werker ? 3 : 5) ? kijkTraag + ruw : 0;   // te trage computer: check uit (naast het spel mag hij rustiger lopen)
  if (kijkTraag > 8000) return spiekLesUit('traag');
  const k = R.kijk.nu, remt = kijkRemt();
  k.tot += dt; if (b.gezicht) k.zien += dt;
  if (KC.kijkt && !KC.weg) {
    const nieuw = !R.kijk.bezig;
    k.ms += dt;
    if (remt) { R.kijk.straf += dt; k.straf += dt; }
    if (nieuw) { R.kijk.bezig = true; k.kijk++; if (remt && R.w3) W.fout(); }
    if (nieuw || nu - kijkHerinner > 4000) {   // blijft het kind kijken, dan om de 4 seconden nog een keer
      kijkHerinner = nu;
      setFlits('wijs', nieuw ? (remt ? 'Oei, ik zag je kijken! Je kart remt af.' : 'Oei, ik zag je kijken! Ogen op het scherm.')
        : remt ? 'Ogen op het scherm, dan rijdt je kart weer!' : 'Ogen op het scherm! Voel de bobbeltjes op de F en de J.', 2200);
    }
  } else if (!KC.kijkt) R.kijk.bezig = false;
  if (R.w3 && remt && R.kijk.straf > 0) W.kid(kijkKidF());
}
/* camera en model starten; geeft {ok}, {fout: uitleg} of {weg} (intussen afgebroken) terug */
async function spiekCamera() {
  kijkUit();
  const beurt = spiekBeurt, weg = () => beurt !== spiekBeurt;
  let kc = null;
  try {
    const { KijkCheck } = await import(new URL('assets/js/kijkcheck.js?v=5', location.href).href);
    if (weg()) return { weg: true };
    kc = KC = new KijkCheck(kijkPreview(), {
      opBeeld: spiekBeeld,
      opWeg: () => { if (kijkTelt()) setFlits('rustig', 'Ik zie je niet goed. Ga recht voor de laptop zitten.', 2500); }
    });
    await kc.start();
    let licht = 0;
    for (let i = 0; i < 10 && licht < 12 && !weg(); i++) { await new Promise(r => setTimeout(r, 250)); if (!weg()) licht = kc.helderheid(); }
    if (weg()) { kc.stop(); return { weg: true }; }
    if (licht < 12) { kijkUit(); tel('spiekcheck-mislukt-zwart', 'Spiek-check: zwart beeld'); return { fout: 'Ik krijg alleen een zwart beeld van de camera. Zit er een schuifje voor de camera, of gebruikt een ander programma (Teams, Zoom) hem?' }; }
    return { ok: true };
  } catch (e) {
    if (kc) kc.stop();
    if (weg()) return { weg: true };
    kijkUit();
    tel('spiekcheck-mislukt-' + (e && e.nl ? 'camera' : 'laden'), 'Spiek-check start niet');
    return { fout: e && e.nl ? e.message : 'De spiek-check laadt niet. Controleer je internetverbinding en probeer het opnieuw.' };
  }
}

/* ---- aanzetten door de ouder (Instellingen, het lesscherm of cursus.html?spiekcheck) ---- */
function openSpiek() {
  if (!S) { spiekNaWelkom = true; return; }
  if (S.settings.spiek) return spiekKlaar();
  tel('spiekcheck-uitleg', 'Spiek-check uitleg');
  openModal('<img class="welcomeimg" src="' + IMG('wijs') + '" alt="">' +
    '<h2 style="text-align:center">Spiek-check aanzetten</h2>' +
    '<p style="margin:8px 0 10px">Flits ziet met de camera van de laptop of je kind naar het scherm kijkt of naar de toetsen. Spiekt je kind, dan zegt Flits dat meteen. In de tunnel en de race remt de kart dan ook af.</p>' +
    '<p style="margin:0 0 12px;font-size:14px"><b>Voor de ouder:</b> het camerabeeld blijft op deze computer. Er gaat geen beeld naar ons of naar anderen, en we bewaren geen foto of video. We bewaren alleen hoe vaak en hoe lang Flits je kind zag kijken. Flits kan zich vergissen, vooral bij weinig licht. <a href="privacy.html#spiek-check" target="_blank" rel="noopener">Meer over privacy</a></p>' +
    '<label class="check"><input type="checkbox" id="sp-ok"><span>Ik ben de ouder of verzorger en vind het goed dat de camera aangaat tijdens de lessen.</span></label>' +
    '<button class="btn" id="sp-aan" style="width:100%;margin-top:14px" disabled>Zet de spiek-check aan</button>' +
    '<p id="sp-fout" style="margin-top:12px;font-weight:700;color:#c62f34" role="alert" hidden></p>' +
    '<p style="text-align:center;margin-top:12px;font-size:14px"><a href="#" id="sp-niet">Liever niet</a></p>');
  const knop = $('#sp-aan'), fout = $('#sp-fout');
  $('#sp-ok').onchange = e => { knop.disabled = !e.target.checked; };
  $('#sp-niet').onclick = e => { e.preventDefault(); kijkUit(); closeModal(); };
  knop.onclick = async () => {
    knop.disabled = true; knop.textContent = 'De camera gaat aan...'; fout.hidden = true;
    const u = await spiekCamera();
    if (u.weg || !knop.isConnected || $('#modal').hidden) return kijkUit();
    if (u.fout) { knop.disabled = false; knop.textContent = 'Probeer het opnieuw'; fout.textContent = u.fout; fout.hidden = false; return; }
    kijkUit(); S.settings.spiek = true; save(); spiekLijn();
    tel('spiekcheck-aan', 'Spiek-check aangezet');
    spiekKlaar();
  };
}
function spiekKlaar() {
  openModal('<img class="welcomeimg" src="' + IMG('duim') + '" alt="">' +
    '<h2 style="text-align:center">De spiek-check staat aan</h2>' +
    '<p style="margin:8px 0 16px">Voor elke les kijk je eerst een paar tellen naar Flits en dan naar je handen. Zo leert hij hoe jij kijkt. In de garage mag je nog spieken, op de baan niet meer.</p>' +
    '<button class="btn" id="sp-verder" style="width:100%">' + (screen === 'intro' ? 'Begin met de les' : 'Naar de route') + '</button>' +
    '<p style="text-align:center;margin-top:12px;font-size:14px">Uitzetten kan altijd bij Instellingen, of tijdens de les onder het camerabeeld.</p>');
  $('#sp-verder').onclick = () => { closeModal(); if (screen === 'intro') startLesson(); };
}
function spiekZetUit() { S.settings.spiek = false; save(); kijkUit(); spiekLijn(); tel('spiekcheck-uit', 'Spiek-check uitgezet'); toast('De spiek-check staat uit.'); }
/* regel onder de startknop van elke les: aan of uit, met één klik te wisselen */
function spiekLijn() {
  const p = $('#intro-spiek'); if (!p || !S) return;
  const aan = !!S.settings.spiek;
  p.hidden = !curLesson || curLesson.soort === 'proef' || curLesson.soort === 'examen';
  p.innerHTML = aan ? 'De spiek-check staat aan: Flits let op je ogen. <button type="button" class="tekstknop">Zet uit</button>'
    : 'Echt blind leren typen? Met de spiek-check ziet Flits of je naar de toetsen kijkt. <button type="button" class="tekstknop">Zet aan</button>';
  p.querySelector('button').onclick = () => { if (S.settings.spiek) spiekZetUit(); else openSpiek(); };
}

/* ---- voor de les: camera aan en ijken ---- */
const spiekZonderLink = '<p style="text-align:center;margin-top:12px;font-size:14px"><a href="#" id="sp-zonder">Deze les zonder spiek-check</a></p>';
function bindZonder() { $('#sp-zonder').onclick = e => { e.preventDefault(); kijkUit(); tel('spiekcheck-les-overgeslagen', 'Les zonder spiek-check'); closeModal(); startLesson(true); }; }
async function spiekVoorLes() {
  kijkModal('zwaai', 'Flits zet de camera aan', 'De eerste keer duurt dat iets langer. Vraagt de browser of de camera aan mag? Kies dan Toestaan.', spiekZonderLink);
  bindZonder();
  const u = await spiekCamera();
  if (u.weg) return;
  if (u.fout) return spiekOpnieuw(u.fout, spiekVoorLes);
  spiekIjk();
}
async function spiekIjk() {
  const beurt = spiekBeurt, kc = KC;
  kijkModal('zwaai', 'Kijk naar mij', 'Kijk hier naar het scherm, naar mij. Niet bewegen!', kijkBalk(3500));
  await kc.ijk('scherm', 3500);
  if (beurt !== spiekBeurt) return;
  kijkModal('blind', 'Kijk nu naar je handen', 'Kijk omlaag naar je toetsenbord, alsof je een letter zoekt.', kijkBalk(3500));
  await kc.ijk('toetsen', 3500);
  if (beurt !== spiekBeurt) return;
  const u = kc.maakScore();
  if (!u.goed) {
    const donker = kc.helderheid() < 45 ? ' Het beeld is erg donker: zet een lamp aan, voor je en niet achter je.' : '';
    return spiekOpnieuw((u.reden === 'gezicht' ? 'Ik zag je gezicht niet goed. Ga recht voor de laptop zitten.' : u.reden === 'verschil' ? 'Ik zag bijna geen verschil. Kijk de tweede keer echt omlaag naar je handen.'
      : 'Ik zag het verschil maar half. Kijk eerst echt naar mij en daarna echt naar je handen.') + donker, spiekIjk);
  }
  tel('spiekcheck-les', 'Les met spiek-check');
  closeModal(); startLesson(true);
}
function spiekOpnieuw(tekst, actie) {
  if (actie === spiekIjk && KC) KC.ijking = null;   // een half gelukte ijking telt niet
  kijkModal('rustig', 'Nog niet helemaal', H(tekst), '<button class="btn" id="sp-nog" style="width:100%">Nog een keer</button>' + spiekZonderLink);
  $('#sp-nog').onclick = () => actie();
  $('#sp-nog').focus();
  bindZonder();
}
/* tijdens de les uit: met de knop onder het camerabeeld, of vanzelf op een te trage computer. De les loopt gewoon door. */
function spiekLesUit(reden) {
  if (R && R.kijk) { if (R.kijk.nu) kijkAf(); R.kijkPer = R.kijk.per; R.kijk = null; }
  kijkUit();
  tel('spiekcheck-les-uit-' + reden, 'Spiek-check tijdens de les uit');
  toast(reden === 'traag' ? 'Deze computer is te traag voor de spiek-check. Je les gaat gewoon door.' : 'De spiek-check is uit voor deze les.');
  if (screen === 'ex') setTimeout(focusSink, 0);
}

/* ---- na een oefening en na de les ---- */
function kijkAf() { const nu = R.kijk.nu; R.kijk.nu = null; R.kijk.bezig = false; R.kijk.per.push(nu); return nu; }
const kijkGezien = k => k.tot > 0 && k.zien >= .6 * k.tot;   // alleen iets zeggen als Flits het gezicht ook echt zag
const sec = n => n + (n === 1 ? ' seconde' : ' seconden');
const kijkZin = k => !kijkGezien(k) ? 'Flits kon je gezicht niet goed zien, dus deze oefening telt niet mee voor de spiek-check.'
  : (k.kijk ? 'Flits zag je ' + k.kijk + ' keer naar je toetsen kijken.' : 'Flits zag je geen enkele keer spieken. Knap!') +
    (k.straf >= 500 ? ' Je kart remde daardoor ' + sec(Math.round(k.straf / 1000)) + ' af.' : '');
/* telling van de hele les: in het profiel (voor het kind en het ouderoverzicht) en voor het resultaatscherm */
function spiekUitslag() {
  const per = ((R.kijk && R.kijk.per) || R.kijkPer || []).filter(kijkGezien), som = f => per.reduce((a, k) => a + f(k), 0);
  const t = Math.round(som(k => k.tot) / 1000);
  if (t < 20) return null;
  S.spiek = Array.isArray(S.spiek) ? S.spiek : [];
  const vorige = S.spiek[S.spiek.length - 1] || null, u = { d: today(), l: R.lesson.id, n: som(k => k.kijk), s: Math.round(som(k => k.ms) / 1000), t };
  S.spiek = S.spiek.concat(u).slice(-60);
  return { n: u.n, rem: Math.round(som(k => k.straf) / 1000), vorige: vorige && vorige.n };
}
const spiekTekst = u => !u ? '' : '<p>' + (u.n ? 'Flits zag je <b>' + u.n + ' keer</b> naar je toetsen kijken' + (u.rem >= 1 ? ', daardoor remde je kart ' + sec(u.rem) + ' af.' : '.')
  : 'Flits zag je <b>geen enkele keer</b> naar je toetsen kijken. Echt blind getypt!') + (u.vorige != null && u.n < u.vorige ? ' De vorige keer was het nog ' + u.vorige + ' keer.' : '') + '</p>';
/* regel voor de ouder, bij Voor ouders (staat niet in de weekmail) */
function spiekOuders(p) {
  const alle = Array.isArray(p.spiek) ? p.spiek : [], dagen = new Set(), d = new Date();
  for (let i = 0; i < 7; i++) { dagen.add(dayKey(d)); d.setDate(d.getDate() - 1); }
  const w = alle.filter(x => dagen.has(x.d)), n = w.reduce((a, x) => a + x.n, 0), naam = H(p.nick);
  const en = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' en ' + a[a.length - 1];
  return '<p style="margin:10px 0 14px"><b>Spiek-check van ' + naam + ':</b> staat ' + (p.settings && p.settings.spiek ? 'aan' : 'uit') + '. ' +
    (w.length ? 'In de afgelopen 7 dagen keek Flits in ' + w.length + (w.length === 1 ? ' les' : ' lessen') + ' mee. Hij zag ' + naam + (n ? ' ' + n + ' keer' : ' geen enkele keer') + ' naar de toetsen kijken' +
      (w.length > 1 && n ? ', per les ' + en(w.slice(-8).map(x => String(x.n))) + ' keer' : '') + '.'
      : p.settings && p.settings.spiek ? 'Na de eerste les zie je hier hoe vaak ' + naam + ' naar de toetsen keek.' : 'Je zet hem aan bij Instellingen. Dan zie je hier hoe vaak ' + naam + ' naar de toetsen kijkt.') + '</p>';
}
/* letter -> les waarin hij erbij komt, en letter -> vinger (voor het rapport) */
function lesVanLetter() { const m = {}; LES.forEach(L => L.nieuw.forEach(k => { if (/^[a-z]$/.test(k) && !m[k]) m[k] = L.id; })); return m; }
function openRapport() {
  if (!S.typcheck) return openTypcheck();
  tel('typrapport-bekeken', 'Typrapport bekeken');
  R = null;
  const d = new Date(S.typcheck.d + 'T12:00:00');
  window.FVRapport.toon($('#rapport'), S.typcheck, {
    naam: S.nick, datum: d.getDate() + ' ' + ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'][d.getMonth()],
    les: lesVanLetter(), vinger: c => FNAME[FMAP[c]] || 'vinger', norm: S.settings.dys ? CFG.NORM_DYS : CFG.NORM, volgende: firstOpen() || 30,
    opKijk: v => { S.typcheck.kijkt = v; save(); tel('typrapport-meegekeken-' + v, 'Ouder keek mee: ' + v); },
    mail: rapportMailen
  });
  show('rapport');
}
$('#rapport-print').onclick = () => window.print();
/* rapport mailen (sinds 1-11-2026): de server krijgt alleen de bijnaam, cijfers en letters en maakt zelf de tekst. Het adres
   bewaren we alleen met vinkje, alleen op dit apparaat en los van het profiel (dat gaat met een ouderaccount naar de server),
   tot de ene mail na les 3; daarna wissen we het */
const RM = 'flitsvingers_rapportmail';
function rmLees() { try { return JSON.parse(localStorage.getItem(RM)) || {}; } catch (e) { return {}; } }
function rmZet(o) { try { localStorage.setItem(RM, JSON.stringify(o)); } catch (e) {} }
async function rapportMailen(email, vervolg, hp) {
  const sv = window.FVRapport.samenvatting(S.typcheck);
  await api('rapportMail', { email, hp, nick: S.nick, apm: S.typcheck.apm, fout: S.typcheck.fout, zoek: sv.zoek, paren: sv.paren, stotter: sv.stotter, vervolg: !!vervolg });
  tel('typrapport-gemaild', 'Typrapport gemaild');
  if (vervolg) { const m = rmLees(); m[S.id] = { email }; rmZet(m); tel('typrapport-vervolg-aan', 'Mail na les 3 aangezet'); }
}
function vervolgMailen() {
  const m = rmLees(), x = m[S.id], tc = S.typcheck;
  if (!x || !x.email || !tc || !tc.na3) return;
  const letters = Object.keys(tc.na3.l).filter(c => tc.l && tc.l[c] && tc.l[c].mn).map(c => ({ c, voor: tc.l[c].ms, nu: tc.na3.l[c].ms }));
  api('vervolgMail', { email: x.email, nick: S.nick, letters, blind: tc.na3.blind })
    .then(() => { delete m[S.id]; rmZet(m); tel('typrapport-vervolgmail', 'Mail na les 3 verstuurd'); })
    .catch(() => {});   // lukt het niet, dan probeert de volgende les het opnieuw
}

function startLesson(gecheckt) {
  if (!curLesson) return;
  stopAudio(); ac();
  const L = curLesson;
  const examLike = L.soort === 'proef' || L.soort === 'examen';
  if (examLike && L.soort === 'examen' && !$('#parentok').checked) return;
  if (!examLike && S.settings.spiek && gecheckt !== true) return spiekVoorLes();   // eerst camera en ijken, daarna startLesson(true)
  const dipName = examLike && $('#dipname') ? $('#dipname').value.trim().slice(0, 30) : '';
  const plan = examLike ? [] : lesPlan(L);
  /* opwarmen: elke les begint (na de garage) met de lastige letters van de vorige les en de zwakste letters uit de meting, als het kind die al kent */
  const al = allowedFor(L.id);
  const warm = examLike ? [] : [...new Set([...(S.lastTricky || []), ...zwaksteLetters(al, L.nieuw)])].filter(c => okChars(makeDrill([c]), al)).slice(0, 2);
  if (warm.length && plan.length) plan.splice(plan.filter(q => q.fase === 'garage').length, 0, { spec: { label: 'Opwarmen: je lastige letters', warm }, fase: 'training' });
  R = { lesson: L, idx: 0, results: [], lessonErrs: {}, shortenNext: false, examLike, dipName, dys: !!S.settings.dys,
        plan, words: [], trainApm: [], delen: 0, combo: 0, timers: [], munten: 0, woordNr: 0, woordFout: false, lesZoek: {}, lesWissel: {},
        kijk: KC && KC.ijking ? { per: [], nu: null, straf: 0, hist: [], bezig: false, gemeld: false } : null };
  if (!examLike && world()) { W.naam(S.nick); W.uiterlijk(kartLook()); W.gebied((zoneVan(L.id) || {}).id || 'dorp'); R.delen = plan.length && plan[0].fase === 'garage' ? 0 : 4; W.delen(R.delen); }
  renderKeyboard($('#kbd-ex')); renderHands($('#hands-ex'));
  const touch = (navigator.maxTouchPoints || 0) > 0 && !matchMedia('(pointer: fine)').matches;
  $('#tablet-notice').classList.toggle('on', touch);
  show('ex');
  startExercise();
  if (examLike) play(L.soort === 'examen' ? 'examen_start' : 'proef_start');
}
function shorten(t) { const w = t.split(' '); return w.slice(0, Math.max(2, Math.ceil(w.length / 2))).join(' '); }
function startExercise(drillText) {
  const L = R.lesson;
  let ex;
  R.item = drillText || R.examLike ? null : R.plan[R.idx];
  if (drillText) ex = { label: 'Herhaal-rondje', text: drillText, kind: 'normal' };
  else if (R.check) ex = { label: 'Typ-check: typ zoals jij nu typt', kind: 'exam', seconds: CFG.CHECK_SEC, text: TYPCHECK.join(' '), long: true };
  else if (R.examLike) ex = buildExam(L.soort);
  else if (R.item.spec.warm) ex = { label: R.item.spec.label, kind: 'normal', text: makeDrill(R.item.spec.warm) };
  else if (R.item.spec.extra) ex = { label: R.item.spec.label, kind: 'normal', blind: !!R.item.spec.blind, text: R.item.spec.extra };   // extra's van dit kind (lesPlan)
  else if (R.item.spec.eigen) ex = { label: R.item.spec.label, blind: false, kind: 'race', tempo: 40, text: eigenRaceTekst(L) };
  else ex = buildExercise(L, R.item.spec);
  if (ex.kind === 'race' && !drillText) ex.tempo = raceTempo(ex.tempo);
  R.tempi = ex.kind === 'race' ? { flits: ex.tempo, vlam: Math.max(10, Math.round(ex.tempo * .93)), hop: Math.max(9, Math.round(ex.tempo * .85)) } : null;
  R.drill = !!drillText;
  let text = ex.text.replace(/\s+/g, ' ').trim();
  if (!drillText && R.shortenNext && ex.kind === 'normal' && !ex.long) text = shorten(text);
  if (!drillText && !R.examLike && ex.kind !== 'race') R.words.push(...text.split(' '));
  Object.assign(R, { ex, text, pos: 0, errors: 0, errAt: new Set(), consec: 0, active: 0, lastT: 0, waiting: false, spans: [], t0: 0, flitsDone: false, flitsVoor: undefined, roepT: 0, laatsteStuk: false, spook: 0, combo: 0, woordNr: 0, woordFout: false, muntOpBaan: false,
    prevOk: 0, posEerst: null, posFout: 0, posMis: [] });
  if (R.kijk) {   // spiek-check: telling per oefening; niet in de garage en niet in het herhaal-rondje
    R.kijk.nu = drillText || !R.item || R.item.fase === 'garage' ? null : { kijk: 0, ms: 0, straf: 0, tot: 0, zien: 0 };
    R.kijk.straf = 0; R.kijk.hist = []; R.kijk.bezig = false;
  }
  stopTimers();
  $('#ex-title').textContent = R.examLike ? L.titel : 'Les ' + L.id + ': ' + L.titel;
  $('#ex-sub').textContent = drillText ? 'Extra: alleen de lastige letters' : R.check ? 'Typ op jouw eigen manier. Fouten maken mag. De tijd start bij je eerste toets.' : R.examLike ? 'Typ zo netjes mogelijk. De tijd start bij je eerste toets.' : 'Oefening ' + (R.idx + 1) + ' van ' + R.plan.length + ' · ' + FASENAAM[R.item.fase] + (R.shortenNext ? ' · iets korter, rustig aan' : '');
  R.shortenNext = false;
  $('#ex-dots').innerHTML = '';
  renderFasen();
  const lab = $('#ex-label');
  lab.className = 'exlabel' + (ex.blind ? ' blind' : '');
  lab.innerHTML = (ex.blind ? ICON.eyeoff : ex.kind === 'race' ? ICON.flag : (ex.kind === 'speed' || ex.kind === 'exam') ? ICON.clock : ICON.target) + H(ex.label);
  $('#s-ex').classList.toggle('blindmode', !!ex.blind);
  $('#s-ex').classList.toggle('checkmode', !!R.check);   // typ-check: geen toetsenbord, handjes of hint op het scherm
  $('#ex-panel').classList.remove('on');
  $('#capswarn').classList.remove('on');
  const timed = ex.kind === 'speed' || ex.kind === 'exam';
  const tm = $('#timer'); tm.classList.toggle('on', timed); tm.classList.remove('low');
  if (timed) tm.textContent = fmtTime(ex.seconds);
  const race = $('#race'); race.classList.toggle('on', ex.kind === 'race');
  if (ex.kind === 'race') { const me = $('#run-me'); me.style.background = S.color; me.textContent = S.nick.charAt(0).toUpperCase(); me.style.left = '12%'; ['#run-fl', '#run-hop', '#run-vlam'].forEach(x => { $(x).style.left = '12%'; }); }
  $('#line').classList.toggle('long', !!ex.long);
  /* 3D-wereld (valt terug op de platte weergave als 3D niet kan of uit staat) */
  R.w3 = !R.examLike && !!world(); kijkPlek();
  if (!R.w3 && W) W.pauze(true);
  $('#s-ex').classList.toggle('rw3d', R.w3);
  document.body.classList.toggle('rw3d-on', R.w3 && screen === 'ex');
  /* in 3D ligt de letterbalk bovenin de schermvullende wereld en komen Flits en de blind-melding in het dashboard bij het toetsenbord; anders staat alles eronder */
  const tb = $('#typebox'), dash = $('#w-dash'), vis = $('#s-ex .visual'), fl = $('#s-ex .exflits'), bb = $('#s-ex .blindban');
  if (R.w3 && tb.parentNode !== dash) { dash.append(tb); vis.prepend(fl); vis.append(bb); }
  else if (!R.w3 && tb.parentNode === dash) { const g = $('#s-ex .exgrid'); g.prepend(tb); g.append(fl); vis.before(bb); }
  R.lang = !!ex.long || (R.w3 && text.length > 42);   // in 3D: langere tekst kleiner en meeschuivend, zodat alles in beeld blijft
  $('#line').classList.toggle('long', R.lang);
  const fase = R.item ? R.item.fase : 'training';
  const eersteVan = f => !!R.item && R.plan.findIndex(q => q.fase === f) === R.idx;
  if (R.w3) {
    W.modus(ex.kind === 'race' ? 'race' : fase); W.pauze(false);
    /* geen woordkratten meer op de baan (Tim 26-10-2026: dubbel nu de woorden als lopende band bovenin staan); de munt per woord springt boven de kart op */
    R.muntOpBaan = false; W.woorden([]);
    /* spook: in de training rijdt een doorzichtige kart mee in jouw tempo van de vorige keer */
    const vorigTempo = R.trainApm.length ? R.trainApm[R.trainApm.length - 1] : ((S.lessons[L.id - 1] || {}).apm || 0);
    R.spook = !drillText && fase === 'training' && ex.kind === 'normal' && !(R.item && R.item.spec.warm) && vorigTempo >= 8 ? vorigTempo : 0;
    W.spookAan(!!R.spook); if (R.spook) R.timers.push(setTimeout(() => wtoast('Je spook rijdt mee: jouw tempo van vorige keer'), 900));
    $('#w-combo-n').textContent = '0'; $('#w-combo').className = 'w-combo';
    hud();
  }
  buildLine(text);
  updateHint(); updateStats(); muntShow();
  if (ex.kind === 'race') {
    setFlits('juich', R.w3 ? 'Op je plaatsen... klaar...' : 'Klaar voor de race?'); play('race_start');
    if (R.w3) { W.start(); aftellen(); }
  }
  else if (ex.kind === 'speed') { setFlits('typen', 'Een minuut, zo netjes mogelijk!'); if (!R.examLike) play('snel_start'); if (R.w3) W.start(); }
  else if (ex.blind) { setFlits('blind', 'Niet spieken! Voel de bobbeltjes.'); play(R.w3 && eersteVan('tunnel') ? 'rw_tunnel_start' : 'blind'); if (R.w3) W.start(); }
  else if (R.w3 && fase === 'garage') setFlits('wijs', 'Elke goede toets is een onderdeel voor je kart!');
  else if (R.w3 && eersteVan('training')) { setFlits('typen', 'Rij in je eigen tempo. Netjes gaat voor snel.'); play('rw_training_1'); W.start(); }
  else { setFlits('typen', R.idx === 0 && !drillText ? 'Jij kunt dit!' : 'Lekker bezig!'); if (R.w3) W.start(); }
  if (ex.kind === 'exam') setFlits('typen', R.check ? 'Typ zoals je altijd doet!' : 'Rustig ademen. Je kunt dit!');
  if (R.kijk && !R.kijk.nu && R.idx === 0) setFlits('wijs', 'Hier mag je nog spieken. Op de baan let ik op je ogen!', 4000);
  else if (R.kijk && R.kijk.nu && !R.kijk.gemeld) { R.kijk.gemeld = true; setFlits('wijs', 'Nu let ik op je ogen. Kijk naar het scherm, niet naar je handen!', 4000); }
  focusSink();
  $('#typebox').classList.remove('unfocused');
}
function buildLine(text) {
  const line = $('#line'); line.innerHTML = ''; line.scrollTop = 0;
  const frag = document.createDocumentFragment();
  let w = mk('span', 'word'); frag.appendChild(w);
  [...text].forEach((ch, i) => {
    const s = mk('span', 'ch' + (ch === ' ' ? ' sp' : ''), ch === ' ' ? '\u00a0' : ch);
    w.appendChild(s); R.spans[i] = s;
    if (ch === ' ') { w = mk('span', 'word'); frag.appendChild(w); }
  });
  line.appendChild(frag);
  if (R.spans[0]) R.spans[0].classList.add('cur');
  line.scrollLeft = 0;
}
function keepVisible() {
  /* 3D: lopende band - de letter waar je bent blijft op ongeveer een derde, de nieuwe woorden schuiven van rechts in beeld */
  if (R.w3) { const s = R.spans[R.pos] || R.spans[R.pos - 1], line = $('#line'); if (s) line.scrollLeft = Math.max(0, s.offsetLeft - line.clientWidth * .3); return; }
  if (!R.lang) return;
  const s = R.spans[R.pos]; if (!s) return;
  const line = $('#line'), lh = s.offsetHeight || 40;
  const top = s.offsetTop;
  if (top - line.scrollTop > lh * 1.2 || top < line.scrollTop) line.scrollTop = Math.max(0, top - lh);
}
function updateHint(big) {
  const ch = R.text[R.pos]; if (ch == null) { $('#hint').innerHTML = ''; return; }
  const k = keyOf(ch), f = FMAP[k.key];
  let label = CHARNAME[ch] || ch.toUpperCase();
  let txt;
  if (/[A-Z]/.test(ch)) txt = '<b>Hoofdletter ' + ch + '</b>: houd ' + (shiftFor(k.key) === 'rshift' ? 'rechts' : 'links') + ' Shift vast en tik de ' + ch + ' met je ' + FNAME[f];
  else if (k.shift) txt = '<b>' + label + '</b>: houd ' + (shiftFor(k.key) === 'rshift' ? 'rechts' : 'links') + ' Shift vast en tik met je ' + FNAME[f];
  else txt = '<b>' + H(label) + '</b> met je ' + (FNAME[f] || 'vinger');
  $('#hint').innerHTML = '<span class="fdot" style="background:var(--f-' + (FCLASS[f] || 'thumb') + ')"></span>' + txt +
    (big ? ' <span class="bighint">· Kijk even naar het oplichtende toetsje, en dan weer niet kijken.</span>' : '') +
    ' <button class="speak" id="hint-speak" tabindex="-1">' + ICON.speaker + 'Hoor</button>';
  $('#hint-speak').onclick = () => { play(clipsFor(ch), true); setTimeout(focusSink, 0); };
  const keys = [k.key]; const fingers = [f];
  if (k.shift) { keys.push(shiftFor(k.key)); fingers.push(FMAP[shiftFor(k.key)]); }
  setNextKeys($('#kbd-ex'), keys);
  setFingers($('#hands-ex'), fingers);
}
/* 100% alleen zonder fouten: met één fout is het hooguit 99% (anders rondt 299/300 af naar 100) */
const accOf = (len, errors) => !errors ? 100 : Math.min(99, Math.round(len / (len + errors) * 100));
function elapsedMin() { return R.t0 ? (performance.now() - R.t0) / 60000 : 0; }
function updateStats() {
  $('#st-acc').textContent = accOf(R.pos, R.errors) + '%';
  const timed = R.ex.kind === 'speed' || R.ex.kind === 'exam';
  const mins = timed ? elapsedMin() : R.active / 60;
  $('#st-speed').textContent = (R.pos > 5 && mins > 0.05) ? Math.round(R.pos / mins) + ' aanslagen/min' : '–';
}
function startClock() {
  R.t0 = performance.now();
  if (R.ex.kind === 'speed' || R.ex.kind === 'exam' || R.ex.kind === 'race' || R.spook) {
    R.tick = setInterval(onTick, 200);
  }
}
/* tegenstanders die leven: ze rijden niet als treintjes maar halen in en vallen terug. Het golfje om hun vaste tempo is aan het begin
   en aan het eind nul, zodat hun finishtijd (en dus wie er wint, zie finishExercise) precies hetzelfde blijft. */
const GOLF = { flits: [.55, 0], vlam: [.47, 2.1], hop: [.62, 4.2] };
function rivaalPlek(k, tm) {
  const v = R.tempi[k] / R.text.length, basis = tm * v; if (basis >= 1) return 1;
  const [w, fase] = GOLF[k], amp = Math.min(.045, v / 60 * .85 / w);
  return Math.max(0, Math.min(.999, basis + amp * Math.sin(tm * 60 * w + fase) * Math.min(1, basis * 5) * (1 - basis)));
}
function onTick() {
  if (!R || R.waiting) return;
  const ex = R.ex;
  if (ex.kind === 'race') {
    const tm = elapsedMin(), fr = k => rivaalPlek(k, tm), fp = fr('flits');
    $('#run-fl').style.left = (12 + fp * 80) + '%'; $('#run-hop').style.left = (12 + fr('hop') * 80) + '%'; $('#run-vlam').style.left = (12 + fr('vlam') * 80) + '%';
    const plek = 1 + RIVALEN.filter(([k]) => fr(k) > kijkKidF()).length;
    if (R.w3) { RIVALEN.forEach(([k]) => W.rivaal(k, fr(k))); const ps = $('#w-pos'); if (ps) { ps.textContent = 'Je ligt ' + plek + 'e'; ps.className = plek === 1 ? 'voor' : ''; } }
    if (fp >= 1 && !R.flitsDone) { R.flitsDone = true; setFlits('juich', 'Ik ben er! Maak jij het af?'); }
    /* Flits roept als hij inhaalt of ingehaald wordt, en bij het laatste stuk */
    const kidF = kijkKidF(), flitsVoor = fp > kidF, kies = x => x[Math.floor(Math.random() * x.length)];
    if (R.flitsVoor !== undefined && flitsVoor !== R.flitsVoor && performance.now() - R.roepT > 3500 && fp < .97 && kidF < .97 && kidF > .03) {
      R.roepT = performance.now(); setFlits(flitsVoor ? 'juich' : 'duim', flitsVoor ? kies(['Ik kom eraan!', 'Zoef, daar ga ik!', 'Hihi, ingehaald!']) : kies(['Hé, wacht op mij!', 'Wauw, jij bent snel!', 'Oei, ik moet harder!']), 2400); }
    R.flitsVoor = flitsVoor;
    if (kidF >= .8 && !R.laatsteStuk && !R.flitsDone) { R.laatsteStuk = true; setFlits('juich', 'Laatste stuk! Netjes blijven!', 2400); }
  } else if (R.spook && ex.kind !== 'speed' && ex.kind !== 'exam') {
    if (R.w3) W.spook(Math.min(1, elapsedMin() * R.spook / R.text.length));
  } else {
    const left = ex.seconds - elapsedMin() * 60;
    const tm = $('#timer'); tm.textContent = fmtTime(Math.ceil(left)); tm.classList.toggle('low', left <= 10);
    if (R.w3 && ex.kind === 'speed') W.kid(1 - left / ex.seconds);
    updateStats();
    if (left <= 0) finishExercise();
  }
}
function typeChar(ch) {
  if (!R || R.waiting || screen !== 'ex' || R.wachtGo) return;
  if (ch === '\n' || ch === '\r') return;
  const target = R.text[R.pos];
  const now = performance.now();
  if (R.posEerst == null) R.posEerst = now;   // zoektijd: van de vorige goede toets tot de eerste druk op deze plek
  if (!R.t0) startClock();
  if (R.lastT) { const gap = (now - R.lastT) / 1000; if (gap < 8) { R.active += gap; addSeconds(gap); } }
  R.lastT = now;
  $('#capswarn').classList.toggle('on', capsOn && /[a-z]/i.test(ch) && ch !== target);
  const kb = $('#kbd-ex');
  if (ch === target) {
    flashKey(kb, keyOf(ch).key, 'hit');
    const s = R.spans[R.pos];
    s.classList.remove('cur', 'err'); s.classList.add('done'); if (R.errAt.has(R.pos)) s.classList.add('had');
    meetToets(target, R.prevOk && R.posEerst - R.prevOk < ZOEK_MAX ? R.posEerst - R.prevOk : null, R.posFout, R.posMis);
    R.prevOk = now; R.posEerst = null; R.posFout = 0; R.posMis = [];
    R.pos++; R.consec = 0; R.combo++;
    if (R.kijk && R.kijk.nu) R.kijk.hist.push([now, R.pos]);   // spiek-check: waar je typen was, voor de kart die afremt
    sfx('tick'); if (!R.check) telVinger(target, true);
    if (R.w3) {
      if (R.item && R.item.fase === 'garage') {   // elke kwart van de garage-oefening = een nieuw onderdeel voor de kart
        const moet = Math.min(4, Math.floor(R.pos / R.text.length * 4 + 1e-9));
        while (R.delen < moet) { const [id, naam] = DELEN[R.delen]; R.delen++; W.onderdeel(id); wtoast('Nieuw onderdeel: ' + naam + '!'); if (R.delen < 4) playSoft('rw_onderdeel_' + R.delen); hud(); }
      } else if (R.ex.kind !== 'speed' && !(kijkRemt() && R.kijk.straf > 0)) W.kid(R.pos / R.text.length);   // kart remt af: dan zet de spiek-check de kart
      W.goed(R.combo); comboShow();
      if (R.combo === 10 && !(R.item && R.item.fase === 'garage')) { setFlits('juich', 'Reeks van 10! Turbo aan!', 2500); playSoft('rw_turbo'); }
    }
    if (R.w3 && target !== ' ' && (R.text[R.pos] === ' ' || R.pos >= R.text.length)) W.boost(!R.woordFout);   // woord af = de kart schiet even naar voren
    if (!R.examLike && target !== ' ' && (R.text[R.pos] === ' ' || R.pos >= R.text.length)) muntVoorWoord();   // woord af = munt
    if (R.ex.kind === 'race') $('#run-me').style.left = (12 + R.pos / R.text.length * 80) + '%';
    if (R.pos >= R.text.length) {
      if ((R.ex.kind === 'speed' || R.ex.kind === 'exam') && !R.check) { appendMore(); }
      else { updateStats(); finishExercise(); return; }
    }
    R.spans[R.pos].classList.add('cur');
    keepVisible();
    updateHint();
  } else {
    R.errors++; R.errAt.add(R.pos); R.consec++; R.combo = 0; R.woordFout = true; R.posFout++; R.posMis.push(ch);
    if (!R.check) telVinger(target, false);
    if (R.w3) { W.fout(); comboShow(); }
    if (target !== ' ' && !R.check) { S.errs[target] = (S.errs[target] || 0) + 1; R.lessonErrs[target] = (R.lessonErrs[target] || 0) + 1; }
    sfx('err');
    flashKey(kb, keyOf(ch).key, 'wrong');
    const s = R.spans[R.pos];
    s.classList.remove('err'); void s.offsetWidth; s.classList.add('err');
    if (R.consec === 3 && !R.examLike) { updateHint(true); play(clipsFor(target)); setFlits('rustig', 'Rustig aan, je kunt het!', 3500); }
  }
  updateStats();
}
function appendMore() {
  const extra = ' ' + (R.examLike ? shuffle(EXAMS)[0] : genLong(R.lesson, allowedFor(R.lesson.id), 600));
  const start = R.text.length; R.text += extra;
  const line = $('#line');
  let w = mk('span', 'word'); line.appendChild(w);
  [...extra].forEach((ch, j) => {
    const s = mk('span', 'ch' + (ch === ' ' ? ' sp' : ''), ch === ' ' ? '\u00a0' : ch);
    w.appendChild(s); R.spans[start + j] = s;
    if (ch === ' ') { w = mk('span', 'word'); line.appendChild(w); }
  });
}
function finishExercise() {
  if (R.waiting) return;
  R.waiting = true; stopTimers();
  const ex = R.ex;
  const timed = ex.kind === 'speed' || ex.kind === 'exam';
  const mins = timed ? Math.max(elapsedMin(), 0.05) : Math.max(R.active / 60, 0.05);
  const correct = R.pos;
  const acc = accOf(correct, R.errors);
  const apm = Math.round(correct / mins);
  const fout = correct + R.errors ? Math.round(R.errors / (correct + R.errors) * 1000) / 10 : 0;
  try { sink.blur(); } catch (e) {}
  if (R.check) return finishTypcheck(apm, fout);
  if (ex.kind === 'exam') { save(); return showExamResult({ apm, fout, acc, kind: ex.exam }); }
  const stars = acc >= 95 ? 3 : acc >= 85 ? 2 : 1;
  if (!R.drill) R.results.push({ acc, stars, apm, kind: ex.kind });
  if (!R.drill && R.item && (R.item.fase === 'training' || R.item.fase === 'tunnel')) R.trainApm.push(Math.round(correct / Math.max(elapsedMin(), 0.05)));
  const kijkNu = R.kijk && R.kijk.nu ? kijkAf() : null;
  if (ex.blind && !R.drill) {   // blind-score per dag (tunnel en blind-rondjes), voor de weekmail aan ouders
    S.blind = S.blind || {}; const b = S.blind[today()] || { g: 0, f: 0 };
    b.g += correct; b.f += R.errors; S.blind[today()] = b;
  }
  if (acc === 100 && correct >= 20) award('foutloos');
  if (timed || ex.kind === 'race') { if (apm > (S.best.apm || 0)) S.best.apm = apm; }
  if (ex.kind === 'speed') { if (apm >= 50) award('snel50'); if (apm >= 100) award('snel100'); }
  const tEind = elapsedMin() + (R.kijk && ex.kind === 'race' ? R.kijk.straf / 60000 : 0);   // spiek-check: de tijd dat je kart remde telt mee
  const plek = ex.kind === 'race' ? 1 + RIVALEN.filter(([k]) => R.text.length / R.tempi[k] < tEind).length : 0;
  const won = plek === 1;
  if (won) award('race');
  if (won && !R.examLike) { R.munten += 10; S.munten += 10; muntShow(); setTimeout(() => toast('+10 munten: je won de race!'), 600); }
  if (R.w3 && ex.kind === 'race') {
    W.finish(won);
    RIVALEN.forEach(([k]) => W.rivaal(k, rivaalPlek(k, tEind)));
    const tk = tEind, tijden = [['jij', tk], ...RIVALEN.map(([k]) => [k, R.text.length / R.tempi[k]])].sort((a, b) => a[1] - b[1]);
    if (Math.abs(R.text.length / R.tempi.flits - tk) * 60 < 1.2) R.timers.push(setTimeout(() => { W.fotofinish(); wtoast('Fotofinish!'); }, 250));
    R.timers.push(setTimeout(() => W.podium(tijden.map(x => x[0])), 1500));
  }
  if (R.w3 && R.spook && !R.drill && elapsedMin() < R.text.length / R.spook) R.timers.push(setTimeout(() => wtoast('Je hebt je spook verslagen!'), 300));
  save();
  const last = R.drill || R.idx >= R.plan.length - 1;
  const volgende = R.drill ? null : R.plan[R.idx + 1];
  const kortKan = !!volgende && !['race', 'snelheid', 'tekst'].includes(volgende.spec.soort);   // alleen dan klopt "de volgende oefening is wat korter"
  /* tekst en stem moeten kloppen met wat het kind deed (stemteksten: top_1 "Hartstikke strak!", top_2 "Wauw, bijna foutloos!",
     top_3 "Dit gaat heel goed!", goed "Goed bezig! Nauwkeurig is belangrijker dan snel.", rustig "... De volgende oefening is wat korter.",
     race_lose "Ik was net iets sneller. Volgende keer pak je me!") */
  const perfect = !R.errors && correct > 0;
  let msg, pose, clip, sub = '', clip2 = null;
  if (ex.kind === 'race') {
    // tekst en stem gelijk: race_win, rw_plek_2/3/4
    if (won) { msg = 'Eerste plek! Je was sneller dan Flits!'; pose = 'juich'; clip = 'race_win'; }
    else if (plek === 2) { msg = 'Tweede plek!'; sub = 'Knap gedaan, je zat er heel dicht bij.'; pose = 'duim'; clip = 'rw_plek_2'; }
    else if (plek === 3) { msg = 'Derde plek!'; sub = 'Goed gereden. Volgende keer pak je er nog een.'; pose = 'duim'; clip = 'rw_plek_3'; }
    else { msg = 'Vierde plek.'; sub = 'Het was een spannende race! Volgende keer gaat het vast beter.'; pose = 'rustig'; clip = 'rw_plek_4'; }
  }
  else if (ex.kind === 'speed' && !S.settings.dys) { msg = apm + ' aanslagen per minuut!'; pose = 'juich'; clip = perfect ? 'top_1' : acc >= 95 ? 'top_2' : 'goed'; }
  else if (perfect) { const n = Math.random() < .5 ? 1 : 3; msg = n === 1 ? 'Hartstikke strak, helemaal foutloos!' : 'Foutloos! Dit gaat heel goed!'; pose = 'juich'; clip = 'top_' + n; }
  else if (acc >= 95) { const n = 1 + Math.floor(Math.random() * 3); msg = ['Hartstikke strak!', 'Wauw, bijna foutloos!', 'Dit gaat heel goed!'][n - 1]; pose = 'juich'; clip = 'top_' + n; }
  else if (acc >= 85 || last || !kortKan) { msg = 'Goed bezig! Nauwkeurig is belangrijker dan snel.'; pose = acc >= 85 ? 'duim' : 'rustig'; clip = 'goed'; }
  else { msg = 'Rustig aan, dat is helemaal oké. De volgende oefening is wat korter.'; pose = 'rustig'; clip = 'rustig'; R.shortenNext = true; }
  /* raceweekend: overgang naar de volgende fase (tekst en stem gelijk) */
  if (R.item && volgende && acc >= 85 && R.w3) {
    if (R.item.fase === 'garage' && volgende.fase !== 'garage') { msg = 'Je kart is af!'; sub = 'Spoiler, racestrepen, turbo-uitlaat en velgen. Op naar de baan!'; pose = 'juich'; clip = 'rw_garage_klaar'; }
    if (R.item.fase === 'tunnel' && volgende.fase !== 'tunnel') { msg = 'Zonder te kijken door de tunnel!'; pose = 'juich'; clip = 'rw_tunnel_klaar'; }
  }
  if (R.item && volgende && volgende.fase === 'race' && R.item.fase !== 'race') {
    sub = 'Kwalificatie gehaald! In de race rijdt Flits net iets sneller dan jij in de training' + (S.settings.dys ? '.' : ': ' + raceTempo(volgende.spec.tempo) + ' aanslagen per minuut.');
    clip2 = 'rw_kwalificatie';
  }
  /* vingersterren één keer uitleggen: na de eerste oefening waarin het kind de kart in 3D zag (tekst en stem gelijk: rw_sterren_uitleg) */
  const sterUitleg = R.w3 && !R.drill && !S.sterUitleg && !!volgende && ex.kind !== 'race' && !clip2;
  if (sterUitleg) { S.sterUitleg = today(); save(); W.wijsSterren(); }
  const knop = last ? 'Bekijk resultaat' : volgende && R.item && volgende.fase !== R.item.fase ? 'Naar de ' + FASENAAM[volgende.fase].toLowerCase() : 'Volgende oefening';
  const p = $('#ex-panel');
  p.innerHTML = '<img src="' + IMG(pose) + '" alt="">' +
    '<div>' + starsHTML(stars) + '<h3>' + (R.drill ? 'Herhaal-rondje klaar!' : H(msg)) + '</h3>' +
    '<div class="muted" style="font-weight:700">' + acc + '% nauwkeurig' + (S.settings.dys ? '' : ' · ' + apm + ' aanslagen per minuut') + '</div>' +
    (sub ? '<div style="font-weight:700;margin-top:4px">' + H(sub) + '</div>' : '') +
    (kijkNu ? '<div style="font-weight:700;margin-top:4px">' + H(kijkZin(kijkNu)) + '</div>' : '') +
    (sterUitleg ? '<div class="ster-uitleg"><div class="su-rij" aria-hidden="true">' + ['#ff6fa8', '#ff9f43', '#24bf80', '#3ba7ff', '#ffd23f', '#3ba7ff', '#24bf80', '#ff9f43', '#ff6fa8'].map(k => '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" fill="' + k + '"/></svg>').join('') + '</div>' +
      '<span>Zie je de sterren boven je kart? Eén ster voor elke vinger. Typ je heel netjes met een vinger, dan wordt zijn ster goud. Alle sterren goud? Dan krijg je gouden lak!</span></div>' : '') +
    '<button class="btn" id="ex-next">' + knop + ' <span class="kbdhint">Enter</span></button></div>';
  if (R.w3 && ex.kind === 'race') R.timers.push(setTimeout(() => p.classList.add('on'), 4200));   // eerst de finish en het podium zien
  else p.classList.add('on');
  $('#ex-next').onclick = nextStep;
  sfx('step');
  if (!R.drill) play(clip2 ? [clip, clip2] : sterUitleg ? 'rw_sterren_uitleg' : clip);
  setFingers($('#hands-ex'), []); setNextKeys($('#kbd-ex'), []);
  $('#typebox').classList.remove('unfocused');
}
function nextStep() {
  if (!R || !R.waiting) return;
  if (R.drill) { showResult(R.lastResult); return; }
  if (R.idx < R.plan.length - 1) { R.idx++; startExercise(); }
  else finishLesson();
}
function finishLesson() {
  stopTimers();
  const L = R.lesson;
  const res = R.results;
  const acc = Math.round(res.reduce((a, r) => a + r.acc, 0) / res.length);
  const stars = acc >= 95 ? 3 : acc >= 85 ? 2 : 1;
  const apm = Math.round(res.reduce((a, r) => a + r.apm, 0) / res.length);
  const prev = S.lessons[L.id];
  const gained = 10 * stars + (prev && prev.done ? 0 : 20);
  S.xp += gained;
  S.lessons[L.id] = { done: true, stars: Math.max(stars, prev ? prev.stars || 0 : 0), acc: Math.max(acc, prev ? prev.acc || 0 : 0), apm, date: today() };
  const tricky = Object.entries(R.lessonErrs).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => c);
  S.lastTricky = tricky;   // de volgende les begint hiermee (opwarmen)
  if (L.id === CFG.FREE && S.typcheck && !S.typcheck.na3) S.typcheck.na3 = naMeting(L.id);   // het typrapport laat nu de vooruitgang zien
  if (S.typcheck && S.typcheck.na3) vervolgMailen();   // de ene mail na les 3, als de ouder daarom vroeg (anders gebeurt er niets)
  const bonus = stars * 5; S.munten += bonus;
  const nieuw = prev && prev.done ? [] : WINKEL.filter(it => it[4] === L.id).map(it => it[2]);
  R.lastResult = { L, acc, stars, apm, gained, tricky, munten: R.munten + bonus, nieuw, tip: tipVanFlits(), spiek: spiekUitslag() };
  R.kijk = R.kijkPer = null; kijkUit();   // camera uit: de les is klaar
  checkBadges(); save();
  if (L.id <= 3) tel('les-' + L.id + '-afgerond', 'Les ' + L.id + ' afgerond');
  sfx('win'); confetti();
  showResult(R.lastResult);
  play((S.days[today()] || 0) >= CFG.DAY_GOAL ? 'dag_af' : 'les_klaar');
}
function makeDrill(chars) {
  const parts = [];
  chars.slice(0, 2).forEach(c => {
    const k = keyOf(c).key, buddy = HOMEKEY[FMAP[k]] || 'f';
    if (/[A-Za-z]/.test(c)) parts.push(c + c + c, c + buddy, buddy + c, c + c);
    else parts.push(buddy + c + buddy, c + c, buddy + c);
  });
  return parts.join(' ');
}
/* vooruitblik onder het resultaat: waar het volgende raceweekend over gaat; na les 3 (laatste gratis les) het hele seizoen */
function teaserHTML(L, next) {
  if (!next || next === L.id) return '';
  const N = LES.find(l => l.id === next); if (!N) return '';
  const zNu = zoneVan(L.id), zNext = zoneVan(next);
  let t;
  if (L.id === CFG.FREE && !paidOk(next)) {
    t = '<b>Zo gaat je seizoen verder.</b> In les 4 gaan je vingers voor het eerst omhoog, naar de E en de I. ' +
        'Op het Onderrij-strand wachten Vlam de vos en Hop de haas op een revanche, ' +
        'en in het Kampioenscircuit wacht het examen, met je eigen diploma.';
  } else if (zNext && zNu && zNext.id !== zNu.id) {
    t = '<b>Nieuw gebied!</b> Volgende keer rij je ' + H(zNext.naam.replace(/^(Het|De) /, m => m.toLowerCase())) + ' binnen: ' + H(N.titel) + '.';
  } else {
    t = '<b>Volgende keer:</b> ' + H(N.titel) + '.';
  }
  return '<p class="res-teaser">' + t + '</p>';
}
function showResult(res) {
  R.waiting = true;
  const { L, acc, stars, apm, tricky, munten = 0, nieuw = [], tip = '', spiek = null } = res;
  const secs = S.days[today()] || 0;
  const next = firstOpen();
  /* zonder blokken (Tim, 1-11-2026): geen kaart en geen tegels, maar gewone zinnen met de cijfers erin; één hoofdknop, de rest als tekstlinks */
  const en = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' en ' + a[a.length - 1];
  const toetsen = L.nieuw.map(k => k === 'SHIFT' ? 'Shift' : CHARNAME[k] || k.toUpperCase());
  $('#result').className = 'rv';
  $('#result').innerHTML =
    '<img class="rv-flits" src="' + IMG(secs >= CFG.DAY_GOAL ? 'rust' : 'juich') + '" alt="Flits juicht">' +
    '<div class="rv-tekst">' + starsHTML(stars) +
    '<h1>Les ' + L.id + ' klaar!</h1>' +
    '<p class="rv-groot">' + (stars === 3 ? 'Heel netjes getypt: ' : stars === 2 ? 'Goed gedaan: ' : 'Knap dat je hebt doorgezet: ') + '<b>' + acc + '%</b> goed' +
      (S.settings.dys ? ', en je oefende vandaag <b>' + Math.floor(secs / 60) + ' minuten</b>.' : ', met <b>' + apm + ' aanslagen per minuut</b>.') +
      (toetsen.length ? ' Je kent nu ook de <b>' + H(en(toetsen)) + '</b>.' : '') + '</p>' +
    spiekTekst(spiek) +
    '<p>Je verdiende <b>' + munten + ' munten</b>.' + (nieuw.length ? ' Nieuw in je garage: ' + H(en(nieuw.map(x => x.charAt(0).toLowerCase() + x.slice(1)))) + '.' : '') + '</p>' +
    (tricky.length ? '<p>Lastig vandaag: ' + en(tricky.map(c => 'de <b>' + H(CHARNAME[c] || c.toUpperCase()) + '</b>')) + '.' + (stars < 3 ? ' Met een herhaal-rondje wordt het nog strakker.' : '') + '</p>' : '') +
    (tip ? '<p><b>Tip van Flits:</b> ' + H(tip) + '</p>' : '') +
    (secs >= CFG.DAY_GOAL ? '<p class="rv-dag">Je dag is af! Extra oefenen mag, maar hoeft niet.</p>' : '') +
    teaserHTML(L, next) +
    '<div class="rv-knop">' +
      (next && paidOk(next) ? '<button class="btn" id="res-next">' + (next === 30 ? 'Naar het examen' : 'Volgende les') + ' <span class="kbdhint">Enter</span></button>'
        : next ? '<button class="btn yellow" id="res-unlock">Ontgrendel de volledige cursus</button>' : '') + '</div>' +
    '<p class="rv-links">' + [tricky.length ? '<button class="rv-link" id="res-drill">Herhaal-rondje</button>' : '',
      '<button class="rv-link" id="res-garage">Naar je garage</button>', '<button class="rv-link" id="res-map">Naar de route</button>'].filter(Boolean).join('<span aria-hidden="true">·</span>') + '</p>' +
    '</div>';
  show('result');
  const d = $('#res-drill'); if (d) d.onclick = () => { R.lessonErrs = {}; show('ex'); startExercise(makeDrill(tricky)); };
  const n = $('#res-next'); if (n) n.onclick = () => openLesson(next);
  const u = $('#res-unlock'); if (u) u.onclick = () => lockedModal(next);
  $('#res-map').onclick = () => { stopTimers(); R = null; renderMap(); show('map'); };
  $('#res-garage').onclick = () => { R = null; openGarage(); };
}

/* ================= examens en diploma ================= */
function showExamResult({ apm, fout, acc, kind }) {
  const norm = R.dys ? CFG.NORM_DYS : CFG.NORM;
  const pass = apm >= norm && fout <= CFG.MAX_FOUT;
  const close = !pass && apm >= norm * 0.9 && fout <= CFG.MAX_FOUT + 1;   // "bijna" alleen als het ook echt bijna was
  const L = R.lesson;
  if (kind === 'proef') {
    S.proef.push({ apm, fout, date: today(), pass });
    if (S.proef.length > 30) S.proef.shift();
    if (pass) award('proef');
    if (apm > (S.best.apm || 0)) S.best.apm = apm;
    if (!isDone(29)) S.lessons[29] = { done: true, stars: pass ? 3 : 1, acc, apm, date: today() };
  }
  if (kind === 'examen' && pass) {
    S.lessons[30] = { done: true, stars: 3, acc, apm, date: today() };
    award('diploma');
  }
  checkBadges(); save();
  const tips = [];
  if (apm < norm) tips.push('Je tempo was ' + apm + '. Oefen nog wat snelheidsrondes en races, dan komt je tempo vanzelf omhoog.');
  if (fout > CFG.MAX_FOUT) tips.push('Je had ' + String(fout).replace('.', ',') + '% fouten. Typ iets rustiger: nauwkeurig gaat voor snel.');
  $('#result').className = 'card result';
  $('#result').innerHTML =
    '<img src="' + IMG(pass ? (kind === 'examen' ? 'diploma' : 'juich') : 'rustig') + '" alt="">' +
    '<div><h1>' + (kind === 'examen' ? (pass ? 'Geslaagd!' : close ? 'Bijna!' : 'Nog even oefenen') : (pass ? 'Proefexamen gehaald!' : 'Proefexamen klaar')) + '</h1>' +
    '<div class="verdict ' + (pass ? 'ok' : 'no') + '">' + (pass ? ICON.check + 'Je haalt de eis' : close ? 'Je haalt de eis nog net niet' : 'Je haalt de eis nog niet') + '</div>' +
    '<div class="grid4" style="grid-template-columns:repeat(3,1fr)">' +
      '<div class="stat"><b>' + apm + '</b><span>aanslagen per minuut (eis ' + norm + ')</span></div>' +
      '<div class="stat"><b>' + String(fout).replace('.', ',') + '%</b><span>fouten (max 3%)</span></div>' +
      '<div class="stat"><b>' + (kind === 'examen' ? 5 : 3) + ' min</b><span>getypt</span></div></div>' +
    (pass ? '' : '<p style="font-size:16px">' + tips.map(H).join('<br>') + '</p>') +
    '<div class="row" style="margin-top:18px">' +
      (kind === 'examen' && pass ? '<button class="btn mint" id="res-diploma">Maak mijn diploma</button>' : '') +
      (kind === 'proef' && pass && !isDone(30) ? '<button class="btn" id="res-exam">Naar het examen</button>' : '') +
      '<button class="btn ghost" id="res-again">' + ICON.redo + 'Nog een keer</button>' +
      '<button class="btn ghost" id="res-map">Naar de route</button>' +
    '</div></div>';
  show('result');
  if (pass) { sfx('win'); confetti(); }
  /* stem: "bijna" adviseert races en snelheidsrondes, dus alleen bij net te langzaam; bij te veel fouten "nauwkeurig is belangrijker" */
  const clip = pass ? (kind === 'examen' ? 'geslaagd' : fout === 0 ? 'top_1' : fout <= 1 ? 'top_2' : 'top_3')
    : fout > CFG.MAX_FOUT ? 'goed' : close ? 'bijna' : null;
  if (clip) play(clip);
  const g = $('#res-diploma'); if (g) g.onclick = () => issueDiploma({ apm, fout, name: R.dipName || S.nick, dys: R.dys });
  const e = $('#res-exam'); if (e) e.onclick = () => openLesson(30);
  $('#res-again').onclick = () => openLesson(L.id);
  $('#res-map').onclick = () => { stopTimers(); R = null; renderMap(); show('map'); };
}
async function issueDiploma(d) {
  const btn = $('#res-diploma'); if (btn) { btn.disabled = true; btn.textContent = 'Diploma wordt gemaakt...'; }
  const rec = { name: d.name, apm: d.apm, fout: d.fout, dys: !!d.dys, date: today() };
  let id = null;
  if (CFG.API_URL && DB.session && DB.session.token) {
    try { const r = await api('issueDiploma', { token: DB.session.token, kidId: S.id, ...rec }); id = r.id; } catch (e) { id = null; }
  }
  S.diploma = { ...rec, id, local: !id };
  save();
  openDiploma();
}
function diplomaUrl() {
  const dp = S.diploma; if (!dp) return null;
  if (dp.id) return CFG.SITE_URL + 'diploma.html?id=' + encodeURIComponent(dp.id);
  const data = btoa(unescape(encodeURIComponent(JSON.stringify({ n: dp.name, a: dp.apm, f: dp.fout, d: dp.date, y: dp.dys ? 1 : 0 }))));
  return 'diploma.html?l=' + encodeURIComponent(data);
}
function openDiploma() { const u = diplomaUrl(); if (u) window.open(u, '_blank'); }

/* ================= stickers ================= */
const BADGES = [
  ['les1', '1', 'Eerste les', 'Les 1 gehaald', () => isDone(1)],
  ['thuisrij', 'ASDF', 'Thuisrij-held', 'Les 3 gehaald', () => isDone(3)],
  ['bovenrij', 'QWE', 'Bovenrij-ster', 'Les 7 gehaald', () => isDone(7)],
  ['alfabet', 'A-Z', 'Het hele alfabet', 'Les 14 gehaald', () => isDone(14)],
  ['hoofd', 'Aa', 'Hoofdletter-baas', 'Les 16 gehaald', () => isDone(16)],
  ['cijfers', '123', 'Cijferkoning', 'Les 20 gehaald', () => isDone(20)],
  ['race', 'VS', 'Sneller dan Flits', 'Win een race', null],
  ['foutloos', '100%', 'Foutloos', 'Een oefening zonder één fout', null],
  ['streak3', '3', 'Drie dagen op rij', '3 dagen achter elkaar geoefend', () => streak() >= 3],
  ['streak7', '7', 'Een hele week', '7 dagen achter elkaar geoefend', () => streak() >= 7],
  ['snel50', '50', 'Flinke vaart', '50 aanslagen per minuut', null],
  ['snel100', '100', 'Bliksemsnel', '100 aanslagen per minuut', null],
  ['proef', 'P', 'Proefexamen gehaald', 'De eis gehaald bij het proefexamen', null],
  ['diploma', '★', 'Diploma!', 'Geslaagd voor het examen', null]
];
function award(id) {
  if (S.badges[id]) return;
  S.badges[id] = today();
  const b = BADGES.find(x => x[0] === id);
  if (b) setTimeout(() => toast('Nieuwe sticker: ' + b[2] + '!'), 900);
}
function checkBadges() { BADGES.forEach(([id, , , , fn]) => { if (fn && fn()) award(id); }); }
function openBadges() {
  openModal('<h2>Jouw stickerboek</h2><p style="margin-top:6px">' + Object.keys(S.badges).length + ' van de ' + BADGES.length + ' stickers verzameld.</p>' +
    '<div class="badges">' + BADGES.map(([id, ic, t, d]) => '<div class="badge' + (S.badges[id] ? ' got' : '') + '"><div class="bi">' + H(ic) + '</div><b>' + H(t) + '</b><small>' + H(d) + '</small></div>').join('') + '</div>');
}
$('#chip-xp').onclick = () => openGarage();

/* ================= modals ================= */
function openModal(html, opts = {}) { $('#modal-body').innerHTML = html; $('#modal').hidden = false; $('#modal-x').style.display = opts.noClose ? 'none' : ''; $('#modal').dataset.noclose = opts.noClose ? '1' : ''; }
function closeModal() { $('#modal').hidden = true; if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); renderTop(); if (screen === 'map') renderMap(); setTimeout(focusSink, 50); }
$('#modal-x').onclick = closeModal;
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && !$('#modal').dataset.noclose) closeModal(); });

/* Sinterklaasaanbieding (28-10-2026): t/m 5 december EUR 24,95 i.p.v. EUR 49 (zelfde einddatum als site.js) */
function PRIJS_ZIN() { return Date.now() < new Date('2026-12-06T00:00:00+01:00').getTime() ? 'Tot en met 5 december €24,95 in plaats van €49 (bijna 50% korting)' : 'Eenmalig €49'; }

function lockedModal(id) {
  tel('slot-volledige-cursus', 'Wil verder na de gratis lessen');
  openModal('<img class="welcomeimg" src="' + IMG('wijs') + '" alt="">' +
    '<h2 style="text-align:center">Les ' + id + ' zit in de volledige cursus</h2>' +
    '<p style="text-align:center;margin:8px 0 18px">De volledige cursus heeft 30 lessen, races, proefexamens en een diploma. ' + PRIJS_ZIN() + ', geen abonnement. Heb je al een toegangscode? Log dan in als ouder.</p>' +
    '<div class="row" style="justify-content:center"><button class="btn" id="lk-login">Inloggen als ouder</button><a class="btn yellow" href="index.html#prijs">Bekijk de cursus</a></div>');
  $('#lk-login').onclick = openParents;
}

const SETTINGS = [
  ['spiek', 'Spiek-check met de camera', 'Flits ziet of je naar het scherm kijkt of naar de toetsen. Het beeld blijft op deze computer. Een ouder zet hem aan.'],
  ['voice', 'Flits praat mee', 'Flits legt alles hardop uit en noemt de lastige letters.'],
  ['sfx', 'Zachte geluidjes', 'Een zacht tikje bij elke goede toets.'],
  ['muziek', 'Muziek tijdens het racen', 'Een vrolijk deuntje per gebied op de racebaan. Zet uit als het afleidt.'],
  ['errSound', 'Geluid bij een fout', 'Staat standaard uit: fouten maken mag.'],
  ['dys', 'Dyslexie-modus', 'Rustiger lettertype, meer ruimte tussen letters, geen tempo in beeld en een lagere eis voor het diploma (75 per minuut).'],
  ['calm', 'Rustige modus', 'Geen animaties en geen confetti. Fijn bij veel prikkels.'],
  ['kbd', 'Toetsenbord op het scherm', 'Laat zien welke toets je moet hebben.'],
  ['hands', 'Handjes op het scherm', 'Laat zien welke vinger aan de beurt is.'],
  ['world3d', '3D-racebaan', 'De lessen spelen zich af op een racebaan in 3D. Zet uit als de computer traag is: dan zie je de gewone weergave.']
];
function openSettings() {
  openModal('<h2>Instellingen van ' + H(S.nick) + '</h2><p style="margin:6px 0 8px">Alles zit er standaard in, ook de dyslexie-modus.</p>' +
    SETTINGS.map(([k, t, d]) => '<label class="toggle"><span><b>' + t + '</b><small>' + d + '</small></span><span class="sw"><input type="checkbox" data-set="' + k + '"' + (S.settings[k] ? ' checked' : '') + '><span></span></span></label>').join('') +
    '<p style="font-size:13px;margin-top:12px">' + (DB.session ? 'Je voortgang wordt bewaard in je ouderaccount.' : 'Voortgang wordt alleen op dit apparaat bewaard.') + ' <a href="#" id="reset" style="color:var(--muted)">Voortgang van ' + H(S.nick) + ' wissen</a></p>');
  document.querySelectorAll('[data-set]').forEach(i => i.addEventListener('change', () => {
    if (i.dataset.set === 'spiek') { if (i.checked) { i.checked = false; openSpiek(); } else spiekZetUit(); return; }   // aanzetten loopt via de uitleg voor de ouder
    S.settings[i.dataset.set] = i.checked; save(); applySettings();
  }));
  $('#reset').onclick = ev => {
    ev.preventDefault();
    if (confirm('Weet je zeker dat je alle voortgang van ' + S.nick + ' wilt wissen?')) {
      const fresh = newProfile(S.nick, S.color); fresh.id = S.id; S = fresh; save(); closeModal(); renderMap(); show('map');
    }
  };
}
$('#btn-settings').onclick = openSettings;

const COLORS = ['#3a5bff', '#ff6fa8', '#16b277', '#ff9f43', '#9b6bff', '#18203a'];
function openWelcome(first) {
  openModal('<img class="welcomeimg" src="' + IMG('zwaai') + '" alt="Flits zwaait">' +
    '<h2 style="text-align:center">' + (first ? 'Hoi! Ik ben Flits.' : 'Nieuwe speler') + '</h2>' +
    '<p style="margin:6px 0 16px;text-align:center">' + (first ? 'Samen leren we typen met tien vingers, zonder te kijken. ' : '') + 'Hoe heet je? Je voornaam of een bijnaam is prima.</p>' +
    '<input class="field" id="nick" maxlength="14" placeholder="Bijvoorbeeld: Sam" autocomplete="off">' +
    '<div class="muted" style="font-size:14px;margin-top:14px;font-weight:800">Kies je kleur. Zo herken je jezelf in de race tegen Flits.</div>' +
    '<div class="swatches">' + COLORS.map((c, i) => '<button type="button" data-c="' + c + '" style="background:' + c + '"' + (i === 0 ? ' class="on"' : '') + ' aria-label="kleur"></button>').join('') + '</div>' +
    (first ? '<p style="font-size:13px;margin:12px 0 0">Je hebt een toetsenbord nodig: laptop, Chromebook, computer of tablet met los toetsenbord.</p>' : '') +
    '<button class="btn" id="nick-go" style="width:100%;margin-top:16px">' + (first ? 'Start' : 'Maak speler') + '</button>' +
    (first ? '<p style="text-align:center;margin-top:12px;font-size:14px"><a href="#" id="has-acc">Ik heb al een account (ouder)</a></p>' : ''), { noClose: first });
  let color = COLORS[0];
  document.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { color = b.dataset.c; document.querySelectorAll('[data-c]').forEach(x => x.classList.toggle('on', x === b)); });
  const go = async () => {
    const v = $('#nick').value.trim().slice(0, 14) || 'Speler';
    if (DB.session && Object.keys(DB.profiles).length >= (DB.session.maxKids || 1) && !first) { toast('Je account is voor ' + DB.session.maxKids + ' kind(eren).'); return; }
    S = fixProfile(newProfile(v, color)); save(); applySettings();
    closeModal(); renderMap(); show('map');
    if (spiekNaWelkom) { spiekNaWelkom = false; openSpiek(); }
  };
  $('#nick-go').onclick = go;
  $('#nick').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); go(); } });
  const ha = $('#has-acc'); if (ha) ha.onclick = e => { e.preventDefault(); openParents(); };
  setTimeout(() => { const n = $('#nick'); if (n) n.focus(); }, 50);
  if (first) play('welkom', true);
}
function openPlayers() {
  const list = Object.values(DB.profiles);
  openModal('<h2>Wie gaat er typen?</h2>' +
    '<div class="kids">' + list.map(p => '<button class="kid' + (p.id === S.id ? ' on' : '') + '" data-p="' + p.id + '"><span class="avatar" style="background:' + p.color + '">' + H(p.nick.charAt(0).toUpperCase()) + '</span><span>' + H(p.nick) +
      '<small>' + Object.values(p.lessons || {}).filter(x => x.done).length + ' van 30 lessen · ' + (p.munten || 0) + ' munten</small></span></button>').join('') + '</div>' +
    '<button class="btn ghost" id="add-kid" style="margin-top:14px">+ Nieuwe speler</button>');
  document.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { S = fixProfile(DB.profiles[b.dataset.p]); DB.current = S.id; persist(); applySettings(); closeModal(); renderMap(); show('map'); });
  $('#add-kid').onclick = () => openWelcome(false);
}
$('#chip-nick').onclick = openPlayers;

function weekMailHTML(p) {
  const done = Object.entries(p.lessons || {}).filter(([, v]) => v.done);
  const accs = done.map(([, v]) => v.acc).filter(Boolean);
  const avg = accs.length ? Math.round(accs.reduce((a, b) => a + b, 0) / accs.length) : null;
  const hard = Object.entries(p.errs || {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => CHARNAME[c] || c.toUpperCase());
  const wk = Math.round(weekSeconds(p) / 60);
  let bg = 0, bf = 0; const dd = new Date();
  for (let i = 0; i < 7; i++) { const b = (p.blind || {})[dayKey(dd)]; if (b) { bg += b.g; bf += b.f; } dd.setDate(dd.getDate() - 1); }
  const blind = bg + bf >= 30 ? Math.floor(bg / (bg + bf) * 100) : null;
  return '<div class="mail"><h4>Week-update van ' + H(p.nick) + '</h4><div class="muted" style="font-weight:700">Eén keer per week, nooit vaker.</div>' +
    '<ul><li>Deze week ' + wk + ' minuten geoefend</li><li>' + done.length + ' van de 30 lessen gehaald</li>' +
    '<li>Gemiddeld ' + (avg != null ? avg + '%' : '–') + ' nauwkeurig' + (p.best && p.best.apm ? ', record ' + p.best.apm + ' aanslagen per minuut' : '') + '</li>' +
    (blind != null ? '<li>Blind typen: in de tunnel, waar het toetsenbord van het scherm verdwijnt, ' + blind + '% van de toetsen goed</li>' : '') +
    (hard.length ? '<li>Lastigste toetsen: ' + H(hard.join(', ')) + '. Na een les met fouten kan je kind die extra oefenen met het herhaal-rondje.</li>' : '') +
    '</ul>Tip: een compliment werkt beter dan een herinnering. 10 tot 15 minuten per dag is genoeg.</div>';
}
/* knop naar het typrapport (alleen als dit kind de typ-check deed) */
const rapportKnop = () => S && S.typcheck ? '<p style="margin:10px 0 0"><button class="btn ghost small" id="pr-rapport">Typrapport van ' + H(S.nick) + ' bekijken</button></p>' : '';
function bindRapportKnop() { const b = $('#pr-rapport'); if (b) b.onclick = () => { closeModal(); openRapport(); }; }
function openParents() {
  if (DB.session && DB.session.token) {
    const kids = Object.values(DB.profiles);
    openModal('<h2>Voor ouders</h2><p style="margin-top:6px">Ingelogd als <b>' + H(DB.session.email) + '</b>.</p>' + rapportKnop() +
      kids.map(p => weekMailHTML(p) + spiekOuders(p)).join('') +
      '<label class="toggle" style="margin-top:8px"><span><b>Wekelijkse mail</b><small>Elke zondagavond een korte update per kind.</small></span><span class="sw"><input type="checkbox" id="wm"' + (DB.session.mail !== false ? ' checked' : '') + '><span></span></span></label>' +
      '<div class="row" style="margin-top:14px"><button class="btn ghost" id="pl">Spelers beheren</button><button class="btn ghost" id="lo">Uitloggen</button></div>');
    $('#wm').onchange = async e => { DB.session.mail = e.target.checked; persist(); try { await api('setMail', { token: DB.session.token, mail: e.target.checked }); toast('Opgeslagen'); } catch (err) { toast('Opslaan lukte niet, probeer later opnieuw.'); } };
    $('#pl').onclick = openPlayers; bindRapportKnop();
    $('#lo').onclick = () => { if (confirm('Uitloggen op dit apparaat?')) { DB.session = null; persist(); closeModal(); renderMap(); } };
    return;
  }
  openModal('<h2>Voor ouders</h2>' + rapportKnop() + (S ? spiekOuders(S) : '') +
    '<p style="margin-top:6px">Log in met het e-mailadres waarmee je hebt betaald en de toegangscode uit je mail. Dan staat de voortgang veilig in je account, op elk apparaat, en krijg je de wekelijkse update.</p>' +
    '<label class="fl" for="lg-mail">E-mailadres</label><input class="field" id="lg-mail" type="email" autocomplete="email" placeholder="naam@voorbeeld.nl">' +
    '<label class="fl" for="lg-code">Toegangscode</label><input class="field" id="lg-code" autocomplete="off" placeholder="FLITS-XXXX-XXXX" style="text-transform:uppercase">' +
    '<div class="err" id="lg-err"></div>' +
    '<button class="btn" id="lg-go" style="width:100%">Inloggen</button>' +
    '<p style="font-size:13px;margin-top:12px">Nog geen code? Die krijg je per mail na je aankoop. <a href="index.html#prijs">Bekijk de cursus</a>. Code kwijt? Mail naar <a href="mailto:info@flitsvingers.nl">info@flitsvingers.nl</a>, dan sturen we hem opnieuw.</p>' +
    (S ? '<h3 style="font-size:17px;margin-top:20px">Zo ziet de wekelijkse mail eruit</h3>' + weekMailHTML(S) : ''));
  const params = new URLSearchParams(location.search);
  if (params.get('email')) $('#lg-mail').value = params.get('email');
  if (params.get('code')) $('#lg-code').value = params.get('code');
  $('#lg-go').onclick = doLogin; bindRapportKnop();
  $('#lg-code').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doLogin(); } });
}
$('#btn-parents').onclick = openParents;

async function doLogin() {
  const email = $('#lg-mail').value.trim().toLowerCase();
  const code = $('#lg-code').value.trim().toUpperCase();
  const err = $('#lg-err');
  if (await isTestCode(code)) { DB.testUnlock = true; persist(); closeModal(); toast('Testmodus aan: alle lessen zijn open.'); renderMap(); return; }
  if (!email || !code) { err.textContent = 'Vul je e-mailadres en je toegangscode in.'; return; }
  if (!CFG.API_URL) { err.textContent = 'Inloggen lukt nu even niet. Probeer het later nog eens, of mail ons.'; return; }
  const btn = $('#lg-go'); btn.disabled = true; btn.textContent = 'Even geduld...';
  try {
    const r = await api('login', { email, code });
    DB.session = { email: r.email, token: r.token, maxKids: r.maxKids || 1, mail: r.mail !== false };
    if (r.kids && r.kids.length) {
      r.kids.forEach(k => { if (k.data) { const p = fixProfile(k.data); p.id = k.id; DB.profiles[p.id] = p; } });
      if (!r.kids.some(k => k.id === (S && S.id))) S = fixProfile(DB.profiles[r.kids[0].id]);
    } else if (S) {
      await api('saveKid', { token: DB.session.token, kid: S });
    }
    if (S) DB.current = S.id;
    persist();
    if (!S) { openWelcome(true); toast('Ingelogd! Vul nu de naam van je kind in.'); return; }
    closeModal(); applySettings(); renderMap(); show('map');
    toast('Ingelogd! Alle lessen zijn open.');
  } catch (e) {
    err.textContent = e.message === 'onbekend' ? 'Dit e-mailadres en deze code horen niet bij elkaar.' : 'Inloggen lukte niet. Controleer je gegevens of probeer het later opnieuw.';
    btn.disabled = false; btn.textContent = 'Inloggen';
  }
}

/* ================= server ================= */
async function api(action, data) {
  if (!CFG.API_URL) throw new Error('offline');
  const r = await fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, ...data }) });
  const j = await r.json();
  if (!j.ok) throw new Error(j.error || 'fout');
  return j;
}
let syncT = null;
function scheduleSync() {
  if (!CFG.API_URL || !DB.session || !DB.session.token || !S) return;
  clearTimeout(syncT);
  syncT = setTimeout(async () => { try { await api('saveKid', { token: DB.session.token, kid: S }); } catch (e) {} }, 2500);
}

/* ================= toetsen (buiten het typen) ================= */
document.addEventListener('keydown', e => {
  if (!$('#modal').hidden) { if (e.key === 'Escape' && !$('#modal').dataset.noclose) closeModal(); return; }
  if (e.target === sink) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const ae = document.activeElement;
  const onControl = ae && ae !== document.body && ae.matches('input,button,a,[role=button],textarea,select');
  if (screen === 'ex' && R) {
    if (R.waiting && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); nextStep(); return; }
    if (!R.waiting && e.key.length === 1) { focusSink(); }
    return;
  }
  if (screen === 'intro' && (e.key === ' ' || e.key === 'Enter') && !onControl) { e.preventDefault(); if (!$('#intro-start').disabled) startLesson(); return; }
  if (screen === 'result' && e.key === 'Enter' && !onControl) { e.preventDefault(); const n = $('#res-next') || $('#tc-les1'); if (n) n.click(); return; }
  if (screen === 'map' && e.key === 'Enter' && !onControl) { e.preventDefault(); $('#btn-continue').click(); }
});
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { stopTimers(); R = null; stopAudio(); renderMap(); show(b.dataset.go); }));

/* ================= start ================= */
async function boot() {
  try {
    const [les, tx, gk] = await Promise.all([fetch('assets/data/lessen.json?v=6').then(r => r.json()), fetch('assets/data/teksten.json?v=3').then(r => r.json()), fetch('assets/data/grappig.json?v=1').then(r => r.json()).catch(() => ({ zinnen: [] }))]);
    GEK = gk.zinnen || [];
    LES = les.lessen; ZONES = les.zones;
    WORDS = [...new Set(tx.woorden.split(/\s+/).filter(Boolean))];
    NAMES = tx.namen.split(/\s+/).filter(Boolean);
    SENT = tx.zinnen.concat(GEK.map(z => ({ t: z.t, thema: 'gek' }))); TEXTS = tx.teksten; EXAMS = tx.examens;
  } catch (e) {
    $('#loading').textContent = 'Laden lukte niet. Controleer je internetverbinding en ververs de pagina.';
    return;
  }
  const qp = new URLSearchParams(location.search);
  if (qp.get('test') && await isTestCode(qp.get('test'))) {           // testingang, alleen lokaal (zie LOCAL)
    DB.testUnlock = true;
    if (qp.get('fast')) { CFG.PROEF_SEC = 12; CFG.EXAM_SEC = 15; }
    if (!Object.keys(DB.profiles).length) { const p = fixProfile(newProfile(qp.get('nick') || 'Test')); DB.profiles[p.id] = p; DB.current = p.id; }
    const upto = parseInt(qp.get('done') || '0', 10);
    if (upto) { const p = DB.profiles[DB.current]; for (let i = 1; i <= upto; i++) p.lessons[i] = { done: true, stars: 3, acc: 97, apm: 60, date: today() }; }
    persist();
    window.__fv = { LES: () => LES, buildExercise, buildExam, allowedFor, okChars };
  }
  if (!S || !DB.profiles[S.id]) {
    const any = DB.profiles[DB.current] || Object.values(DB.profiles)[0];
    if (any) { S = fixProfile(any); DB.current = S.id; }
  }
  if (S) { applySettings(); checkBadges(); renderMap(); show('map'); }
  else { S = fixProfile(newProfile('Speler')); applySettings(); renderMap(); show('map'); S = null; openWelcome(true); }
  const params = new URLSearchParams(location.search);
  if (params.get('code') || params.get('login')) openParents();
  else if (params.has('spiekcheck') || params.has('kijkles')) openSpiek();   // link van de site (zonder speler eerst de welkomstvraag)
}
boot();
})();
