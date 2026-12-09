// cursor-build.js
// Efek: 6 kursor muncul, menarik kotak seleksi pada panel, lalu elemen di dalamnya
// (ikon, teks, tombol, dst.) dimunculkan satu per satu.
// Tidak mengubah kode panel. Cukup ubah bagian PENGATURAN di bawah.

(function () {

    // Kalau file ini termuat dua kali (mis. dari script.js DAN tag <script> di HTML), pakai yang pertama saja
    if (window.__cursorBuildLoaded) return;
    window.__cursorBuildLoaded = true;

    // ================= PENGATURAN (ubah di sini saja) =================
    const CFG_DEFAULT = {
        // Class panel yang dianimasikan
        PANEL: '.glass',

        // Elemen DI DALAM panel yang dimunculkan satu per satu (pisahkan dengan koma).
        // Elemen yang sedang tersembunyi ([hidden]) otomatis dilewati.
        UNITS: '.bot-svg, .setup-icon, .panel-text, p, .seg, .phone-field, .hint, ' +
               '.code-boxes, .qr-box, .done-badge, .done-number, .btn-google, .privacy-note, ' +
               '.steps > *, .reg-top, .auth-input, ts-box',

        // Mode animasi bawaan (pengguna bisa mengubahnya di Settings > Cursor Animation,
        // pilihan pengguna disimpan di perangkatnya dan menang atas nilai ini):
        //   'full' = animasi lengkap (kecepatan normal)
        //   'fast' = animasi lebih cepat (FAST_SPEED kali lipat)
        //   'off'  = tanpa animasi, isi panel langsung tampil
        ANIMATION: 'full',
        FAST_SPEED: 2.5,
        SAVE_KEY: 'cb-animation',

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

        // Fungsi halaman yang dibungkus supaya didahului transisi hapus -> bangun ulang.
        // Kosongkan '' kalau halaman lain tidak punya fungsi seperti itu.
        HOOK: 'BecomeBot.showSetup',

        // Tombol login. Saat ditekan, kursor menyeleksi & menghapus isi panel dulu,
        // baru tampilan setelah login dibangun ulang. Kosongkan '' kalau login
        // sungguhan (kamu memanggil BecomeBot.showSetup() sendiri; itu tetap
        // otomatis memakai transisi ini).
        LOGIN_TRIGGER: '#loginBtn',

        // Link/tombol pengganti tampilan (mis. "Daftar" dan "Masuk"). Saat diklik, kursor
        // menyeleksi & menghapus isi panel dulu, lalu klik diteruskan ke kodemu dan
        // tampilan barunya dibangun kursor. Selector, pisahkan dengan koma.
        SWITCH_TRIGGER: '.to-register, #toLogin',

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
    // Bisa juga diatur per halaman TANPA menyunting file ini: tulis sebelum memuat skrip,
    //   <script>window.CURSOR_BUILD = { PANEL: '.kartu', UNITS: 'h1, p, button' };</script>
    const CFG = Object.assign({}, CFG_DEFAULT, window.CURSOR_BUILD || {});
    // ===================================================================

    const panel = document.querySelector(CFG.PANEL);
    mountSettings();            // pilihan animasi di Settings tetap dipasang walau halaman ini tidak punya panel
    if (!panel) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    function level() {
        try {
            const v = localStorage.getItem(CFG.SAVE_KEY);
            if (v === 'full' || v === 'fast' || v === 'off') return v;
        } catch (e) {}
        return CFG.ANIMATION;
    }
    function noAnim() { return reduce || level() === 'off'; }
    const root = document.documentElement;

    // CSS kecil yang dibutuhkan efek (dibuat otomatis)
    const style = document.createElement('style');
    style.textContent =
        '.cb-hid{visibility:hidden}' +
        'html.cb-building ' + CFG.PANEL + '{pointer-events:none}' +
        '[data-cb-ps-before]::before{background-image:var(--cb-ps-before)!important}' +
        '[data-cb-ps-after]::after{background-image:var(--cb-ps-after)!important}' +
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
            ty.dataset.cb = '1'; th.dataset.cb = '1';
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
        if (noAnim()) { done(); return; }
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
    // Semua elemen (HTML maupun SVG): warna CSS-nya diabu-abukan dulu bagian demi bagian
    // (latar, tulisan, garis tepi; fill/stroke untuk SVG). Begitu kursor memilih sebuah
    // warna, bagian yang warnanya sama langsung kembali berwarna.
    function colored(c) {
        const m = c && c.match(/rgba?\(([^)]+)\)/);
        if (!m) return false;
        const v = m[1].split(',').map(parseFloat);
        return v.length < 4 || v[3] > 0;
    }
    function hasText(d) {
        return [].some.call(d.childNodes, function (n) {
            return (n.nodeType === 3 && n.nodeValue.trim()) || (n.nodeType === 1 && n.dataset && n.dataset.cb);
        });
    }
    function allNodes(e) { return [e].concat([].slice.call(e.querySelectorAll('*'))).slice(0, 40); }
    // Logo SVG yang digambar lewat CSS (::before / ::after dengan data:image/svg+xml)
    function hex2rgb(h) {
        const n = parseInt(h, 16);
        return 'rgb(' + (n >> 16) + ', ' + ((n >> 8) & 255) + ', ' + (n & 255) + ')';
    }
    function pseudoParts(d) {
        const out = [];
        ['before', 'after'].forEach(function (name) {
            const bi = getComputedStyle(d, '::' + name).backgroundImage;
            const m = bi && bi.match(/^url\(["']?(data:image\/svg\+xml[\s\S]*?)["']?\)$/);
            if (!m) return;
            const cols = [];
            m[1].replace(/(?:%23|#)([0-9a-fA-F]{6})\b/g, function (all, h) {
                const k = h.toLowerCase();
                if (cols.indexOf(k) < 0) cols.push(k);
                return all;
            });
            if (cols.length) out.push({ name: name, inner: m[1], cols: cols, revealed: {} });
        });
        return out;
    }
    function psValue(sp) {
        const txt = sp.inner.replace(/(%23|#)([0-9a-fA-F]{6})\b/g, function (all, pre, h) {
            const k = h.toLowerCase();
            if (sp.revealed[k]) return all;
            const v = parseInt(k, 16);
            const y = Math.round(.299 * (v >> 16) + .587 * ((v >> 8) & 255) + .114 * (v & 255));
            const g = ('0' + y.toString(16)).slice(-2);
            return pre + g + g + g;
        }).replace(/"/g, '%22');
        return 'url("' + txt + '")';
    }
    function psApply(d, sp) {
        d.setAttribute('data-cb-ps-' + sp.name, '1');
        d.style.setProperty('--cb-ps-' + sp.name, psValue(sp));
    }
    function svgParts(e) {
        const out = [];
        allNodes(e).forEach(function (d) {
            const ds = getComputedStyle(d), props = [];
            if (colored(ds.fill)) props.push({ n: 'fill', v: ds.fill });
            if (colored(ds.stroke) && parseFloat(ds.strokeWidth) > 0) props.push({ n: 'stroke', v: ds.stroke });
            if (props.length) out.push({ d: d, props: props, img: false });
        });
        return out;
    }
    // Teks gradasi (background-clip:text): ambil arah & daftar warna gradasinya
    function gradText(ds) {
        const clip = ds.webkitBackgroundClip || ds.backgroundClip;
        const bi = ds.backgroundImage;
        if (clip !== 'text' || bi.split('gradient(').length !== 2 || bi.indexOf('linear-gradient(') < 0) return null;
        const m = bi.match(/linear-gradient\((.*)\)/);
        if (!m) return null;
        const args = []; let depth = 0, cur = '';
        for (let i = 0; i < m[1].length; i++) {
            const ch = m[1][i];
            if (ch === '(') depth++;
            if (ch === ')') depth--;
            if (ch === ',' && depth === 0) { args.push(cur.trim()); cur = ''; } else cur += ch;
        }
        args.push(cur.trim());
        let prefix = '';
        if (!/^(rgba?\(|#)/.test(args[0])) prefix = args.shift();
        const cols = [];
        args.forEach(function (a) { const c = a.match(/^rgba?\([^)]*\)/); if (c && cols.indexOf(c[0]) < 0) cols.push(c[0]); });
        return cols.length >= 2 ? { prefix: prefix, cols: cols } : null;
    }
    // Tahap warna teks gradasi: abu-abu -> 1 warna terpilih = teks polos warna itu ->
    // 2+ warna terpilih = gradasi dari warna-warna yang sudah dipilih
    function gtApply(p) {
        const g = p.g, d = p.d, shown = g.cols.filter(function (c) { return g.rev[c]; });
        if (shown.length >= 2) {
            d.style.setProperty('background-image', 'linear-gradient(' + (g.prefix ? g.prefix + ', ' : '') + shown.join(', ') + ')', 'important');
            d.style.setProperty('-webkit-text-fill-color', 'transparent', 'important');
        } else {
            d.style.setProperty('background-image', 'none', 'important');
            d.style.setProperty('-webkit-text-fill-color', shown.length ? shown[0] : toGray(g.cols[0]), 'important');
        }
    }
    function htmlParts(e) {
        const out = [];
        allNodes(e).forEach(function (d) {
            if (d.dataset && d.dataset.cb) return;          // span buatan efek ketik
            const ds = getComputedStyle(d), props = [];
            if (colored(ds.backgroundColor)) props.push({ n: 'background-color', v: ds.backgroundColor });
            const gt = gradText(ds);
            if ((hasText(d) || d.tagName === 'INPUT') && colored(ds.color)) props.push({ n: 'color', v: ds.color });
            if (parseFloat(ds.borderTopWidth) > 0 && ds.borderTopStyle !== 'none' && colored(ds.borderTopColor))
                props.push({ n: 'border-color', v: ds.borderTopColor });
            const img = ds.backgroundImage !== 'none' && !gt;
            const ps = pseudoParts(d);
            const g = gt ? { prefix: gt.prefix, cols: gt.cols, rev: {} } : null;
            if (props.length || img || ps.length || g) out.push({ d: d, props: props, img: img, ps: ps, g: g });
        });
        return out;
    }
    function toGray(c) {
        const v = c.match(/[\d.]+/g).map(parseFloat), y = Math.round(.299 * v[0] + .587 * v[1] + .114 * v[2]);
        return v.length > 3 ? 'rgba(' + y + ',' + y + ',' + y + ',' + v[3] + ')' : 'rgb(' + y + ',' + y + ',' + y + ')';
    }
    function gray(e) {
        e._cbParts = e instanceof SVGElement ? svgParts(e) : htmlParts(e);
        e._cbParts.forEach(function (p) {
            (p.ps || []).forEach(function (sp) { psApply(p.d, sp); });
            if (p.g) gtApply(p);
            p.props.forEach(function (pr) { p.d.style.setProperty(pr.n, toGray(pr.v), 'important'); });
            if (p.img) p.d.style.setProperty('background-image', 'none', 'important');   // gradasi muncul di akhir
        });
        picked.push(e);
    }
    function reveal(e, col) {
        (e._cbParts || []).forEach(function (p) {
            p.props.forEach(function (pr) { if (pr.v === col) p.d.style.removeProperty(pr.n); });
            if (p.g && p.g.cols.indexOf(col) > -1) { p.g.rev[col] = 1; gtApply(p); }
            (p.ps || []).forEach(function (sp) {
                let hit = false;
                sp.cols.forEach(function (k) { if (hex2rgb(k) === col) { sp.revealed[k] = 1; hit = true; } });
                if (hit) psApply(p.d, sp);
            });
        });
    }
    function ungray(e) {
        (e._cbParts || []).forEach(function (p) {
            p.props.forEach(function (pr) { p.d.style.removeProperty(pr.n); });
            if (p.img || p.g) p.d.style.removeProperty('background-image');
            if (p.g) p.d.style.removeProperty('-webkit-text-fill-color');
            (p.ps || []).forEach(function (sp) {
                p.d.removeAttribute('data-cb-ps-' + sp.name);
                p.d.style.removeProperty('--cb-ps-' + sp.name);
            });
        });
        e._cbParts = null;
    }
    function clearGray() { picked.forEach(ungray); picked = []; }
    // Semua warna asli elemen, urut: latar, tulisan, garis tepi, lalu bagian di dalamnya
    function realColors(e) {
        const parts = e._cbParts || (e instanceof SVGElement ? svgParts(e) : htmlParts(e)), out = [];
        parts.forEach(function (p) {
            p.props.forEach(function (pr) { if (out.indexOf(pr.v) < 0) out.push(pr.v); });
            if (p.g) p.g.cols.forEach(function (v) { if (out.indexOf(v) < 0) out.push(v); });
            (p.ps || []).forEach(function (sp) {
                sp.cols.forEach(function (k) { const v = hex2rgb(k); if (out.indexOf(v) < 0) out.push(v); });
            });
        });
        if (!out.length) out.push(getComputedStyle(e).color);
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
        if (noAnim()) { keepPanel = false; return; }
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
                reveal(e, c.cols[c.ci]);   // bagian yang warnanya ini langsung muncul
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
        if (level() === 'off') {            // diganti ke "tanpa animasi" saat efek berjalan
            if (mode === 'erase') finishErase();
            finishUI(); running = false; cx.clearRect(0, 0, W, H); return;
        }
        const spd = level() === 'fast' ? CFG.FAST_SPEED : 1;
        cur.forEach(function (c) { upd(c, dt * spd); });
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

    // ---------- pilihan di Settings > Cursor Animation ----------
    // Mengisi <div id="cursor-settings"> (dibuat oleh settings-panel.js). Dicoba terus
    // sampai elemennya ada, karena panel Settings dimuat setelah skrip ini.
    function mountSettings() {
        const OPTS = [
            ['full', 'Animasi lengkap', 'Kursor membangun halaman dengan kecepatan normal.'],
            ['fast', 'Animasi cepat', 'Sama, tapi jauh lebih singkat.'],
            ['off',  'Tanpa animasi', 'Isi halaman langsung tampil.']
        ];
        // Gaya tombol ada di settings-panel.css (bagian "Cursor Animation")

        function render(box) {
            const na = box.parentNode && box.parentNode.querySelector('.cb-na');
            if (na) na.remove();
            box.className = 'cb-opts';
            box.innerHTML = OPTS.map(function (o) {
                return '<button type="button" class="cb-opt" data-v="' + o[0] + '">' + o[1] + '<small>' + o[2] + '</small></button>';
            }).join('');
            function paint() {
                box.querySelectorAll('.cb-opt').forEach(function (b) { b.classList.toggle('active', b.dataset.v === level()); });
            }
            box.addEventListener('click', function (e) {
                const b = e.target.closest('.cb-opt');
                if (!b) return;
                try { localStorage.setItem(CFG.SAVE_KEY, b.dataset.v); } catch (err) {}
                paint();
            });
            paint();
        }
        function tryMount() {
            let box = document.getElementById('cursor-settings');
            if (box && box.dataset.cb) return true;
            if (!box) {
                // Belum ada tab-nya di settings-panel.js: buat sendiri di panel Settings
                const menu = document.querySelector('.sp-menu'), content = document.querySelector('.sp-content');
                if (!menu || !content) return false;
                const tab = document.createElement('button');
                tab.type = 'button'; tab.className = 'sp-tab'; tab.dataset.tab = 'cursor'; tab.textContent = 'Cursor Animation';
                const sec = document.createElement('section');
                sec.className = 'sp-section'; sec.dataset.tab = 'cursor';
                sec.innerHTML = '<h2>Cursor Animation</h2><div id="cursor-settings"></div>';
                menu.appendChild(tab); content.appendChild(sec);
                tab.addEventListener('click', function () {
                    document.querySelectorAll('.sp-tab').forEach(function (b) { b.classList.toggle('active', b === tab); });
                    document.querySelectorAll('.sp-section').forEach(function (x) { x.classList.toggle('active', x === sec); });
                    if (window.smTouch && window.smTouch.onTab) window.smTouch.onTab('cursor');
                });
                box = sec.querySelector('#cursor-settings');
            }
            box.dataset.cb = '1'; render(box);
            return true;
        }
        if (tryMount()) return;
        const mo = new MutationObserver(function () { if (tryMount()) mo.disconnect(); });
        mo.observe(document.body, { childList: true, subtree: true });
        setTimeout(function () { mo.disconnect(); }, 15000);
    }

    // Bisa dipanggil manual dari JS lain: CursorBuild.play()
    window.CursorBuild = { play: start };

    // Link pengganti tampilan: hapus isi dulu -> teruskan klik -> bangun tampilan baru
    let passClick = false;
    document.addEventListener('click', function (e) {
        if (!CFG.SWITCH_TRIGGER || noAnim()) return;
        const t = e.target.closest(CFG.SWITCH_TRIGGER);
        if (!t || !panel.contains(t)) return;
        if (passClick) { passClick = false; return; }          // klik lanjutan dari kita: biarkan lewat
        if (mode === 'erase') { e.preventDefault(); e.stopImmediatePropagation(); return; }
        e.preventDefault(); e.stopImmediatePropagation();
        eraseThen(function () {
            keepPanel = true; passClick = true; t.click();
            queueMicrotask(function () { if (keepPanel) start(); });
        });
    }, true);

    // Bungkus BecomeBot.showSetup supaya selalu memakai transisi hapus -> bangun ulang.
    // (cursor-build.js harus dimuat SETELAH become_a_bot.js)
    (function hookLogin() {
        if (!CFG.HOOK) return;
        const path = CFG.HOOK.split('.'), fn = path.pop();
        const B = path.reduce(function (o, k) { return o && o[k]; }, window);
        if (!B || typeof B[fn] !== 'function' || B._cb) return;
        const orig = B[fn];
        let busy = false;
        B[fn] = function () {
            if (busy) return;
            busy = true;
            eraseThen(function () { keepPanel = true; orig(); busy = false; });
        };
        B._cb = 1;
        if (CFG.LOGIN_TRIGGER) {
            document.addEventListener('click', function (e) {
                if (!e.target.closest(CFG.LOGIN_TRIGGER)) return;
                e.stopImmediatePropagation(); e.preventDefault();
                B[fn]();
            }, true);
        }
    })();

    if (CFG.ON_LOAD) start();

})();
