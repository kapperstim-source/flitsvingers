/* Kijk-check (Tim 1-11-2026, sinds 20-12-2026 als "spiek-check" in de cursus, zie app.js): ziet via de webcam of het kind naar de toetsen kijkt, zoals een typedocent dat
   in de klas ziet. Alles gebeurt in deze browser: MediaPipe Face Landmarker (Google, Apache-2.0) staat op onze eigen site
   (assets/vendor/mediapipe-1.1.1, model assets/models/face_landmarker.task). Er gaat geen beeld naar buiten en er wordt niets
   opgeslagen; per beeldje rekenen we alleen met vier getallen (ogen omlaag, ogen omhoog, oogleden dicht, hoofd voorover).
   Werkwijze: eerst ijken (een paar seconden naar het scherm, dan naar de toetsen). Daarna krijgt elk beeldje een kijkscore:
   0 = zoals bij het scherm, 1 = zoals bij de toetsen. Langer dan MIN_MS boven KIJK_AAN telt als één keer kijken, tot de score
   weer onder KIJK_UIT zakt. Losse module: de cursus laadt hem pas als een ouder de spiek-check aanzet.
   LET OP: MediaPipe stuurt uit zichzelf elke minuut een gebruikslogje naar https://odml.pa.googleapis.com/v1/log, zonder
   uitknop. Elke pagina die deze module laadt, moet dat tegenhouden met een Content-Security-Policy (connect-src zonder
   googleapis). Anders klopt "er gaat niets naar buiten" niet. */
/* Het gebruikslogje van MediaPipe (en alles naar *.googleapis.com) ook tegenhouden op pagina's zonder CSP-regel, zoals de
   cursus. Alleen die adressen; de rest van de pagina (lessen, Apps Script, GoatCounter) werkt gewoon. */
const NAAR_GOOGLE = u => { try { return new URL(String(u && u.url ? u.url : u), location.href).hostname.endsWith('googleapis.com'); } catch (e) { return false; } };
if (!window.__kijkWacht) {
  window.__kijkWacht = true;
  const f = window.fetch.bind(window);
  window.fetch = (u, o) => NAAR_GOOGLE(u) ? Promise.reject(new TypeError('Tegengehouden door Flitsvingers (kijk-check)')) : f(u, o);
  if (navigator.sendBeacon) { const b = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = (u, d) => NAAR_GOOGLE(u) ? false : b(u, d); }
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u, ...rest) { if (NAAR_GOOGLE(u)) throw new TypeError('Tegengehouden door Flitsvingers (kijk-check)'); return open.call(this, m, u, ...rest); };
}

const BASIS = new URL('../', import.meta.url);   // assets/
export const KENMERKEN = ['omlaag', 'omhoog', 'dicht', 'hoofd'];
export const INSTELLING = { KIJK_AAN: 0.6, KIJK_UIT: 0.4, MIN_MS: 200, BEELD_MS: 90, WEG_MS: 800, OVERSLAAN_MS: 700 };
const RUIS = [0.05 ** 2, 0.05 ** 2, 0.05 ** 2, 2 ** 2];   // ondergrens voor de spreiding per kenmerk (anders telt één stil kenmerk te zwaar)

/* vier getallen uit één beeldje, of null als er geen gezicht is */
function kenmerken(res) {
  const bs = res.faceBlendshapes && res.faceBlendshapes[0];
  if (!bs) return null;
  const s = {};
  for (const c of bs.categories) s[c.categoryName] = c.score;
  const m = res.facialTransformationMatrixes && res.facialTransformationMatrixes[0];
  // hoofd voorover of achterover, in graden; het teken maakt niet uit, het ijken kijkt alleen naar het verschil
  const hoofd = m ? Math.asin(Math.max(-1, Math.min(1, m.data[6]))) * 180 / Math.PI : 0;
  return [(s.eyeLookDownLeft + s.eyeLookDownRight) / 2, (s.eyeLookUpLeft + s.eyeLookUpRight) / 2,
          (s.eyeBlinkLeft + s.eyeBlinkRight) / 2, hoofd];
}

const gem = (rij, i) => rij.reduce((a, r) => a + r[i], 0) / rij.length;
const vari = (rij, i, g) => rij.reduce((a, r) => a + (r[i] - g) ** 2, 0) / rij.length;
const kwantiel = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

