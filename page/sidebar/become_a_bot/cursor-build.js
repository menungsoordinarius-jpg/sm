// cursor-build.js
// Efek: 6 kursor muncul, menarik kotak seleksi pada panel, lalu elemen di dalamnya
// (ikon, teks, tombol, dst.) dimunculkan satu per satu.
// Tidak mengubah kode panel. Cukup ubah bagian PENGATURAN di bawah.

(function () {

    // ================= PENGATURAN (ubah di sini saja) =================
    const CFG = {
        // Class panel yang dianimasikan
        PANEL: '.glass',

        // Elemen DI DALAM panel yang dimunculkan satu per satu (pisahkan dengan koma).
        // Elemen yang sedang tersembunyi ([hidden]) otomatis dilewati.
        UNITS: '.bot-svg, .setup-icon, .panel-text, p, .seg, .phone-field, .hint, ' +
               '.code-boxes, .qr-box, .done-badge, .done-number, .btn-google, .privacy-note',

        // Efek jalan saat halaman dibuka?
        ON_LOAD: true,

        // Selector tombol yang memutar ulang efek (kosongkan '' kalau tidak ada)
        TRIGGER: '',

        // Efek diputar ulang otomatis saat panel mendapat class ini
        // (di become_a_bot: class "is-setup" muncul setelah login)
        REPLAY_CLASS: 'is-setup',

        // Elemen yang "diwarnai" kursor. Selama dibangun, elemen ini tampil abu-abu (tanpa
        // warna CSS-nya). Setelah kursor memilih warna di palet, warna aslinya dari CSS
        // (color / background-color) muncul. '*' = semua elemen di UNITS, '' = matikan.
        PICK: '*',

        // Warna pengisi palet (solid). Satu slot selalu diganti warna asli elemen.
        PALETTE: ['#4285f4', '#d97757', '#10b981', '#f43f5e', '#8b5cf6', '#ffc83d'],

        // Tombol login. Saat ditekan, kursor menyeleksi & menghapus isi panel dulu,
        // baru tampilan setelah login dibangun ulang. Kosongkan '' kalau login
        // sungguhan (kamu memanggil BecomeBot.showSetup() sendiri; itu tetap
        // otomatis memakai transisi ini).
        LOGIN_TRIGGER: '#loginBtn',

        // 6 kursor: n = label, c = warna, t = warna tulisan label, gem = gradasi ala Gemini
        BOTS: [
            { n: 'miyu',  c: '#ffffff', t: '#ffffff', fill: '#ffffff', stroke: '#171717' },
            { n: 'sora',  c: '#d97757', t: '#ffffff' },
            { n: 'luna',  c: '#4285f4', t: '#ffffff', gem: 1 },
            { n: 'rin',   c: '#10b981', t: '#082f23' },
            { n: 'yuna',  c: '#f43f5e', t: '#ffffff' },
            { n: 'astra', c: '#8b5cf6', t: '#ffffff' }
        ]
    };
    // ===================================================================

    const panel = document.querySelector(CFG.PANEL);
    if (!panel) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const root = document.documentElement;

    // CSS kecil yang dibutuhkan efek (dibuat otomatis)
    const style = document.createElement('style');
    style.textContent =
        '.cb-hid{visibility:hidden}' +
        'html.cb-building ' + CFG.PANEL + '{pointer-events:none}' +
        '#cb-fx{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:50}';
    document.head.appendChild(style);

    const cv = document.createElement('canvas');
    cv.id = 'cb-fx';
    cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv);
    const cx = cv.getContext('2d');

    let W, H, resizeTimer;
    function size() {
        const r = Math.min(devicePixelRatio || 1, 2);
        W = innerWidth; H = innerHeight;
        cv.width = W * r; cv.height = H * r;
        cx.setTransform(r, 0, 0, r, 0, 0);
    }
    size();
    addEventListener('resize', function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(size, 100);
    }, { passive: true });

    let cur = [], queue = [], units = [], typing = [];
    let picked = [];
    let mode = 'build', keepPanel = false, erased = [], eraseCb = null;
    let running = false, uiDone = true, panelDone = false, last = 0, tnow = 0, safety;
    const rg = document.createRange();

    function ease(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function clip(e, q) {
        const P = (1 - q) * 100;
        e.style.clipPath = 'inset(-12px calc(' + P + '% - 8px) calc(' + P + '% - 8px) -12px)';
    }

    // ---------- teks diketik ----------
    function unwrap(o) {
        if (o.ty.parentNode) { o.ty.parentNode.insertBefore(o.orig, o.ty); o.ty.remove(); o.th.remove(); }
    }
    function restoreText() { typing.forEach(unwrap); typing = []; }
    function wrapText(e) {
        const tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), nodes = [], segs = [];
        let n;
        while ((n = tw.nextNode())) if (n.nodeValue.trim()) nodes.push(n);
        nodes.forEach(function (n) {
            const ty = document.createElement('span'), th = document.createElement('span');
            const s = n.nodeValue, par = n.parentNode;
            th.style.visibility = 'hidden'; th.textContent = s;
            par.insertBefore(ty, n); par.insertBefore(th, n); par.removeChild(n);
            const o = { orig: n, ty: ty, th: th, s: s };
            typing.push(o); segs.push(o);
        });
        return segs;
    }
    function setTyped(segs, k) {
        for (let i = 0; i < segs.length; i++) {
            const s = segs[i], len = s.s.length, m = Math.max(0, Math.min(len, k));
            k -= len;
            s.ty.textContent = s.s.slice(0, m);
            s.th.textContent = s.s.slice(m);
        }
    }
    function caretRect(segs, k) {
        let s = null, i;
        for (i = 0; i < segs.length; i++) {
            if (k < segs[i].s.length) { s = segs[i]; break; }
            k -= segs[i].s.length;
        }
        if (s && s.th.firstChild) { rg.setStart(s.th.firstChild, 0); rg.setEnd(s.th.firstChild, 1); }
        else rg.selectNodeContents(segs[segs.length - 1].ty);
        const rs = rg.getClientRects();
        if (!rs.length) return null;
        const r = rs[0];
        return { x: s ? r.left : r.right, y: r.top, h: r.height };
    }

    // ---------- selesai / bersihkan ----------
    function finishUI() {
        clearTimeout(safety);
        restoreText(); clearGray();
        root.classList.remove('cb-building');
        units.forEach(function (e) { e.classList.remove('cb-hid'); e.style.clipPath = ''; });
        units = []; queue = [];
        uiDone = true;
    }

    function makeCursors() {
        const old = cur;
        cur = CFG.BOTS.map(function (b, i) {
            const o = old[i];
            return {
                b: b, i: i,
                x: o && o.vis ? o.x : W * (0.08 + 0.16 * i),
                y: o && o.vis ? o.y : -40 - i * 14,
                fx: 0, fy: 0, lx: 0, ly: 0,
                job: null, jobRect: null, segs: null, N: 0, caret: null,
                ph: 'idle', t: 0, dur: 1, vis: true
            };
        });
    }

    // ---------- hapus isi panel (sebelum tampilan login diganti) ----------
    function eraseThen(done) {
        if (reduce) { done(); return; }
        restoreText(); clearTimeout(safety);
        const found = [].slice.call(panel.querySelectorAll(CFG.UNITS));
        erased = found.filter(function (e, i) { return found.indexOf(e) === i && e.getClientRects().length; });
        if (!erased.length) { done(); return; }
        mode = 'erase'; panelDone = true; uiDone = false;
        queue = erased.slice(); eraseCb = done;
        root.classList.add('cb-building');
        makeCursors();
        safety = setTimeout(finishErase, 15000);
        if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop); }
    }
    function finishErase() {
        if (mode !== 'erase') return;
        clearTimeout(safety);
        mode = 'build'; queue = [];
        const cb = eraseCb; eraseCb = null;
        if (cb) cb();
        erased.forEach(function (e) { e.classList.remove('cb-hid'); });
        erased = [];
        // cadangan: kalau panel tidak mendapat REPLAY_CLASS, bangun ulang tetap jalan
        queueMicrotask(function () { if (keepPanel) start(); });
    }

    // ---------- pilih warna ----------
    function isPick(e) { return CFG.PICK && e !== panel && e.matches(CFG.PICK); }
    function gray(e) { e.style.setProperty('filter', 'grayscale(1)', 'important'); picked.push(e); }
    function ungray(e) { e.style.removeProperty('filter'); }
    function clearGray() { picked.forEach(ungray); picked = []; }
    // Semua warna asli elemen dari CSS: latar, tulisan, garis tepi (yang benar-benar dipakai)
    function realColors(e) {
        const cs = getComputedStyle(e), out = [];
        function add(col) {
            if (!col || col === 'transparent') return;
            const m = col.match(/rgba?\(([^)]+)\)/);
            if (m) { const v = m[1].split(',').map(parseFloat); if (v.length > 3 && v[3] === 0) return; }
            if (out.indexOf(col) < 0) out.push(col);
        }
        add(cs.backgroundColor);
        if (e.textContent.trim() || e.querySelector('input')) add(cs.color);
        if (parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none') add(cs.borderTopColor);
        if (!out.length) add(cs.color);
        return out;
    }
    // Satu putaran palet: warna asli ke-ci disisipkan di satu slot acak
    function setRound(c) {
        const pal = CFG.PALETTE.slice(), pi = Math.floor(Math.random() * pal.length);
        pal[pi] = c.cols[c.ci];
        c.pal = pal; c.pi = pi;
    }

    // ---------- mulai ----------
    function start() {
        if (reduce) return;
        restoreText(); clearGray();
        clearTimeout(safety);

        const found = [panel].concat([].slice.call(panel.querySelectorAll(CFG.UNITS)));
        units = found.filter(function (e, i) { return found.indexOf(e) === i && e.getClientRects().length; });
        units.forEach(function (e) { e.classList.add('cb-hid'); e.style.clipPath = ''; });
        queue = units.slice();
        panelDone = false; uiDone = false; mode = 'build';
        if (keepPanel) {   // transisi login: bingkai panel tetap, hanya isinya dibangun
            panel.classList.remove('cb-hid');
            queue = queue.filter(function (e) { return e !== panel; });
            panelDone = true; keepPanel = false;
        }
        root.classList.add('cb-building');
        makeCursors();

        safety = setTimeout(finishUI, 25000);
        if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop); }
    }

    // ---------- logika tiap kursor ----------
    function take(c) {
        let k = -1;
        for (let i = 0; i < queue.length; i++) {
            if (queue[i] === panel || panelDone) { k = i; break; }
        }
        c.fx = c.x; c.fy = c.y; c.t = 0;
        if (k < 0) {
            if (mode === 'erase') { c.ph = 'hold'; return; }
            if (queue.length) { c.ph = 'wait'; return; }   // menunggu panel selesai ditarik
            c.ph = 'leave'; c.dur = .9;
            c.lx = c.i % 2 ? W + 80 : -80;
            c.ly = H * (0.15 + 0.12 * c.i);
            return;
        }
        const e = queue.splice(k, 1)[0];
        const r = e.getBoundingClientRect();
        c.job = e; c.jobRect = r; c.ph = 'move';
        c.dur = .36 + Math.hypot(r.left - c.x, r.top - c.y) / 1450;
    }

    function finishJob(c) {
        if (c.job === panel) panelDone = true;
        c.job.style.clipPath = '';
        c.job = null; c.jobRect = null; c.segs = null; c.caret = null;
        c.ph = 'idle';
    }

    function upd(c, dt) {
        if (!c.vis || c.ph === 'hold') return;
        if (c.ph === 'idle') take(c);
        if (c.ph === 'wait') {
            if (panelDone || !queue.length) { take(c); }
            else {
                const pr = panel.getBoundingClientRect();
                const tx = pr.left + (c.i + 1) / (cur.length + 1) * pr.width;
                const ty = Math.max(12, pr.top - 26);
                const a = Math.min(1, dt * 3);
                c.x += (tx - c.x) * a; c.y += (ty - c.y) * a;
                return;
            }
        }
        c.t += dt;
        const e = c.job;
        if (e && (c.ph === 'move' || c.ph === 'drag' || c.ph === 'thinking' || c.ph === 'pick')) c.jobRect = e.getBoundingClientRect();
        const r = c.jobRect, p = Math.min(c.t / c.dur, 1), q = ease(p);

        if (c.ph === 'move') {
            c.x = c.fx + (r.left - c.fx) * q; c.y = c.fy + (r.top - c.fy) * q;
            if (p >= 1 && mode === 'erase') {
                c.segs = null; c.N = 0; c.ph = 'drag'; c.t = 0;
                c.dur = Math.min(1.1, .42 + r.width * r.height / 250000);
            } else if (p >= 1) {
                if (e !== panel) { c.segs = wrapText(e); c.N = c.segs.reduce(function (a, s) { return a + s.s.length; }, 0); }
                else { c.segs = null; c.N = 0; }
                c.ph = 'drag'; c.t = 0;
                c.dur = Math.min(1.1, .42 + r.width * r.height / 250000);
                clip(e, 0);
                e.classList.remove('cb-hid');
                if (isPick(e)) gray(e);
            }
        } else if (c.ph === 'drag') {
            c.x = r.left + r.width * q; c.y = r.top + r.height * q;
            if (mode !== 'erase') clip(e, q);
            if (p >= 1 && mode === 'erase') {
                e.classList.add('cb-hid'); e.style.clipPath = '';   // isi "terhapus"
                c.ph = 'thinking'; c.t = 0; c.dur = .15;
            } else if (p >= 1) {
                e.style.clipPath = '';
                if (c.N) { c.ph = 'type'; c.t = 0; c.dur = Math.min(2.1, Math.max(.45, c.N / 65)); }
                else { c.ph = 'thinking'; c.t = 0; c.dur = .4; }
            }
        } else if (c.ph === 'type') {
            const k = Math.round(c.N * p);
            setTyped(c.segs, k);
            c.caret = caretRect(c.segs, k);
            if (c.caret) {
                const a = Math.min(1, dt * 14);
                c.x += (c.caret.x + 3 - c.x) * a;
                c.y += (c.caret.y + c.caret.h * .5 - c.y) * a;
            }
            if (p >= 1) {
                setTyped(c.segs, c.N); c.segs.forEach(unwrap);
                c.ph = 'thinking'; c.t = 0; c.dur = .4;
            }
        } else if (c.ph === 'thinking') {
            c.x = r.left + r.width * .5; c.y = r.top + 12;
            if (p >= 1) {
                if (mode === 'build' && isPick(e)) {
                    c.cols = realColors(e); c.ci = 0; setRound(c);
                    c.ph = 'pick'; c.t = 0; c.dur = .6;
                } else finishJob(c);
            }
        } else if (c.ph === 'pick') {
            c.x = r.left + r.width * .5; c.y = r.top + 12;
            if (p >= 1) {
                c.ci++;
                if (c.ci < c.cols.length) { setRound(c); c.t = 0; }   // warna berikutnya (mis. latar -> tulisan -> garis)
                else { ungray(e); finishJob(c); }
            }
        } else if (c.ph === 'leave') {
            c.x = c.fx + (c.lx - c.fx) * q; c.y = c.fy + (c.ly - c.fy) * q;
            if (p >= 1) c.vis = false;
        }
    }

    // ---------- gambar kursor ----------
    function gemGrad(x1, y1, x2, y2) {
        const g = cx.createLinearGradient(x1, y1, x2, y2);
        const sh = Math.sin(tnow / 800) * 0.12;
        g.addColorStop(0, '#4285F4');
        g.addColorStop(Math.max(0.2, Math.min(0.38, 0.28 + sh)), '#EA4335');
        g.addColorStop(Math.max(0.55, Math.min(0.75, 0.65 + sh)), '#FBBC05');
        g.addColorStop(1, '#34A853');
        return g;
    }

    function draw() {
        cx.clearRect(0, 0, W, H);
        cur.forEach(function (c) {
            if (!c.vis) return;
            const b = c.b, col = b.c;
            let fl = b.fill || col, st = b.stroke || '#12372a', lf = b.stroke || col, lt = b.t;
            if (b.gem) { fl = gemGrad(0, 0, 14, 20); lf = gemGrad(14, 20, 74, 39); st = '#172554'; }

            // Kotak seleksi: tetap tampil selama mengetik / membuat isi, hilang setelah selesai
            if (c.job && (c.ph === 'drag' || (mode !== 'erase' && (c.ph === 'type' || c.ph === 'thinking' || c.ph === 'pick')))) {
                const r = c.job.getBoundingClientRect();
                const ex = c.ph === 'drag' ? c.x : r.right, ey = c.ph === 'drag' ? c.y : r.bottom;
                const sc = b.gem ? gemGrad(r.left, r.top, ex, ey) : col;
                cx.save(); cx.strokeStyle = sc; cx.lineWidth = 2; cx.setLineDash([6, 4]);
                cx.strokeRect(r.left, r.top, ex - r.left, ey - r.top);
                if (mode === 'erase') { cx.setLineDash([]); cx.globalAlpha = .18; cx.fillStyle = sc; cx.fillRect(r.left, r.top, ex - r.left, ey - r.top); }
                cx.restore();
                cx.fillStyle = '#fff'; cx.strokeStyle = sc; cx.lineWidth = 2;
                [[r.left, r.top], [ex, r.top], [r.left, ey], [ex, ey]].forEach(function (h) {
                    cx.fillRect(h[0] - 3, h[1] - 3, 6, 6); cx.strokeRect(h[0] - 3, h[1] - 3, 6, 6);
                });
            }
            if (c.ph === 'type' && c.caret) {
                cx.fillStyle = b.gem ? gemGrad(c.caret.x, c.caret.y, c.caret.x, c.caret.y + c.caret.h) : col;
                cx.fillRect(c.caret.x, c.caret.y, 2.5, c.caret.h);
            }

            if (c.ph === 'pick') {
                const pal = c.pal, n = pal.length, bw = n * 20 + 10;
                let sx = c.x + 14, sy = c.y + 44;
                if (sy + 30 > H) sy = c.y - 34;
                if (sx + bw > W - 8) sx = W - bw - 8;
                cx.fillStyle = '#fff'; cx.strokeStyle = '#12372a'; cx.lineWidth = 1.6;
                cx.beginPath(); cx.roundRect(sx, sy, bw, 26, 13); cx.fill(); cx.stroke();
                for (let k = 0; k < n; k++) {
                    cx.fillStyle = '#2b2d31';   // alas gelap supaya warna transparan terlihat apa adanya
                    cx.beginPath(); cx.arc(sx + 15 + k * 20, sy + 13, 7, 0, 6.283); cx.fill();
                    cx.fillStyle = pal[k];
                    cx.beginPath(); cx.arc(sx + 15 + k * 20, sy + 13, 7, 0, 6.283); cx.fill(); cx.stroke();
                }
                const idx = Math.round(Math.min(1, c.t / c.dur / .8) * (n + c.pi)) % n;
                cx.strokeStyle = b.stroke || col; cx.lineWidth = 2.5;
                cx.beginPath(); cx.arc(sx + 15 + idx * 20, sy + 13, 10, 0, 6.283); cx.stroke();
            }

            cx.save();
            cx.translate(c.x, c.y);
            cx.lineWidth = 1.6; cx.lineJoin = 'round';
            cx.strokeStyle = st; cx.fillStyle = fl;
            cx.beginPath();
            cx.moveTo(0, 0); cx.lineTo(0, 17); cx.lineTo(4.5, 13); cx.lineTo(8, 20.5);
            cx.lineTo(11, 19); cx.lineTo(7.6, 12.2); cx.lineTo(13, 12.2);
            cx.closePath(); cx.fill();
            if (b.gem) {
                const ag = cx.createLinearGradient(0, 0, 11, 12);
                ag.addColorStop(0, 'rgba(255,255,255,0.6)'); ag.addColorStop(1, 'rgba(255,255,255,0)');
                cx.fillStyle = ag; cx.fill();
            }
            cx.stroke();

            cx.font = '600 11px system-ui,sans-serif';
            const w = cx.measureText(b.n).width + 14;
            cx.fillStyle = lf;
            cx.beginPath(); cx.roundRect(14, 20, w, 19, 9.5); cx.fill();
            if (b.gem) {
                const gl = cx.createLinearGradient(14, 20, 14, 31);
                gl.addColorStop(0, 'rgba(255,255,255,0.55)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
                cx.fillStyle = gl;
                cx.beginPath(); cx.roundRect(15, 21, w - 2, 9.5, 8); cx.fill();
            }
            cx.stroke();
            cx.fillStyle = lt; cx.textBaseline = 'middle';
            cx.fillText(b.n, 21, 30);
            cx.restore();
        });
    }

    function loop(now) {
        const dt = Math.min((now - last) / 1000, .05);
        last = now; tnow = now;
        cur.forEach(function (c) { upd(c, dt); });
        if (mode === 'erase' && !queue.length && cur.every(function (c) { return c.ph === 'hold'; })) finishErase();
        if (!uiDone && !queue.length && cur.every(function (c) { return !c.vis; })) finishUI();
        draw();
        if (!uiDone) requestAnimationFrame(loop);
        else { running = false; cx.clearRect(0, 0, W, H); }
    }

    // ---------- pemicu ----------
    if (CFG.TRIGGER) {
        document.addEventListener('click', function (e) {
            if (e.target.closest(CFG.TRIGGER)) start();
        });
    }
    if (CFG.REPLAY_CLASS) {
        let had = panel.classList.contains(CFG.REPLAY_CLASS);
        new MutationObserver(function () {
            const has = panel.classList.contains(CFG.REPLAY_CLASS);
            if (has && !had) start();
            had = has;
        }).observe(panel, { attributes: true, attributeFilter: ['class'] });
    }

    // Bisa dipanggil manual dari JS lain: CursorBuild.play()
    window.CursorBuild = { play: start };

    // Bungkus BecomeBot.showSetup supaya selalu memakai transisi hapus -> bangun ulang.
    // (cursor-build.js harus dimuat SETELAH become_a_bot.js)
    (function hookLogin() {
        const B = window.BecomeBot;
        if (!B || !B.showSetup || B._cb) return;
        const orig = B.showSetup;
        let busy = false;
        B.showSetup = function () {
            if (busy) return;
            busy = true;
            eraseThen(function () { keepPanel = true; orig(); busy = false; });
        };
        B._cb = 1;
        if (CFG.LOGIN_TRIGGER) {
            document.addEventListener('click', function (e) {
                if (!e.target.closest(CFG.LOGIN_TRIGGER)) return;
                e.stopImmediatePropagation(); e.preventDefault();
                B.showSetup();
            }, true);
        }
    })();

    if (CFG.ON_LOAD) start();

})();
