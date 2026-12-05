// style/touch/efek-1.js — Efek 1 - Segitiga Biru
// Mendaftar sendiri ke window.smTouchEffects. Dijalankan oleh style/touch-effect.js.
(function () {
  window.smTouchEffects = window.smTouchEffects || {};
  window.smTouchEffects['efek-1'] = {
    name: 'Efek 1 - Segitiga Biru',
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


      
      const ctx = canvas.getContext('2d', { alpha: true });

      let width, height;
      function resize() {
        rect = canvas.getBoundingClientRect();
        width = canvas.width = (preview ? canvas.clientWidth : window.innerWidth);
        height = canvas.height = (preview ? canvas.clientHeight : window.innerHeight);
      }
      on(window, 'resize', resize);
      resize();

      const SQRT3_2 = Math.sqrt(3) / 2;
      const TRI_ANGLES = [
        -Math.PI / 2,
        (2 * Math.PI) / 3 - Math.PI / 2,
        (4 * Math.PI) / 3 - Math.PI / 2
      ];

      let tiles = [];
      let particles = [];
      let tapEffects = [];
      let completedTrails = [];
      const activePointers = new Map();
      let tapCounter = 0;

      const MAX_PARTICLES = 95;
      const MAX_TILES = 75;

      function traceTriangle(ctx, cx, cy, radius, rotation, scale = 1) {
        const r = radius * scale;
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = TRI_ANGLES[i] + rotation;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      }

      class GridTile {
        constructor(cx, cy, size, isUp, delay, maxAlpha, auraStrength = 1) {
          this.cx = cx;
          this.cy = cy;
          this.size = size;
          this.h = size * SQRT3_2;
          this.isUp = isUp;
          this.delay = delay;
          this.maxAlpha = maxAlpha;
          this.alpha = 0;
          this.phase = delay > 0 ? 0 : 1;
          this.auraStrength = Math.max(0, Math.min(1, auraStrength));
          this.blinkPhase = Math.random() * Math.PI * 2;
        }

        update() {
          if (this.phase === 0) {
            this.delay--;
            if (this.delay <= 0) this.phase = 1;
          } else if (this.phase === 1) {
            this.alpha += 0.22;
            if (this.alpha >= this.maxAlpha) {
              this.alpha = this.maxAlpha;
              this.phase = 2;
            }
          } else if (this.phase === 2) {
            this.alpha -= 0.045;
            if (this.alpha <= 0) {
              this.alpha = 0;
              this.phase = 3;
            }
          }
          if (this.phase > 0 && this.phase < 3) {
            this.blinkPhase += 0.35;
          }
        }

        drawTileShape(ctx, scaleFactor) {
          const s = this.size * scaleFactor;
          const h = s * SQRT3_2;
          const halfS = s * 0.5;
          const h23 = h * 0.6667;
          const h13 = h * 0.3333;

          ctx.beginPath();
          if (this.isUp) {
            ctx.moveTo(this.cx, this.cy - h23);
            ctx.lineTo(this.cx + halfS, this.cy + h13);
            ctx.lineTo(this.cx - halfS, this.cy + h13);
          } else {
            ctx.moveTo(this.cx, this.cy + h23);
            ctx.lineTo(this.cx + halfS, this.cy - h13);
            ctx.lineTo(this.cx - halfS, this.cy - h13);
          }
          ctx.closePath();
        }

        draw(ctx) {
          if (this.alpha <= 0.01) return;

          const isBrightPulse = Math.sin(this.blinkPhase) > 0.25;
          const effectiveAura = this.auraStrength * (this.alpha / Math.max(0.01, this.maxAlpha));

          if (effectiveAura > 0.03) {
            this.drawTileShape(ctx, 1.36);
            ctx.fillStyle = `rgba(30, 144, 255, ${effectiveAura * 0.16})`;
            ctx.fill();

            this.drawTileShape(ctx, 1.16);
            ctx.fillStyle = `rgba(56, 189, 248, ${effectiveAura * 0.26})`;
            ctx.fill();
          }

          this.drawTileShape(ctx, 1.0);
          ctx.fillStyle = isBrightPulse
            ? `rgba(186, 230, 253, ${this.alpha * (0.3 + this.auraStrength * 0.3)})`
            : `rgba(37, 137, 245, ${this.alpha * 0.28})`;
          ctx.fill();

          ctx.strokeStyle = isBrightPulse
            ? `rgba(240, 249, 255, ${this.alpha * 0.9})`
            : `rgba(125, 211, 252, ${this.alpha * 0.7})`;
          ctx.lineWidth = isBrightPulse ? 1.3 : 0.95;
          ctx.stroke();
        }
      }

      class TriangleParticle {
        constructor(x, y, isSwipe, auraStrength = 1, customAngle = null, customSpeed = null) {
          this.x = x;
          this.y = y;
          const angle = customAngle !== null ? customAngle : Math.random() * Math.PI * 2;
          const speed = customSpeed !== null
            ? customSpeed
            : (isSwipe ? (Math.random() * 1.4 + 0.35) : (Math.random() * 2.0 + 0.5));

          this.vx = Math.cos(angle) * speed;
          this.vy = Math.sin(angle) * speed;

          this.radius = isSwipe ? (Math.random() * 4.8 + 3.2) : (Math.random() * 5.8 + 3.6);
          this.rot = Math.random() * Math.PI * 2;
          this.vRot = (Math.random() - 0.5) * 0.12;

          this.life = 1.0;
          this.decay = isSwipe ? 0.032 : 0.025;
          this.scale = 1.0;
          this.blinkSpeed = 0.48 + Math.random() * 0.25;
          this.blinkTimer = Math.random() * Math.PI;

          this.isWhite = Math.random() > 0.38;
          this.auraStrength = Math.max(0, Math.min(1, auraStrength));
        }

        update() {
          this.x += this.vx;
          this.y += this.vy;
          this.vx *= 0.93;
          this.vy *= 0.93;
          this.rot += this.vRot;
          this.life -= this.decay;
          this.blinkTimer += this.blinkSpeed;

          if (this.life < 0.35) {
            this.scale = Math.max(0, this.life / 0.35);
          } else {
            this.scale = 1.0;
          }
        }

        draw(ctx) {
          if (this.life <= 0.01 || this.scale <= 0.01) return;

          const isBright = Math.sin(this.blinkTimer) > 0;
          const fadeAlpha = Math.min(1, this.life * 1.45);

          if (this.auraStrength > 0.05) {
            traceTriangle(ctx, this.x, this.y, this.radius * 1.32, this.rot, this.scale);
            ctx.fillStyle = `rgba(56, 189, 248, ${fadeAlpha * this.auraStrength * 0.24})`;
            ctx.fill();
          }

          traceTriangle(ctx, this.x, this.y, this.radius, this.rot, this.scale);

          if (this.isWhite) {
            ctx.fillStyle = isBright
              ? `rgba(255, 255, 255, ${fadeAlpha})`
              : `rgba(147, 210, 255, ${fadeAlpha * 0.85})`;
          } else {
            ctx.fillStyle = isBright
              ? `rgba(186, 230, 253, ${fadeAlpha})`
              : `rgba(56, 165, 255, ${fadeAlpha * 0.85})`;
          }
          ctx.fill();
        }
      }

      // Lingkaran Blue Archive dengan 2 Versi Sesuai Video Terbaru:
      // - Variant 0 (00:00.5 - 00:01.7): Lingkaran biru solid -> 2 busur berseberangan yang terkikis memendek
      // - Variant 1 (00:03.3 - 00:04.2): Lingkaran biru solid -> busur besar seperti huruf C yang menyusut ke bawah lalu terbelah jadi 2 busur kecil sebelum hilang
      class BlueArchiveCircleTap {
        constructor(x, y, variant) {
          this.x = x;
          this.y = y;
          this.variant = variant; // 0 atau 1

          this.radius = 27;
          this.maxRadius = 33;

          this.age = 0; // 0.0 -> 1.0
          this.speed = 0.025;
          this.rotOffset = 0;

          this.blinkTimer = 0;
          this.fadeAlpha = 1.0;
          this.coreDiscAlpha = 0.92;
          this.remainingRatio = 1.0;

          // 4 segitiga kecil menempel di garis lingkaran seperti di video
          this.rimTriangles = [];
          const baseAngles = variant === 0
            ? [-Math.PI * 0.82, Math.PI * 0.88, Math.PI * 0.55, -Math.PI * 0.12]
            : [-Math.PI * 0.72, -Math.PI * 0.15, Math.PI * 0.52, Math.PI * 0.95];

          for (let i = 0; i < baseAngles.length; i++) {
            this.rimTriangles.push({
              angle: baseAngles[i],
              radialDrift: (Math.random() - 0.4) * 5,
              angDrift: (Math.random() - 0.5) * 0.35,
              size: 5.0 + (i % 2) * 1.2,
              rot: baseAngles[i] + Math.PI * 0.5,
              isWhite: i < 2
            });
          }
        }

        update() {
          this.age += this.speed;
          this.radius += (this.maxRadius - this.radius) * 0.24;
          this.rotOffset += this.variant === 0 ? 0.014 : -0.012;

          // Lingkaran biru solid di tengah cepat memudar di awal (seperti frame 00:00.5 -> 00:00.8)
          if (this.age < 0.16) {
            this.coreDiscAlpha = 0.92;
          } else {
            this.coreDiscAlpha = Math.max(0, 0.92 * (1 - (this.age - 0.16) / 0.24));
          }

          // Berkelap-kelip di fase tengah
          if (this.age >= 0.18 && this.age <= 0.75) {
            this.blinkTimer += 0.72;
          }

          // Hitung sisa panjang busur (1.0 -> 0.0)
          if (this.age > 0.22) {
            this.remainingRatio = Math.max(0, 1 - (this.age - 0.22) / 0.78);
          } else {
            this.remainingRatio = 1.0;
          }

          // Saat busur tersisa <= 30%, mulai memudar hingga hilang
          if (this.remainingRatio <= 0.30) {
            this.fadeAlpha = Math.max(0, this.remainingRatio / 0.30);
          } else {
            this.fadeAlpha = 1.0;
          }
        }

        drawArc(ctx, startAngle, endAngle, alpha, isBrightFlash) {
          // Aura cyan lembut di sepanjang busur
          ctx.beginPath();
          ctx.arc(0, 0, this.radius, startAngle, endAngle);
          ctx.strokeStyle = `rgba(56, 189, 248, ${alpha * 0.58})`;
          ctx.lineWidth = 6.0;
          ctx.stroke();

          // Garis inti putih-biru terang
          ctx.beginPath();
          ctx.arc(0, 0, this.radius, startAngle, endAngle);
          ctx.strokeStyle = isBrightFlash
            ? `rgba(255, 255, 255, ${alpha})`
            : `rgba(224, 247, 255, ${alpha})`;
          ctx.lineWidth = isBrightFlash ? 2.8 : 2.2;
          ctx.stroke();
        }

        draw(ctx) {
          if (this.fadeAlpha <= 0.01 || this.remainingRatio <= 0.005 || this.age >= 1.0) return;

          const entryBrightness = this.age < 0.16
            ? 0.35 + (this.age / 0.16) * 0.65
            : 1.0;

          const isBlinking = this.age >= 0.18 && this.age <= 0.75;
          const blinkWave = isBlinking ? (0.72 + 0.28 * Math.sin(this.blinkTimer)) : 1.0;
          const alpha = entryBrightness * blinkWave * this.fadeAlpha;
          const isBrightFlash = isBlinking && Math.sin(this.blinkTimer) > 0.15;

          ctx.save();
          ctx.translate(this.x, this.y);
          ctx.lineCap = 'round';

          // 1. Isi lingkaran biru solid di awal sentuhan (frame 00:00.5 & 00:03.3)
          if (this.coreDiscAlpha > 0.01) {
            ctx.beginPath();
            ctx.arc(0, 0, this.radius * 0.94, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(82, 152, 255, ${this.coreDiscAlpha * entryBrightness})`;
            ctx.fill();

            // Kilau lengkung putih terang di tepi atas-kanan saat awal muncul
            ctx.beginPath();
            ctx.arc(0, 0, this.radius, -Math.PI * 0.38, -Math.PI * 0.02);
            ctx.strokeStyle = `rgba(255, 255, 255, ${this.coreDiscAlpha})`;
            ctx.lineWidth = 2.6;
            ctx.stroke();
          }

          // 2. Pengikisan cincin sesuai 2 variasi di video
          if (this.remainingRatio >= 0.99) {
            this.drawArc(ctx, 0, Math.PI * 2, alpha, isBrightFlash);
          } else if (this.variant === 0) {
            // VERSI 1 (00:00.8 - 00:01.7): Dua busur simetris berseberangan yang terkikis memendek
            const span = Math.PI * 0.96 * this.remainingRatio;
            const center1 = -Math.PI * 0.35 + this.rotOffset;
            const center2 = center1 + Math.PI;

            this.drawArc(ctx, center1 - span * 0.5, center1 + span * 0.5, alpha, isBrightFlash);
            this.drawArc(ctx, center2 - span * 0.5, center2 + span * 0.5, alpha, isBrightFlash);
          } else {
            // VERSI 2 (00:03.6 - 00:04.2):
            // Awalnya terbuka 1 celah di kanan-atas (membentuk huruf C) menyusut ke bawah,
            // lalu saat remainingRatio < 0.42 terputus di bawah menjadi 2 potongan busur kecil
            const bottomCenter = Math.PI * 0.52 + this.rotOffset;
            if (this.remainingRatio > 0.42) {
              const cSpan = Math.PI * 1.92 * this.remainingRatio;
              this.drawArc(
                ctx,
                bottomCenter - cSpan * 0.5,
                bottomCenter + cSpan * 0.5,
                alpha,
                isBrightFlash
              );
            } else {
              // Terputus di titik bawah menjadi 2 potongan busur kecil yang terus memendek
              const subRatio = this.remainingRatio / 0.42;
              const gapHalf = 0.14 + (1 - subRatio) * 0.12;
              const subSpan = Math.max(0.03, 0.55 * subRatio);

              // Potongan bawah-kiri
              this.drawArc(
                ctx,
                bottomCenter + gapHalf,
                bottomCenter + gapHalf + subSpan,
                alpha,
                isBrightFlash
              );
              // Potongan bawah-kanan
              this.drawArc(
                ctx,
                bottomCenter - gapHalf - subSpan,
                bottomCenter - gapHalf,
                alpha,
                isBrightFlash
              );
            }
          }

          // 3. Segitiga-segitiga kecil di garis lingkaran (berkelap-kelip & mengecil di akhir)
          const triScale = this.remainingRatio <= 0.35
            ? Math.max(0, this.remainingRatio / 0.35)
            : 1.0;

          if (triScale > 0.05) {
            for (let t of this.rimTriangles) {
              const curAngle = t.angle + this.rotOffset + t.angDrift * this.age;
              const curR = this.radius + t.radialDrift * this.age;
              const tx = Math.cos(curAngle) * curR;
              const ty = Math.sin(curAngle) * curR;

              traceTriangle(ctx, tx, ty, t.size, t.rot + this.rotOffset, triScale);
              ctx.fillStyle = (t.isWhite || isBrightFlash)
                ? `rgba(255, 255, 255, ${alpha * 0.95})`
                : `rgba(125, 211, 252, ${alpha * 0.88})`;
              ctx.fill();
            }
          }

          ctx.restore();
        }
      }

      function spawnTileCluster(x, y, radiusLimit, chance) {
        if (tiles.length >= MAX_TILES) return;
        const tileSize = 16;
        const h = tileSize * SQRT3_2;

        for (let row = -2; row <= 2; row++) {
          for (let col = -3; col <= 3; col++) {
            if (Math.random() > chance) continue;
            const isUp = (row + col) % 2 === 0;
            const ox = col * (tileSize * 0.5);
            const oy = row * h + (isUp ? h / 6 : -h / 6);
            const dist = Math.hypot(ox, oy);

            if (dist <= radiusLimit && tiles.length < MAX_TILES) {
              const delay = Math.floor(dist / 8);
              const maxAlpha = Math.max(0.25, 0.85 - dist / (radiusLimit + 12));
              const normalizedDist = Math.min(1, dist / radiusLimit);
              const auraStrength = Math.pow(1 - normalizedDist, 1.5);

              tiles.push(
                new GridTile(x + ox, y + oy, tileSize - 1.5, isUp, delay, maxAlpha, auraStrength)
              );
            }
          }
        }
      }

      function spawnTapBurst(x, y) {
        // Bergantian memunculkan Versi 1 dan Versi 2 lingkaran Blue Archive
        const variant = tapCounter % 2;
        tapCounter++;

        tapEffects.push(new BlueArchiveCircleTap(x, y, variant));
        spawnTileCluster(x, y, 40, 0.45);

        const count = 5;
        for (let i = 0; i < count; i++) {
          if (particles.length < MAX_PARTICLES) {
            const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
            const auraStrength = 1 - (i / count) * 0.8;
            particles.push(new TriangleParticle(
              x + Math.cos(angle) * 24,
              y + Math.sin(angle) * 24,
              false,
              auraStrength,
              angle,
              0.65 + Math.random() * 0.7
            ));
          }
        }
      }

      function isInteractive(target) {
        return target && target.closest('button, a, input, select, textarea, [role="button"]');
      }

      let touchId = null;
      on(target, 'pointerdown', (e) => {
        rect = canvas.getBoundingClientRect();   // posisi kanvas diperbarui tiap sentuhan
        if (skip(e) || isInteractive(e.target)) return;
        if (e.pointerType === 'touch') touchId = e.pointerId;

        spawnTapBurst((e.clientX - rect.left), (e.clientY - rect.top));
        activePointers.set(e.pointerId, [
          { x: (e.clientX - rect.left), y: (e.clientY - rect.top), life: 1.0 }
        ]);
      });

      function handleMove(e) {
        if (!activePointers.has(e.pointerId)) return;

        const trail = activePointers.get(e.pointerId);
        const last = trail[trail.length - 1];
        const dist = Math.hypot((e.clientX - rect.left) - last.x, (e.clientY - rect.top) - last.y);

        if (dist > 14) {
          trail.push({ x: (e.clientX - rect.left), y: (e.clientY - rect.top), life: 1.0 });

          if (particles.length < MAX_PARTICLES && Math.random() > 0.3) {
            particles.push(new TriangleParticle(
              (e.clientX - rect.left) + (Math.random() - 0.5) * 14,
              (e.clientY - rect.top) + (Math.random() - 0.5) * 14,
              true,
              0.95
            ));
          }

          if (tiles.length < MAX_TILES && Math.random() > 0.58) {
            const ox = (Math.random() - 0.5) * 20;
            const oy = (Math.random() - 0.5) * 20;
            const dFromFinger = Math.hypot(ox, oy);
            const auraStrength = Math.max(0, 1 - dFromFinger / 15);

            tiles.push(new GridTile(
              (e.clientX - rect.left) + ox,
              (e.clientY - rect.top) + oy,
              14,
              Math.random() > 0.5,
              0,
              0.68,
              auraStrength
            ));
          }
        }
      }

      on(target, 'pointermove', (e) => {
        if (e.pointerType === 'touch') return;   // sentuhan ditangani touchmove
        handleMove(e);
      });

      function endPointer(e) {
        if (activePointers.has(e.pointerId)) {
          completedTrails.push(activePointers.get(e.pointerId));
          activePointers.delete(e.pointerId);
        }
      }

      on(window, 'pointerup', endPointer);
      on(window, 'pointercancel', function (e) { if (e.pointerType !== 'touch') endPointer(e); });

      // Sentuhan: touchmove tetap jalan walau browser sedang menggulung halaman
      on(window, 'touchmove', function (ev) {
        const t = ev.touches[0];
        if (t && touchId !== null) handleMove({ pointerId: touchId, clientX: t.clientX, clientY: t.clientY });
      }, { passive: true });
      function endTouch() {
        if (touchId !== null) { endPointer({ pointerId: touchId }); touchId = null; }
      }
      on(window, 'touchend', endTouch);
      on(window, 'touchcancel', endTouch);

      function drawTail(points) {
        if (points.length < 2) return;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'miter';
        ctx.miterLimit = 4;

        const total = points.length - 1;
        for (let i = 1; i < points.length; i++) {
          const p0 = points[i - 1];
          const p1 = points[i];

          const progress = i / total;
          const auraFactor = Math.pow(progress, 1.35) * p1.life;

          if (auraFactor > 0.02) {
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.lineWidth = Math.max(2, auraFactor * 24);
            ctx.strokeStyle = `rgba(14, 165, 233, ${auraFactor * 0.24})`;
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.lineWidth = Math.max(1.5, auraFactor * 12);
            ctx.strokeStyle = `rgba(56, 189, 248, ${auraFactor * 0.42})`;
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.lineWidth = Math.max(0.6, p1.life * (0.7 + progress * 2.0));
          ctx.strokeStyle = `rgba(224, 247, 255, ${p1.life * (0.3 + progress * 0.7)})`;
          ctx.stroke();
        }
      }

      function animate() {
        ctx.clearRect(0, 0, width, height);
        ctx.globalCompositeOperation = 'lighter';

        for (let i = tiles.length - 1; i >= 0; i--) {
          tiles[i].update();
          if (tiles[i].phase === 3) {
            tiles.splice(i, 1);
          } else {
            tiles[i].draw(ctx);
          }
        }

        activePointers.forEach((points) => {
          for (let i = 0; i < points.length; i++) {
            points[i].life -= 0.032;
          }
          while (points.length > 0 && points[0].life <= 0) {
            points.shift();
          }
          drawTail(points);
        });

        for (let t = completedTrails.length - 1; t >= 0; t--) {
          const points = completedTrails[t];
          for (let i = 0; i < points.length; i++) {
            points[i].life -= 0.038;
          }
          while (points.length > 0 && points[0].life <= 0) {
            points.shift();
          }
          if (points.length === 0) {
            completedTrails.splice(t, 1);
          } else {
            drawTail(points);
          }
        }

        for (let i = tapEffects.length - 1; i >= 0; i--) {
          tapEffects[i].update();
          if (tapEffects[i].fadeAlpha <= 0.01 || tapEffects[i].remainingRatio <= 0.005 || tapEffects[i].age >= 1.0) {
            tapEffects.splice(i, 1);
          } else {
            tapEffects[i].draw(ctx);
          }
        }

        for (let i = particles.length - 1; i >= 0; i--) {
          particles[i].update();
          if (particles[i].life <= 0.01 || particles[i].scale <= 0.01) {
            particles.splice(i, 1);
          } else {
            particles[i].draw(ctx);
          }
        }

        ctx.globalCompositeOperation = 'source-over';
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