const fout = tekst => Object.assign(new Error(tekst), { nl: true });   // uitleg die het kind of de ouder mag zien

/* De herkenning draait het liefst in een werker naast de cursus (kijkwerker.js): in dezelfde draad stond het spel per beeldje
   60 tot 90 ms stil. Lukt dat niet (oude browser), dan op de oude manier in de pagina zelf. Geeft {detectForVideo, close}. */
async function laadModel(gestopt) {
  try { return await inWerker('CPU', gestopt); } catch (e) { if (gestopt()) throw new Error('gestopt'); }
  const { FilesetResolver, FaceLandmarker } = await import('../vendor/mediapipe-1.1.1/vision_bundle.mjs');
  const bestanden = await FilesetResolver.forVisionTasks(new URL('vendor/mediapipe-1.1.1/wasm', BASIS).href);
  const opties = d => ({ baseOptions: { modelAssetPath: new URL('models/face_landmarker.task', BASIS).href, delegate: d },
    runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true });
  try { return await FaceLandmarker.createFromOptions(bestanden, opties('GPU')); }
  catch (e) { return FaceLandmarker.createFromOptions(bestanden, opties('CPU')); }
}
function inWerker(soort, gestopt) {
  return new Promise((goed, mis) => {
    if (!window.Worker || !window.createImageBitmap || !window.OffscreenCanvas) return mis(new Error('geen werker'));
    const w = new Worker(new URL('js/kijkwerker.js?v=1', BASIS));
    let antwoord = null;
    const kap = e => { clearInterval(wacht); w.terminate(); if (antwoord) { antwoord(null); antwoord = null; } mis(e); };
    const wacht = setInterval(() => { if (gestopt()) kap(new Error('gestopt')); }, 200);   // intussen afgebroken: niet doorladen
    w.onerror = e => kap(new Error(e.message || 'werker'));
    w.onmessage = e => {
      if (e.data.fout) return kap(new Error(e.data.fout));
      if (e.data.klaar) { clearInterval(wacht); return goed({
        werker: true,
        async detectForVideo(video, nu) {
          const beeld = await createImageBitmap(video);
          return new Promise(r => { antwoord = r; w.postMessage({ beeld, nu }, [beeld]); });
        },
        close() { w.terminate(); if (antwoord) { antwoord(null); antwoord = null; } } }); }
      if (antwoord) { const r = antwoord; antwoord = null; r(e.data.res); }
    };
    w.postMessage({ start: soort });
  });
}

export class KijkCheck {
  /* video: een <video>-element voor het camerabeeld. Terugroepers (allemaal optioneel):
     opBeeld({score, kijkt, kenmerken, gezicht}), opKijk(nr), opTerug(ms), opWeg(), opTerugInBeeld() */
  constructor(video, terug = {}) {
    this.video = video; this.t = terug;
    this.model = null; this.stroom = null; this.ijkMonsters = null; this.ijking = null;
    this.score = 0; this.kijkt = false; this.boven = 0; this.kijkStart = 0; this.laatsteGezicht = 0; this.weg = false;
    this.teller = { kijk: 0, kijkMs: 0, weg: 0, beeldjes: 0, zonderGezicht: 0 };
    this.fps = 0; this._fpsT = 0; this._fpsN = 0; this._loopt = false;
  }

