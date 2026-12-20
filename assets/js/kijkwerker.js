/* Spiek-check, het rekenwerk (20-12-2026): draait als "web worker" naast de cursus, zodat de race niet op de herkenning hoeft te
   wachten. kijkcheck.js stuurt losse camerabeeldjes en krijgt alleen getallen terug. Een beeldje wordt na het rekenen meteen
   weggegooid; er gaat niets naar buiten. Deze werker heeft een eigen fetch, dus het gebruikslogje van MediaPipe (naar
   *.googleapis.com) moet ook HIER worden tegengehouden, en wel vóór MediaPipe wordt geladen. */
const NAAR_GOOGLE = u => { try { return new URL(String(u && u.url ? u.url : u), self.location.href).hostname.endsWith('googleapis.com'); } catch (e) { return false; } };
const haal = self.fetch.bind(self);
self.fetch = (u, o) => NAAR_GOOGLE(u) ? Promise.reject(new TypeError('Tegengehouden door Flitsvingers (kijk-check)')) : haal(u, o);
if (self.navigator.sendBeacon) { const b = self.navigator.sendBeacon.bind(self.navigator); self.navigator.sendBeacon = (u, d) => NAAR_GOOGLE(u) ? false : b(u, d); }
const open = XMLHttpRequest.prototype.open;
XMLHttpRequest.prototype.open = function (m, u, ...rest) { if (NAAR_GOOGLE(u)) throw new TypeError('Tegengehouden door Flitsvingers (kijk-check)'); return open.call(this, m, u, ...rest); };

let model = null;
self.onmessage = async e => {
  const d = e.data;
  if (d.start) {
    try {
      const basis = new URL('../', self.location.href);   // assets/
      const { FilesetResolver, FaceLandmarker } = await import(new URL('vendor/mediapipe-1.1.1/vision_bundle.mjs', basis).href);
      const bestanden = await FilesetResolver.forVisionTasks(new URL('vendor/mediapipe-1.1.1/wasm', basis).href);
      model = await FaceLandmarker.createFromOptions(bestanden, { baseOptions: { modelAssetPath: new URL('models/face_landmarker.task', basis).href, delegate: d.start },
        runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true });
      self.postMessage({ klaar: true });
    } catch (fout) { self.postMessage({ fout: String(fout && fout.message || fout) }); }
    return;
  }
  let res = null;
  try { const r = model.detectForVideo(d.beeld, d.nu); res = { faceBlendshapes: r.faceBlendshapes, facialTransformationMatrixes: r.facialTransformationMatrixes }; } catch (fout) { res = null; }
  d.beeld.close();
  self.postMessage({ res });
};
