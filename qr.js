/* ==========================================================================
   E-CashBai! Wallet - qr.js
   QR code generator (receive money) and camera scanner (send money).

   Needs two small libraries loaded in index.html:
     - qrcode-generator  -> window.qrcode   (draws the QR code)
     - jsQR              -> window.jsQR     (reads QR codes from camera frames)
   Browsers that have the built-in BarcodeDetector use that first.

   Sections:
     1. Payload (what is stored inside the QR code)
     2. QR generator
     3. QR scanner
   ========================================================================== */


/* ==========================================================================
   1. PAYLOAD
   ========================================================================== */
function qrPayload(u, amountCents) {
  const p = { app: 'ecashbai', v: 1, wallet: u.walletId, name: u.name };
  if (amountCents > 0) p.amount = amountCents;
  return JSON.stringify(p);
}

/* Returns { wallet, name, amount } or null when the text is not an E-CashBai QR. */
function parseQrPayload(text) {
  try {
    const p = JSON.parse(text);
    if (p && p.app === 'ecashbai' && typeof p.wallet === 'string' && p.wallet.trim()) {
      return {
        wallet: p.wallet.trim(),
        name: String(p.name || ''),
        amount: Number.isInteger(p.amount) && p.amount > 0 ? p.amount : 0
      };
    }
  } catch { /* not JSON */ }
  return null;
}


/* ==========================================================================
   2. QR GENERATOR
   ========================================================================== */
function qrSvg(text) {
  if (typeof qrcode !== 'function') return null;
  try {
    const qr = qrcode(0, 'M');            // 0 = pick the smallest size that fits
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount(), margin = 3, size = n + margin * 2;
    let d = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qr.isDark(r, c)) d += `M${c + margin} ${r + margin}h1v1h-1z`;
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="300" height="300" shape-rendering="crispEdges" role="img" aria-label="Wallet QR code"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#102b4e"/></svg>`;
  } catch {
    return null;
  }
}

function qrBoxHtml(u, amountCents) {
  return qrSvg(qrPayload(u, amountCents)) || '<div class="qr-fail">The QR code could not be drawn. Check your internet connection and reload the page.</div>';
}

function downloadQr(filename) {
  const svg = $('#qrBox svg');
  if (!svg) return toast('No QR code to save.');
  const xml = new XMLSerializer().serializeToString(svg), img = new Image();
  img.onload = () => {
    const size = 720, c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, size, size);
    x.drawImage(img, 0, 0, size, size);
    c.toBlob(b => {
      if (!b) return toast('Could not save the QR image.');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
  };
  img.onerror = () => toast('Could not save the QR image.');
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
}


/* ==========================================================================
   3. QR SCANNER
   ========================================================================== */
function openQrScanner(onResult) {
  let stream = null, active = true, timer = null, detector = null;
  try { if ('BarcodeDetector' in window) detector = new BarcodeDetector({ formats: ['qr_code'] }); } catch { detector = null; }

  openModal(`<h3>Scan QR code</h3>
<p class="muted">Point your camera at an E-CashBai! QR code.</p>
<div class="scan-frame"><video id="scanVideo" playsinline muted autoplay></video><span class="scan-guide"></span></div>
<p class="scan-status" id="scanStatus">Starting camera…</p>
<div class="modal-actions"><label class="btn secondary file-btn">Upload QR image<input type="file" id="scanFile" accept="image/*" hidden></label><button type="button" class="btn outline" id="scanClose">Cancel</button></div>`, { onClose: stop });

  const video = $('#scanVideo');
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  const say = t => { const el = $('#scanStatus'); if (el) el.textContent = t; };

  function stop() {
    active = false;
    clearTimeout(timer);
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null;
  }

  function finish(text) {
    if (!active) return;
    stop();
    closeModal();
    onResult(text);
  }

  // Reads one QR code from a video frame / image. Returns the text or null.
  async function decode(src, w, h) {
    if (detector) {
      try {
        const r = await detector.detect(src);
        if (r[0] && r[0].rawValue) return r[0].rawValue;
      } catch { /* fall through to jsQR */ }
    }
    if (typeof jsQR === 'function') {
      canvas.width = w;
      canvas.height = h;
      ctx.drawImage(src, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h);
      const r = jsQR(data.data, w, h, { inversionAttempts: 'attemptBoth' });
      if (r && r.data) return r.data;
    }
    return null;
  }

  async function tick() {
    if (!active) return;
    if (video.readyState >= 2 && video.videoWidth) {
      const s = Math.min(1, 640 / video.videoWidth);
      let text = null;
      try { text = await decode(video, Math.round(video.videoWidth * s), Math.round(video.videoHeight * s)); } catch { /* try again */ }
      if (text) return finish(text);
    }
    if (active) timer = setTimeout(tick, 150);
  }

  $('#scanClose').onclick = closeModal;

  $('#scanFile').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    say('Reading image…');
    try {
      const bmp = await createImageBitmap(file);
      const s = Math.min(1, 1000 / Math.max(bmp.width, bmp.height));
      const text = await decode(bmp, Math.round(bmp.width * s), Math.round(bmp.height * s));
      if (text) finish(text); else say('No QR code was found in that image.');
    } catch {
      say('That image could not be read.');
    }
  };

  if (!detector && typeof jsQR !== 'function') {
    say('The scanner could not load. Check your internet connection and reload the page.');
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    say('Camera access needs a secure page (https or localhost). You can still upload a QR image.');
    return;
  }

  navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
    .then(s => {
      if (!active) { s.getTracks().forEach(t => t.stop()); return; }
      stream = s;
      video.srcObject = s;
      return video.play();
    })
    .then(() => {
      if (!active) return;
      say('Looking for a QR code…');
      tick();
    })
    .catch(err => {
      if (!active) return;
      say(err && err.name === 'NotAllowedError'
        ? 'Camera permission was blocked. Allow camera access in your browser, or upload a QR image.'
        : 'No camera could be started. You can upload a QR image instead.');
    });
}