  /* camera aan (of een andere camera kiezen); gooit een Error met een Nederlandse uitleg als het niet lukt */
  async camera(deviceId) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw fout('Deze browser kan de camera niet gebruiken. Probeer Chrome of Edge.');
    if (this.stroom) this.stroom.getTracks().forEach(t => t.stop());
    const maat = { width: { ideal: 640 }, height: { ideal: 480 } };
    try {
      const stroom = await navigator.mediaDevices.getUserMedia({ video: deviceId ? { deviceId: { exact: deviceId }, ...maat } : { facingMode: 'user', ...maat }, audio: false });
      if (this._gestopt) { stroom.getTracks().forEach(t => t.stop()); throw new Error('gestopt'); }   // intussen afgebroken: camera meteen weer uit
      this.stroom = stroom;
    } catch (e) {
      this.stroom = null;
      if (this._gestopt) throw e;
      if (e.name === 'NotAllowedError') throw fout('De camera mag niet aan. Klik links naast het webadres op het icoontje, zet Camera op Toestaan en laad de pagina opnieuw.');
      if (e.name === 'NotFoundError') throw fout('Ik vind geen camera op deze computer.');
      throw fout('De camera start niet (' + e.name + '). Staat hij misschien al aan in een ander programma, zoals Teams, Zoom of de Camera-app?');
    }
    this.video.srcObject = this.stroom;
    this.video.muted = true; this.video.playsInline = true;
    await this.video.play();
  }

  /* welke camera's er zijn (namen zijn pas zichtbaar als de camera mag) en welke nu aan staat */
  async cameras() {
    const nu = this.stroom && this.stroom.getVideoTracks()[0];
    const id = nu && nu.getSettings().deviceId;
    return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput')
      .map((d, i) => ({ id: d.deviceId, naam: d.label || 'Camera ' + (i + 1), aan: d.deviceId === id }));
  }

  /* gemiddelde helderheid van het camerabeeld (0-255), om een zwart beeld te herkennen; er wordt niets bewaard */
  helderheid() {
    if (!this.video.videoWidth) return 0;
    const c = this._meet || (this._meet = Object.assign(document.createElement('canvas'), { width: 32, height: 24 }));
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(this.video, 0, 0, 32, 24);
    const d = g.getImageData(0, 0, 32, 24).data;
    let som = 0;
    for (let i = 0; i < d.length; i += 4) som += (d[i] + d[i + 1] + d[i + 2]) / 3;
    return som / (d.length / 4);
  }

  /* camera aan en model laden */
  async start(deviceId) {
    this._gestopt = false;
    await this.camera(deviceId);
    this.model = await laadModel(() => this._gestopt);
    this.delegate = this.model.werker ? 'werker' : 'pagina';   // alleen voor de meetpagina
    if (this._gestopt) { this.stop(); throw new Error('gestopt'); }
    this._loopt = true;
    this._volgende();
  }

  stop() {
    this._loopt = false; this._gestopt = true;
    if (this.stroom) this.stroom.getTracks().forEach(t => t.stop());
    this.stroom = null;
    if (this.model) { try { this.model.close(); } catch (e) {} this.model = null; }
  }

  _volgende() {
    if (!this._loopt) return;
    if (this.video.requestVideoFrameCallback) this.video.requestVideoFrameCallback(() => this._beeld());
    else requestAnimationFrame(() => this._beeld());
  }

  async _beeld() {
    if (!this._loopt || !this.model) return;
    const nu = performance.now();
    /* rustiger kijken dan de camera levert: elke herkenning kost rekenkracht die de race ook nodig heeft (gemeten 20-12-2026) */
    if (this._laatst && nu - this._laatst < INSTELLING.BEELD_MS) { this._volgende(); return; }
    const stap = Math.min(1000, nu - (this._laatst || nu - 40));
    this._laatst = nu;
    let res = null;
    if (this.video.readyState >= 2 && !document.hidden) {
      try { res = await this.model.detectForVideo(this.video, nu); } catch (e) { res = null; }
      if (!this._loopt || !this.model) return;   // tijdens het rekenen uitgezet
    }
    this._fpsN++;
    if (nu - this._fpsT > 1000) { this.fps = Math.round(this._fpsN * 1000 / (nu - this._fpsT)); this._fpsN = 0; this._fpsT = nu; }
    const k = res && kenmerken(res);
    if (k) {
      this.laatsteGezicht = nu;
      if (this.weg) { this.weg = false; this.t.opTerugInBeeld && this.t.opTerugInBeeld(); }
      if (this.ijkMonsters && nu >= this.ijkMonsters.vanaf) this.ijkMonsters.rij.push(k);
      if (this.ijking) this._volg(k, nu, stap);
    } else if (res) {
      if (this.ijking) this.teller.zonderGezicht++;
      if (!this.weg && this.laatsteGezicht && nu - this.laatsteGezicht > INSTELLING.WEG_MS) {
        this.weg = true;
        if (this.ijking) this.teller.weg++;
        this.t.opWeg && this.t.opWeg();
      }
    }
    this.t.opBeeld && this.t.opBeeld({ score: this.score, kijkt: this.kijkt, kenmerken: k, gezicht: !!k });
    this._volgende();
  }

  /* kijkscore bijwerken en kijkmomenten tellen */
  _volg(k, nu, stap) {
    const { mu, w, noemer } = this.ijking;
    let s = 0;
    for (let i = 0; i < k.length; i++) s += w[i] * (k[i] - mu[i]);
    s /= noemer;
    /* iets gladstrijken, anders flikkert hij. Per tijd en niet per beeldje, zodat hij op elke computer even snel reageert
       (bij 25 beeldjes per seconde precies de 0,6/0,4 waarmee Tim hem op 1 en 2 november testte) */
    const oud = Math.pow(0.6, stap / 40);
    this.score = this.score * oud + s * (1 - oud);
    this.teller.beeldjes++;
    if (!this.kijkt) {
      if (this.score > INSTELLING.KIJK_AAN) {
        if (!this.boven) this.boven = nu;
        if (nu - this.boven >= INSTELLING.MIN_MS) {
          this.kijkt = true; this.kijkStart = this.boven; this.boven = 0;
          this.teller.kijk++;
          this.t.opKijk && this.t.opKijk(this.teller.kijk);
        }
      } else this.boven = 0;
    } else if (this.score < INSTELLING.KIJK_UIT) {
      this.kijkt = false;
      const ms = nu - this.kijkStart;
      this.teller.kijkMs += ms;
      this.t.opTerug && this.t.opTerug(ms);
    }
  }

  /* ijken: verzamel ms milliseconden kenmerken terwijl het kind naar 'scherm' of 'toetsen' kijkt */
  async ijk(fase, ms = 3000) {
    this.ijkMonsters = { rij: [], vanaf: performance.now() + INSTELLING.OVERSLAAN_MS };
    await new Promise(r => setTimeout(r, ms));
    const rij = this.ijkMonsters.rij;
    for (let n = 0; n < 15 && rij.length < 14 && !this._gestopt; n++) await new Promise(r => setTimeout(r, 200));   // trage computer: iets langer kijken
    this.ijkMonsters = null;
    (this._ijk = this._ijk || {})[fase] = rij;
    return rij.length;
  }

  /* van de twee ijkrondes een kijkscore maken; geeft {goed, reden, ...} terug */
  maakScore() {
    const S = (this._ijk || {}).scherm || [], T = (this._ijk || {}).toetsen || [];
    if (S.length < 10 || T.length < 10) return { goed: false, reden: 'gezicht', scherm: S.length, toetsen: T.length };
    const mu = [], muT = [], w = [];
    let noemer = 0;
    for (let i = 0; i < KENMERKEN.length; i++) {
      mu[i] = gem(S, i); muT[i] = gem(T, i);
      const v = vari(S, i, mu[i]) + vari(T, i, muT[i]) + RUIS[i];
      w[i] = (muT[i] - mu[i]) / v;
      noemer += w[i] * (muT[i] - mu[i]);
    }
    if (noemer < 1) return { goed: false, reden: 'verschil', noemer };
    const proj = r => r.reduce((a, x, i) => a + w[i] * (x - mu[i]), 0) / noemer;
    const pS = S.map(proj), pT = T.map(proj);
    const s90 = kwantiel(pS, 0.9), t10 = kwantiel(pT, 0.1);
    this.ijking = { mu, w, noemer };
    this.score = 0; this.kijkt = false; this.boven = 0;
    this.teller = { kijk: 0, kijkMs: 0, weg: 0, beeldjes: 0, zonderGezicht: 0 };
    return { goed: s90 < 0.5 && t10 > 0.5, reden: s90 < 0.5 && t10 > 0.5 ? 'ok' : 'overlap', s90, t10, noemer,
             scherm: { gem: mu, n: S.length }, toetsen: { gem: muT, n: T.length }, gewicht: w };
  }

  /* als het kind nog kijkt op het moment van stoppen, die tijd ook meetellen */
  sluitAf() {
    if (this.kijkt) { this.teller.kijkMs += performance.now() - this.kijkStart; this.kijkt = false; }
    return { ...this.teller };
  }
}
