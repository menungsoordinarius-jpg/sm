// style/touch/efek-2.js — Efek 2 - Bintang & Cincin
// Mendaftar sendiri ke window.smTouchEffects. Dijalankan oleh style/touch-effect.js.
(function () {
  window.smTouchEffects = window.smTouchEffects || {};
  window.smTouchEffects['efek-2'] = {
    name: 'Efek 2 - Bintang & Cincin',
    create: function (canvas, opts) {
      opts = opts || {};
      const preview = !!opts.preview;
      const target = opts.target || window;
      const cleanups = [];
      let raf = 0;
      let rect = { left: 0, top: 0 };
      function on(el, type, fn, opt) {
        el.addEventListener(type, fn, opt);
        cleanups.push(function () { el.removeEventListener(type, fn, opt); });
      }
      function skip(e) { return !!(opts.ignore && opts.ignore(e)); }


    const ctx = canvas.getContext('2d');

    let width, height;
    function resize() {
      rect = canvas.getBoundingClientRect();
        width = canvas.width = (preview ? canvas.clientWidth : window.innerWidth);
      height = canvas.height = (preview ? canvas.clientHeight : window.innerHeight);
    }
    on(window, 'resize', resize);
    resize();

    // Penyimpanan objek efek aktif
    const tapEffects = [];
    const sparkles = [];
    let trailPoints = [];
    let isPointerDown = false;

    // Palet warna bintang (putih, emas, hijau pastel, biru pastel, pink)
    const starColors = ['#ffffff', '#fff3b0', '#a8ff78', '#89f7fe', '#ff9a9e', '#fbc2eb'];

// === SECTION: PRE-RENDERED STAR SPRITE CACHE (ANTI-LAG 60FPS) ===
const starSpriteCache = {};

function getStarSprite(color) {
  if (starSpriteCache[color]) return starSpriteCache[color];

  const spriteSize = 128;
  const half = spriteSize / 2;
  const offCanvas = document.createElement('canvas');
  offCanvas.width = spriteSize;
  offCanvas.height = spriteSize;
  const octx = offCanvas.getContext('2d');

  octx.translate(half, half);

  // 1. Pancaran cahaya luas dari tengah ke arah luar (radial gradient, tanpa ctx.filter)
  const rayGrad = octx.createRadialGradient(0, 0, 0, 0, 0, half * 0.95);
  rayGrad.addColorStop(0.00, 'rgba(255, 255, 255, 1)');
  rayGrad.addColorStop(0.18, 'rgba(255, 255, 255, 0.85)');
  rayGrad.addColorStop(0.45, 'rgba(235, 252, 255, 0.35)');
  rayGrad.addColorStop(0.75, 'rgba(210, 248, 255, 0.08)');
  rayGrad.addColorStop(1.00, 'rgba(210, 248, 255, 0)');

  octx.fillStyle = rayGrad;
  octx.beginPath();
  octx.arc(0, 0, half * 0.95, 0, Math.PI * 2);
  octx.fill();

  // 2. Badan bintang 4-sudut + glow (dirender sekali saja ke cache)
  const outerR = half * 0.62;
  const innerR = outerR * 0.25;
  octx.save();
  octx.shadowBlur = 16;
  octx.shadowColor = color;
  octx.fillStyle = color;

  octx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 4;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) octx.moveTo(px, py);
    else octx.lineTo(px, py);
  }
  octx.closePath();
  octx.fill();
  octx.restore();

  // 3. Inti cahaya terang di bagian tengah bintang
  const coreGrad = octx.createRadialGradient(0, 0, 0, 0, 0, outerR * 0.45);
  coreGrad.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
  coreGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.85)');
  coreGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');

  octx.fillStyle = coreGrad;
  octx.beginPath();
  octx.arc(0, 0, outerR * 0.45, 0, Math.PI * 2);
  octx.fill();

  starSpriteCache[color] = offCanvas;
  return offCanvas;
}

function drawFourPointStar(ctx, x, y, outerRadius, innerRadius, color, alpha, rotation = 0) {
  if (alpha <= 0 || outerRadius <= 0) return;
  const sprite = getStarSprite(color);
  // Skala menyesuaikan proporsi badan bintang di dalam sprite (0.62 dari setengah kanvas)
  const drawSize = (outerRadius / 0.62) * 2;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
  ctx.restore();
}
// === END SECTION: PRE-RENDERED STAR SPRITE CACHE ===



    // Kelas untuk partikel bintang kecil (muncul di sekitar lingkaran maupun jejak geser)
    class Sparkle {
      constructor(x, y, options = {}) {
        this.x = x;
        this.y = y;
        this.vx = options.vx ?? (Math.random() - 0.5) * 0.8;
        this.vy = options.vy ?? (Math.random() - 0.5) * 0.8 - 0.3; // Sedikit melayang ke atas
        this.maxSize = options.size ?? (Math.random() * 6 + 4);
        this.size = 0;
        this.color = options.color ?? starColors[Math.floor(Math.random() * starColors.length)];
        this.life = 0;
        this.maxLife = options.maxLife ?? (Math.random() * 25 + 25);
        this.rotation = Math.random() * Math.PI;
        this.rotSpeed = (Math.random() - 0.5) * 0.05;
        this.delay = options.delay ?? 0; // Jeda muncul agar terasa organik
      }

      update() {
        if (this.delay > 0) {
          this.delay--;
          return true;
        }
        this.life++;
        this.x += this.vx;
        this.y += this.vy;
        this.rotation += this.rotSpeed;

        const progress = this.life / this.maxLife;
        // Animasi membesar cepat lalu mengecil perlahan
        if (progress < 0.25) {
          this.size = this.maxSize * (progress / 0.25);
        } else {
          this.size = this.maxSize * (1 - (progress - 0.25) / 0.75);
        }

        return this.life < this.maxLife;
      }

      draw(ctx) {
        if (this.delay > 0) return;
        const progress = this.life / this.maxLife;
        const alpha = progress < 0.2 ? progress / 0.2 : 1 - (progress - 0.2) / 0.8;
        drawFourPointStar(ctx, this.x, this.y, this.size, this.size * 0.26, this.color, alpha, this.rotation);
      }
    }
// === SECTION: TAP 7-FRAME SPEED & TIMING CONFIG ===
const TAP_TIMING = {
  totalFrames: 20,      // Kecepatan total 1 tap (makin kecil = makin ngebut, misal 28; makin besar = makin lambat, misal 65)
  tealEnd: 0.30,        // Batas akhir Frame 1-2 (lingkaran toska mengecil ke dalam)
  ringStart: 0.30,      // Awal Frame 3 (cincin pelangi mulai muncul)
  ringEnd: 0.78,        // Batas akhir Frame 6 (cincin pelangi menghilang, masuk ke Frame 7)
  starSpawnAt: 0.42,    // Kapan bintang tepi mulai muncul (Frame 4-5)
  starTailLife: 32      // Lama bintang tetap bertahan di Frame 7 setelah cincin hilang (makin besar = makin lama)
};
const MAX_SPARKLES = 90; // Batas partikel aktif agar tetap mulus walau di-spam cepat

const RING_BLUR = {
  filterPx: 3.5,        // [BLUR TEPI CINCIN] Makin besar, makin ngeblur; 0 = tanpa filter blur
  shadowBlur: 18,       // [PENDAR CAHAYA SEKITAR CINCIN] Makin besar, pendaran makin menyebar
  innerWhite: true      // Garis tipis putih di dalam cincin (gaya pertama)
};

// Cincin pelangi digambar SEKALI ke cache (blur + glow tanpa beban per frame)
const RING_BASE_R = 56;
let ringSprite = null;

function getRingSprite() {
  if (ringSprite) return ringSprite;

  const size = 256, c = size / 2;
  const off = document.createElement('canvas');
  off.width = off.height = size;
  const o = off.getContext('2d');
  const hasFilter = 'filter' in o;

  let stroke = '#fbc2eb';
  if (typeof o.createConicGradient === 'function') {
    const g = o.createConicGradient(0, c, c);
    g.addColorStop(0.00, '#ff9a9e');
    g.addColorStop(0.25, '#fad0c4');
    g.addColorStop(0.50, '#a1c4fd');
    g.addColorStop(0.75, '#d4fc79');
    g.addColorStop(1.00, '#ff9a9e');
    stroke = g;
  }

  function lapis(lebar, blur, alpha) {
    o.save();
    o.globalAlpha = alpha;
    if (hasFilter) o.filter = `blur(${blur}px)`;
    else { o.shadowBlur = blur * 2; o.shadowColor = '#fbc2eb'; }
    o.beginPath();
    o.arc(c, c, RING_BASE_R, 0, Math.PI * 2);
    o.lineWidth = lebar;
    o.strokeStyle = stroke;
    o.stroke();
    o.restore();
  }

  lapis(22, 12, 0.55);  // [A] aura glow luas (naikkan blur 12 → 16 = makin menyebar)
  lapis(10, 5, 0.95);   // [B] badan cincin yang lembut
  lapis(2.5, 1.5, 0.65); // [C] garis putih tipis di tengah

  ringSprite = off;
  return off;
}


    // === SECTION: SPAWN RING STARS & TapEffect ===
    function spawnRingStars(centerX, centerY, ringRadius) {
      const loadRatio = sparkles.length / MAX_SPARKLES;
      if (loadRatio >= 1) return;

      const baseCount = Math.floor(Math.random() * 3) + 4;
      const starCount = loadRatio > 0.65 ? Math.max(1, Math.floor(baseCount * 0.4)) : baseCount;

      for (let i = 0; i < starCount; i++) {
        if (sparkles.length >= MAX_SPARKLES) break;

        const randomAngle = Math.random() * Math.PI * 2;
        const distOffset = (Math.random() - 0.35) * 14;
        const dist = Math.max(10, ringRadius + distOffset);

        const sx = centerX + Math.cos(randomAngle) * dist;
        const sy = centerY + Math.sin(randomAngle) * dist;

        sparkles.push(new Sparkle(sx, sy, {
          size: Math.random() * 6.5 + 5.5,
          color: Math.random() > 0.3 ? '#ffffff' : '#f2ffff',
          vx: Math.cos(randomAngle) * 0.25,
          vy: Math.sin(randomAngle) * 0.25 - 0.18,
          maxLife: Math.random() * 22 + TAP_TIMING.starTailLife,
          delay: Math.floor(Math.random() * 4)
        }));
      }
    }

    class TapEffect {
      constructor(x, y) {
        this.x = x;
        this.y = y;
        this.life = 0;
        this.maxLife = TAP_TIMING.totalFrames;

        this.startTealRadius = 46;
        this.endTealRadius = 18;

        this.startRingRadius = 22;
        this.endRingRadius = 56;

        this.ringStarsSpawned = false;
      }

      update() {
        this.life++;
        const progress = this.life / this.maxLife;
        const ringDuration = TAP_TIMING.ringEnd - TAP_TIMING.ringStart;

        if (!this.ringStarsSpawned && progress >= TAP_TIMING.starSpawnAt) {
          this.ringStarsSpawned = true;
          const ringT = Math.min(1, Math.max(0, (progress - TAP_TIMING.ringStart) / ringDuration));
          const currentRingR = this.startRingRadius + (this.endRingRadius - this.startRingRadius) * ringT;
          spawnRingStars(this.x, this.y, currentRingR);
        }

        return this.life < this.maxLife;
      }

      draw(ctx) {
        const progress = this.life / this.maxLife;
        ctx.save();

        // Frame 1 - 2: Lingkaran toska + bintang tengah mengecil
        if (progress < TAP_TIMING.tealEnd) {
          const t = progress / TAP_TIMING.tealEnd;
          const easeIn = t * t;
          const tealRadius = this.startTealRadius + (this.endTealRadius - this.startTealRadius) * easeIn;
          const alpha = 1 - t * 0.35;

          ctx.beginPath();
          ctx.arc(this.x, this.y, tealRadius, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(112, 194, 188, ${0.55 * alpha})`;
          ctx.shadowBlur = 16;
          ctx.shadowColor = `rgba(165, 245, 240, ${0.85 * alpha})`;
          ctx.fill();

          ctx.lineWidth = 3.2 * (1 - t * 0.3);
          ctx.strokeStyle = `rgba(215, 252, 250, ${0.9 * alpha})`;
          ctx.stroke();

          const centerStarSize = 24 * (1 - t * 0.78);
          drawFourPointStar(
            ctx,
            this.x,
            this.y,
            centerStarSize,
            centerStarSize * 0.25,
            '#e8ffff',
            1 - t * 0.4
          );
        }

        // Frame 3 - 6: Cincin pelangi mengembang & memudar
        if (progress >= TAP_TIMING.ringStart && progress <= TAP_TIMING.ringEnd) {
          const ringDuration = TAP_TIMING.ringEnd - TAP_TIMING.ringStart;
          const t = (progress - TAP_TIMING.ringStart) / ringDuration;
          const easeOut = 1 - Math.pow(1 - t, 2.2);
          const ringRadius = this.startRingRadius + (this.endRingRadius - this.startRingRadius) * easeOut;

          if (t < 0.35) {
            const dotAlpha = 1 - t / 0.35;
            drawFourPointStar(ctx, this.x, this.y, 6 * dotAlpha, 1.5 * dotAlpha, '#ffffff', dotAlpha * 0.9);
          }

          const ringAlpha = (1 - t) * 0.9;
          if (ringAlpha > 0.01) {
  const sprite = getRingSprite();
  const d = 256 * (ringRadius / RING_BASE_R);

  ctx.save();
  ctx.globalAlpha = ringAlpha;
  ctx.translate(this.x, this.y);
  ctx.rotate(t * 1.4);
  ctx.drawImage(sprite, -d / 2, -d / 2, d, d);
  ctx.restore();
}
        }

        // Frame 7: Cincin sudah hilang, bintang di sparkles tetap berpendar sebentar
        ctx.restore();
      }
    }
    // === END SECTION: SPAWN RING STARS & TapEffect ===


    // Event Listener Pointer (Mendukung Mouse & Touch secara bersamaan)
    function handlePointerDown(e) {
      rect = canvas.getBoundingClientRect();   // posisi kanvas diperbarui tiap sentuhan
      if (skip(e)) return;
      isPointerDown = true;
      const x = (e.clientX - rect.left);
      const y = (e.clientY - rect.top);

      // Memicu efek lingkaran + bintang acak
      tapEffects.push(new TapEffect(x, y));

      // Memulai titik jejak geser baru
      trailPoints = [{ x, y, time: performance.now() }];
    }

    function handlePointerMove(e) {
      if (e.pointerType === 'touch') return;   // sentuhan ditangani touchmove
      if (!isPointerDown) return;
      const x = (e.clientX - rect.left);
      const y = (e.clientY - rect.top);
      const now = performance.now();

      const lastPoint = trailPoints[trailPoints.length - 1];
      const dist = lastPoint ? Math.hypot(x - lastPoint.x, y - lastPoint.y) : 0;

      trailPoints.push({ x, y, time: now });

      // Memunculkan bintang-bintang kecil warna-warni di sepanjang jejak geser
      if (dist > 4 && Math.random() < 0.55) {
        sparkles.push(new Sparkle(
          x + (Math.random() - 0.5) * 18,
          y + (Math.random() - 0.5) * 18,
          {
            size: Math.random() * 5 + 3.5,
            maxLife: Math.random() * 25 + 20
          }
        ));
      }
    }

    function handlePointerUp() {
      isPointerDown = false;
    }

    on(target, 'pointerdown', handlePointerDown);
    on(target, 'pointermove', handlePointerMove);
    on(window, 'pointerup', handlePointerUp);
    on(window, 'pointercancel', function (e) { if (e.pointerType !== 'touch') handlePointerUp(); });

    // Sentuhan: touchmove tetap jalan walau browser sedang menggulung halaman
    on(window, 'touchmove', function (ev) {
      const t = ev.touches[0];
      if (t && isPointerDown) handlePointerMove({ clientX: t.clientX, clientY: t.clientY });
    }, { passive: true });
    on(window, 'touchend', handlePointerUp);
    on(window, 'touchcancel', handlePointerUp);

    // === SECTION: SWIPE TRAIL (EFEK JEJAK GESER) ===
    function drawSwipeTrail() {
      const now = performance.now();
      const maxAge = 320; // [1] Durasi jejak bertahan dalam milidetik (makin kecil = makin cepat hilang)

      // Hapus titik jejak yang sudah kedaluwarsa
      trailPoints = trailPoints.filter(p => now - p.time < maxAge);

      if (trailPoints.length < 2) return;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let i = 1; i < trailPoints.length; i++) {
        const p1 = trailPoints[i - 1];
        const p2 = trailPoints[i];
        const ageRatio = 1 - (now - p2.time) / maxAge;
        const lengthRatio = i / trailPoints.length;
        const taper = Math.sin(lengthRatio * Math.PI) * ageRatio;

        if (taper <= 0.02) continue;

        // [2] Lapisan luar bercahaya (Pink - Ungu - Emas)
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineWidth = 15 * taper; // Ketebalan garis luar jejak
        ctx.strokeStyle = lengthRatio > 0.7
          ? `rgba(255, 235, 180, ${taper * 0.85})` // Warna ujung depan (keemasan)
          : `rgba(235, 130, 230, ${taper * 0.8})`; // Warna tengah hingga ekor (pink-ungu)
        ctx.shadowBlur = 12;
        ctx.shadowColor = '#f082e6';
        ctx.stroke();

        // [3] Inti garis putih terang di bagian tengah
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineWidth = 2.5 * taper; // Ketebalan inti garis putih
        ctx.strokeStyle = `rgba(255, 255, 255, ${taper * 0.95})`;
        ctx.stroke();
      }

      // [4] Bintang kecil di ujung paling depan jari/kursor saat menggeser
      if (isPointerDown && trailPoints.length > 0) {
        const head = trailPoints[trailPoints.length - 1];
        drawFourPointStar(ctx, head.x, head.y, 9, 2.5, '#fff8dc', 0.95);
      }

      ctx.restore();
    }
    // === END SECTION: SWIPE TRAIL ===

    // Loop animasi utama (60fps)
    function animate() {
      ctx.clearRect(0, 0, width, height);

      // Update & gambar efek sentuhan lingkaran
      for (let i = tapEffects.length - 1; i >= 0; i--) {
        if (!tapEffects[i].update()) {
          tapEffects.splice(i, 1);
        } else {
          tapEffects[i].draw(ctx);
        }
      }

      // Gambar jejak garis geser
      drawSwipeTrail();

      // Update & gambar semua partikel bintang
      for (let i = sparkles.length - 1; i >= 0; i--) {
        if (!sparkles[i].update()) {
          sparkles.splice(i, 1);
        } else {
          sparkles[i].draw(ctx);
        }
      }

      raf = requestAnimationFrame(animate);
    }

    animate();
  

      return {
        destroy: function () {
          cancelAnimationFrame(raf);
          cleanups.forEach(function (f) { f(); });
        }
      };
    }
  };
})();
