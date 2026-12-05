// slowmo.js — efek Special Ability ala GTA V.
// Aktif saat panel Settings terbuka (di belakang panel), hilang saat panel ditutup.
// Dinyalakan lewat smSlowMo(true) / smSlowMo(false), dipanggil oleh settings-panel.js.
// Dimuat otomatis oleh script.js.

(function () {

  // ===== PENGATURAN (nilai bawaan sesuai foto) =====
  const CONFIG = {
    desaturation: 62,     // % warna yang dipudarkan (0 - 100)
    vignette: 50,        // % gelap di tepi layar (0 - 100)
    timeScale: 0.16,      // kecepatan waktu saat slow-mo (0.10 - 0.60)
    sound: true           // efek suara masuk/keluar slow-mo
  };

  const content = document.querySelector('.content');
  if (!content) return;

  // ===== Lapisan efek (dibuat lewat JavaScript, HTML halaman tidak perlu diubah) =====
  function makeLayer(className) {
    const el = document.createElement('div');
    el.className = className;
    document.body.appendChild(el);
    return el;
  }

  // Urutan dari bawah ke atas: grade -> edgeBlur -> vignette
  const grade = makeLayer('sm-grade');     // filter warna untuk SELURUH layar (UI + gambar)
  const edgeBlur = makeLayer('sm-edge-blur');
  const vignette = makeLayer('sm-vignette');

  // ===== Waktu melambat: semua animasi CSS di halaman diperlambat =====
  // Yang tidak ikut diperlambat: sidebar, panel Settings, dan lapisan efek slow-mo.
  let scale = 1;
  let target = 1;
  let rafId = null;
  let timer = null;

  function applyRate(rate) {
    document.getAnimations().forEach(function (a) {
      const t = a.effect && a.effect.target;
      if (!t || !t.closest) return;
      if (t.matches('.content') || t.closest('.sidebar, .overlay, .sp-backdrop, .sm-vignette, .sm-edge-blur, .sm-grade, #load-bar')) return;
      a.playbackRate = rate;
    });
    // video (kalau ada) ikut melambat; batas bawah playbackRate browser sekitar 0.0625
    document.querySelectorAll('video').forEach(function (v) {
      if (v.closest('.sidebar, .sp-backdrop')) return;
      v.playbackRate = Math.max(0.0625, rate);
    });
  }

  function tick() {
    scale += (target - scale) * 0.18;
    if (Math.abs(target - scale) < 0.004) scale = target;
    applyRate(scale);
    rafId = (scale === target) ? null : requestAnimationFrame(tick);
  }

  function setTimeScale(value) {
    target = value;
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  // ===== Suara =====
  let audioCtx = null;

  function playSound(entering) {
    if (!CONFIG.sound) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = audioCtx || new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const t0 = audioCtx.currentTime;
      const from = entering ? 196 : 65;     // masuk: nada turun, keluar: nada naik
      const to = entering ? 65 : 240;
      const dur = entering ? 0.45 : 0.35;

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(from, t0);
      osc.frequency.exponentialRampToValueAtTime(to, t0 + dur * 0.93);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.28, t0 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.15);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.2);
    } catch (e) {
      // diabaikan kalau browser memblokir audio
    }
  }

  // ===== Nyalakan / matikan slow-mo =====
  let active = false;

  function setSlowMo(on) {
    if (on === active) return;
    active = on;

    playSound(on);
    fxSet(on);          // animasi progres 0 <-> 1 (480ms masuk, 420ms keluar) + tampilan lapisan ada di fxFrame

    if (on) {
      showLayers(true);
      content.style.transform = 'scale(1.035)';

      setTimeScale(CONFIG.timeScale);
      clearInterval(timer);
      timer = setInterval(function () { applyRate(scale); }, 120);   // animasi baru ikut melambat
    } else {
      content.style.transform = '';

      setTimeScale(1);
      clearInterval(timer);
      timer = null;
    }
  }

  // ===== Tampilan lapisan sesuai progres p (0 = normal, 1 = penuh) =====
  // Nilainya sama dengan efek contoh: grayscale 62%, kontras +8%, gelap -4%,
  // blur tepi 8px + hitam-putih yang merambat dari tepi ke tengah, vignette menyusut 1.42 -> 1.0.
  function showLayers(show) {
    const d = show ? 'block' : 'none';
    grade.style.display = d;
    edgeBlur.style.display = d;
    vignette.style.display = d;
  }

  function applyVisual(p) {
    const gf = 'grayscale(' + (CONFIG.desaturation * p).toFixed(1) + '%) contrast(' + (100 + 8 * p).toFixed(1) +
               '%) brightness(' + (100 - 4 * p).toFixed(1) + '%)';
    grade.style.webkitBackdropFilter = gf;
    grade.style.backdropFilter = gf;

    edgeBlur.style.opacity = Math.min(1, p * 1.15).toFixed(3);
    edgeBlur.style.setProperty('--sm-in', (68 - 50 * p).toFixed(2) + '%');
    edgeBlur.style.setProperty('--sm-out', (106 - 24 * p).toFixed(2) + '%');

    vignette.style.opacity = ((CONFIG.vignette / 100) * p).toFixed(3);
    vignette.style.transform = 'translate3d(0, 0, 0) scale(' + (1.42 - 0.42 * p).toFixed(4) + ')';
  }

  // ===== Efek gambar (canvas): blur tepi 8px, RGB split, gerak kamera =====
  // Dipasang pada <img data-slowmo> mana saja di halaman. Gambar tanpa atribut itu tidak disentuh.
  // Canvas dibuat di atas gambar saat slow-mo masuk, dan dihapus lagi setelah slow-mo selesai keluar.
  const fx = { p: 0, from: 0, to: 0, t0: null, dur: 480, raf: null, last: 0, clock: 0, items: [] };

  function easeSine(t) { return -(Math.cos(Math.PI * t) - 1) / 2; }

  function makeBuf() { return document.createElement('canvas'); }

  function buildItem(img) {
    if (!img.complete || !img.naturalWidth || !img.parentElement) return null;
    const parent = img.parentElement;
    let madeRelative = false;
    if (getComputedStyle(parent).position === 'static') {
      parent.style.position = 'relative';
      madeRelative = true;
    }
    const canvas = document.createElement('canvas');
    canvas.className = 'sm-img-fx';
    canvas.style.borderRadius = getComputedStyle(img).borderRadius;
    img.insertAdjacentElement('afterend', canvas);
    return {
      img: img, canvas: canvas, parent: parent, madeRelative: madeRelative, ctx: canvas.getContext('2d'),
      blur: makeBuf(), red: makeBuf(), cyan: makeBuf(), work: makeBuf(), rgb: makeBuf(),
      w: 0, h: 0, ok: false
    };
  }

  function destroyItem(it) {
    it.canvas.remove();
    it.img.style.transform = '';
    if (it.madeRelative) it.parent.style.position = '';
  }

  // Siapkan buffer blur/hitam-putih dan kanal merah/biru dari gambar (diulang kalau ukuran berubah)
  function rebuildItem(it, w, h, dpr) {
    it.w = w; it.h = h; it.ok = false;
    try {
      [it.canvas, it.blur, it.red, it.cyan, it.work, it.rgb].forEach(function (c) { c.width = w; c.height = h; });

      const img = it.img;
      const fit = getComputedStyle(img).objectFit;
      const ratio = img.naturalWidth / img.naturalHeight;
      let dw = w, dh = h, dx = 0, dy = 0;
      if (fit === 'cover' || fit === 'contain') {
        const wide = ratio > w / h;
        if ((fit === 'cover') === wide) { dh = h; dw = h * ratio; dx = (w - dw) / 2; }
        else { dw = w; dh = w / ratio; dy = (h - dh) / 2; }
      }

      const b = it.blur.getContext('2d');
      b.clearRect(0, 0, w, h);
      if ('filter' in b) b.filter = 'blur(' + Math.round(8 * dpr) + 'px) grayscale(100%) contrast(106%)';
      b.drawImage(img, dx, dy, dw, dh);
      b.filter = 'none';

      [[it.red, 'rgb(255, 0, 0)'], [it.cyan, 'rgb(0, 89, 255)']].forEach(function (pair) {
        const c = pair[0].getContext('2d');
        c.clearRect(0, 0, w, h);
        c.drawImage(img, dx, dy, dw, dh);
        c.globalCompositeOperation = 'multiply';
        c.fillStyle = pair[1];
        c.fillRect(0, 0, w, h);
        c.globalCompositeOperation = 'source-over';
      });
      it.ok = true;
    } catch (e) {
      it.ok = false;
    }
  }

  function renderItem(it, p, mx, my, br) {
    const img = it.img;
    const cw = img.offsetWidth, ch = img.offsetHeight;
    if (!cw || !ch) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    const w = Math.floor(cw * dpr), h = Math.floor(ch * dpr);
    const cv = it.canvas;
    cv.style.left = img.offsetLeft + 'px';
    cv.style.top = img.offsetTop + 'px';
    cv.style.width = cw + 'px';
    cv.style.height = ch + 'px';
    if (w !== it.w || h !== it.h) rebuildItem(it, w, h, dpr);

    img.style.transform = 'translate3d(' + mx.toFixed(2) + 'px,' + my.toFixed(2) + 'px,0) scale(' + br.toFixed(4) + ')';
    if (!it.ok) return;

    const ctx = it.ctx;
    const cx = w / 2, cy = h / 2, maxR = Math.hypot(cx, cy);
    const sx = mx * dpr, sy = my * dpr;
    ctx.clearRect(0, 0, w, h);

    // A. blur tepi 8px + hitam-putih, merambat dari tepi ke tengah
    const wc = it.work.getContext('2d');
    wc.globalCompositeOperation = 'source-over';
    wc.clearRect(0, 0, w, h);
    wc.save();
    wc.translate(cx + sx, cy + sy);
    wc.scale(br, br);
    wc.drawImage(it.blur, -cx, -cy, w, h);
    wc.restore();

    const inner = maxR * (0.68 - 0.50 * p);
    const outer = maxR * (1.06 - 0.24 * p);
    wc.globalCompositeOperation = 'destination-out';
    const eg = wc.createRadialGradient(cx, cy, Math.max(1, inner), cx, cy, Math.max(inner + 10, outer));
    eg.addColorStop(0, 'rgba(0,0,0,1)');
    eg.addColorStop(0.55, 'rgba(0,0,0,0.55)');
    eg.addColorStop(1, 'rgba(0,0,0,0)');
    wc.fillStyle = eg;
    wc.fillRect(0, 0, w, h);
    wc.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.globalAlpha = Math.min(1, p * 1.15);
    ctx.drawImage(it.work, 0, 0);
    ctx.restore();

    // B. RGB split muncul pelan di tempat, kuat di tepi
    const rf = Math.pow(p, 1.65);
    if (rf > 0.005) {
      const rc = it.rgb.getContext('2d');
      rc.globalCompositeOperation = 'source-over';
      rc.clearRect(0, 0, w, h);
      const split = 0.018 * rf, shift = 9 * rf * dpr;

      rc.globalCompositeOperation = 'lighter';
      rc.save();
      rc.translate(cx + sx - shift, cy + sy - shift * 0.35);
      rc.scale(br * (1 + split), br * (1 + split));
      rc.drawImage(it.red, -cx, -cy, w, h);
      rc.restore();
      rc.save();
      rc.translate(cx + sx + shift, cy + sy + shift * 0.35);
      rc.scale(br * (1 - split * 0.85), br * (1 - split * 0.85));
      rc.drawImage(it.cyan, -cx, -cy, w, h);
      rc.restore();

      rc.globalCompositeOperation = 'destination-out';
      const mg = rc.createRadialGradient(cx, cy, maxR * 0.20, cx, cy, maxR * 0.88);
      mg.addColorStop(0, 'rgba(0,0,0,1)');
      mg.addColorStop(0.55, 'rgba(0,0,0,0.58)');
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      rc.fillStyle = mg;
      rc.fillRect(0, 0, w, h);
      rc.globalCompositeOperation = 'source-over';

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.72 * rf;
      ctx.drawImage(it.rgb, 0, 0);
      ctx.restore();
    }
  }

  function fxFrame(now) {
    const dt = Math.min((now - fx.last) / 1000, 0.1);
    fx.last = now;

    if (fx.t0 !== null) {
      const t = Math.min(1, (now - fx.t0) / fx.dur);
      fx.p = fx.from + (fx.to - fx.from) * easeSine(t);
      if (t >= 1) { fx.p = fx.to; fx.t0 = null; }
    }

    applyVisual(fx.p);

    fx.clock += dt * scale;                       // gerakan kamera ikut melambat
    const p = fx.p;
    const mx = Math.sin(fx.clock * 1.8) * 10 * p;
    const my = Math.cos(fx.clock * 1.4) * 7 * p;
    const br = 1 + (0.02 + Math.sin(fx.clock * 1.2) * 0.012) * p;

    fx.items.forEach(function (it) { renderItem(it, p, mx, my, br); });

    if (fx.t0 === null && fx.p === 0) {           // sudah kembali normal: bersihkan semuanya
      fx.items.forEach(destroyItem);
      fx.items = [];
      showLayers(false);
      fx.raf = null;
      return;
    }
    fx.raf = requestAnimationFrame(fxFrame);
  }

  function fxSet(on) {
    fx.from = fx.p;
    fx.to = on ? 1 : 0;
    fx.t0 = performance.now();
    fx.dur = on ? 480 : 420;
    if (on && !fx.items.length) {
      fx.items = Array.from(document.querySelectorAll('img[data-slowmo]')).map(buildItem).filter(Boolean);
    }
    if (!fx.raf) {
      fx.last = performance.now();
      fx.raf = requestAnimationFrame(fxFrame);
    }
  }

  // Dipanggil dari kode lain, misalnya settings-panel.js: smSlowMo(true) / smSlowMo(false)
  window.smSlowMo = setSlowMo;

})();
