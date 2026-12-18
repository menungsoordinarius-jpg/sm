// =====================================================================
// become_a_bot.js
// Navbar, sidebar, dan efek tombol sudah ditangani script.js.
//
// Tanda di komentar:
//   [UBAH]  = aman diubah (angka / teks / warna)
//   [JAGA]  = logika, jangan diubah kalau tidak perlu
//
// Isi file:
//   1. PENGATURAN            (angka yang boleh diubah)
//   2. DEKORASI              (efek kaca, geser panel, glow QR; tidak mempengaruhi fungsi)
//   3. FUNGSI SETUP BOT      (pairing code, QR, sambung / putus)
// =====================================================================

(function () {

    // =================================================================
    // 1. PENGATURAN
    // =================================================================

    // true  = tombol "Login with Google" langsung membuka tampilan setup (hanya untuk uji tampilan).
    // false = tampilan setup baru terbuka setelah login sungguhan berhasil
    //         (dipanggil lewat BecomeBot.showSetup() dari script login di HTML).
    // PENTING: untuk login Supabase yang asli, ubah menjadi false.
    var DEMO_MODE = false;

    var CODE_TTL = 60;   // [UBAH] detik masa berlaku pairing code
    var QR_TTL = 60;     // [UBAH] detik masa berlaku QR

    // Kekuatan efek kaca cair di panel [UBAH]
    //   scale  = kekuatan pembengkokan gambar
    //   bezel  = lebar tepi yang melengkung (px)
    //   blur   = kekaburan latar (px)
    //   disp   = pemisahan warna RGB di tepi
    const CFG = { scale: 240, bezel: 40, blur: 5, disp: 0.1 };


    // =================================================================
    // 2. DEKORASI (hanya tampilan; tidak mempengaruhi login / bot)
    // =================================================================

    // ----- 2a. Efek kaca cair di panel .glass -----
    function build(el) {
        const w = el.offsetWidth, h = el.offsetHeight;
        if (!w || !h || (el._gw === w && el._gh === h)) return;
        el._gw = w; el._gh = h;

        const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 28, w / 2, h / 2);
        const id = 'g' + Math.random().toString(36).slice(2);

        // Peta pembengkokan digambar di canvas
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
            const px = i + .5 - w / 2, py = j + .5 - h / 2;
            const qx = Math.abs(px) - (w / 2 - r), qy = Math.abs(py) - (h / 2 - r);
            const ox = Math.max(qx, 0), oy = Math.max(qy, 0), len = Math.hypot(ox, oy);
            const sd = len + Math.min(Math.max(qx, qy), 0) - r;
            let dx = 0, dy = 0;
            if (sd < 0 && -sd < CFG.bezel) {
                const m = (1 + sd / CFG.bezel) ** 1.6;   // [UBAH] makin besar = tepi makin tajam (dulu 2.2)
                const sx = px < 0 ? -1 : 1, sy = py < 0 ? -1 : 1;
                const nx = len > 0 ? ox / len * sx : (qx > qy ? sx : 0);
                const ny = len > 0 ? oy / len * sy : (qx > qy ? 0 : sy);
                dx = -nx * m; dy = -ny * m * 0.9;
            }
            const k = (j * w + i) * 4;
            d[k] = 128 + dx * 127; d[k + 1] = 128 + dy * 127; d[k + 2] = 128; d[k + 3] = 255;
        }
        x.putImageData(im, 0, 0);

        // Filter SVG: pembengkokan terpisah per warna R, G, B
        const S = CFG.scale, D = CFG.disp;
        const ch = (n, s, m) =>
            `<feDisplacementMap in="SourceGraphic" in2="map" scale="${s}" xChannelSelector="R" yChannelSelector="G" result="d${n}"/>
             <feColorMatrix in="d${n}" values="${m}" result="${n}"/>`;

        if (el._svg) el._svg.remove();
        document.body.insertAdjacentHTML('beforeend',
            `<svg width="0" height="0" style="position:absolute"><filter id="${id}" filterUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}" color-interpolation-filters="sRGB">
             <feImage href="${c.toDataURL()}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>
             ${ch('r', S * (1 - D), '1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0')}
             ${ch('g', S, '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0')}
             ${ch('b', S * (1 + D), '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0')}
             <feBlend in="r" in2="g" mode="screen" result="rg"/>
             <feBlend in="rg" in2="b" mode="screen"/>
             </filter></svg>`);
        el._svg = document.body.lastElementChild;

        const f = `blur(${CFG.blur}px) url(#${id}) saturate(1.4)`;   // [UBAH] saturate(1.4) = warna lebih pekat
        const kaca = el.querySelector('.glass-blur');
kaca.style.backdropFilter = kaca.style.webkitBackdropFilter = f;
    }

    // Bangun ulang efek setiap ukuran panel berubah
    document.querySelectorAll('.glass').forEach(el => {
        new ResizeObserver(() => build(el)).observe(el);
    });

    // ----- 2b. Panel bisa digeser jari, lalu memantul kembali -----
    const el = document.querySelector('.glass');
    let x = 0, y = 0, sx, sy, ox, oy, drag = false, baseL, baseT, pw, ph;

    el.style.touchAction = 'none';
    el.style.cursor = 'grab';

    el.addEventListener('pointerdown', e => {
        if (e.target.closest('button, a, input, textarea, select')) return;   // tombol & isian tidak ikut tergeser
        const r = el.getBoundingClientRect();
        baseL = r.left - x; baseT = r.top - y; pw = r.width; ph = r.height;
        sx = e.clientX; sy = e.clientY; ox = x; oy = y;
        drag = true;
        el.style.cursor = 'grabbing';
        el.setPointerCapture(e.pointerId);
        el.style.transition = 'none';
    });

    el.addEventListener('pointermove', e => {
        if (!drag) return;
        x = Math.min(Math.max(ox + e.clientX - sx, -baseL), innerWidth - baseL - pw);
        y = Math.min(Math.max(oy + e.clientY - sy, -baseT), innerHeight - baseT - ph);
        el.style.transform = `translate(${x}px, ${y}px)`;
    });

    const end = () => {
        if (!drag) return;
        drag = false;
        el.style.cursor = 'grab';
        x = 0; y = 0;
        el.style.transition = 'transform .5s cubic-bezier(.2,1.4,.4,1)';   // [UBAH] .5s = kecepatan memantul
        el.style.transform = 'translate(0px, 0px)';
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    
    // ===== gaya di bawahTURNSTILE =====
(() => {
  const NS = "http://www.w3.org/2000/svg";
  const radar = document.getElementById("sm-radar");
  const KERAPATAN = 70;   // makin kecil = jarak makin jauh
  const TEBAL = 1;        // makin besar = makin tebal
  const gaya = [[1.5, .3], [2.2, .5], [3, .7]];   // [tebal, opacity]

  [[47.3,128.1,48.2], [78.4,71.4,34], [169.1,68.9,75], [253.5,118,62.5]]
  .forEach(([cx, cy, r]) => {
    const group = document.createElementNS(NS, "g");
    group.style.transformOrigin = `${cx}px ${cy}px`;

    const d = ["", "", ""];
    const total = Math.round(KERAPATAN * r / 70);
    for (let i = 0; i < total; i++) {
      const a = (i / total) * Math.PI * 2;
      const len = Math.random() < 0.15 ? Math.random() * 5 + 3 : Math.random() * 1.5 + 0.5;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      const dx = -Math.sin(a) * len / 2, dy = Math.cos(a) * len / 2;
      d[Math.floor(Math.random() * 3)] +=
        `M${(x - dx).toFixed(1)} ${(y - dy).toFixed(1)}L${(x + dx).toFixed(1)} ${(y + dy).toFixed(1)}`;
    }

    gaya.forEach(([w, o], i) => {
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", d[i]);
      path.setAttribute("stroke-width", w * TEBAL);
      path.setAttribute("stroke-opacity", o);
      group.appendChild(path);
    });
    radar.appendChild(group);
  });
})();
    // ----- tombol outline -----
    const btn = document.getElementById('loginBtn');
const wrap = btn.closest('.btn-adaptive-wrap');

function syncDisabledOutline() {
  wrap.classList.toggle('is-disabled', btn.disabled);
}

syncDisabledOutline();

function syncDisabledBorderColor(btn, bgSource) {
  if (!btn || !bgSource) return;

  if (!btn.disabled) {
    btn.style.borderColor = '';
    return;
  }

  const bRect = btn.getBoundingClientRect();
  const sRect = bgSource.getBoundingClientRect();
  if (!bRect.width || !bRect.height || !sRect.width || !sRect.height) return;

  // Hitung koordinat area tombol relatif terhadap elemen latar belakang
  const natW = bgSource.naturalWidth || bgSource.width || sRect.width;
  const natH = bgSource.naturalHeight || bgSource.height || sRect.height;

  const sx = Math.max(0, Math.min(natW - 1, ((bRect.left - sRect.left) / sRect.width) * natW));
  const sy = Math.max(0, Math.min(natH - 1, ((bRect.top - sRect.top) / sRect.height) * natH));
  const sw = Math.max(1, Math.min(natW - sx, (bRect.width / sRect.width) * natW));
  const sh = Math.max(1, Math.min(natH - sy, (bRect.height / sRect.height) * natH));

  const sampleCvs = document.createElement('canvas');
  sampleCvs.width = 16;
  sampleCvs.height = 8;
  const ctx = sampleCvs.getContext('2d');

  try {
    ctx.drawImage(bgSource, sx, sy, sw, sh, 0, 0, sampleCvs.width, sampleCvs.height);
    const data = ctx.getImageData(0, 0, sampleCvs.width, sampleCvs.height).data;

    let r = 0, g = 0, b = 0, count = 0;
    for (let i = 0; i < data.length; i += 4) {
      // Abaikan piksel transparan jika ada
      if (data[i + 3] === 0) continue;
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      count++;
    }

    if (count > 0) {
      const avgR = Math.round(r / count);
      const avgG = Math.round(g / count);
      const avgB = Math.round(b / count);
      btn.style.borderColor = `rgb(${avgR}, ${avgG}, ${avgB})`;
    }
  } catch (err) {
    // Jika gambar berasal dari domain lain tanpa izin CORS, gunakan warna cadangan
    btn.style.borderColor = 'rgba(255, 255, 255, 0.4)';
  }
}

    
    // ----- 2c. Glow berwarna di sekeliling kotak QR -----
    // dur = lama animasi (ms). Mengembalikan Promise yang selesai saat glow habis.
    function qrGlow(box, dur = 2400) {
        let done; const finished = new Promise(r => done = r);
        cancelAnimationFrame(box._qrRaf);
        box.querySelectorAll('.qr-layer').forEach(e => e.remove());
        const mk = c => { const d = document.createElement('div'); d.className = 'qr-layer ' + c; box.appendChild(d); return d; };
        const layers = [mk('qr-a1'), mk('qr-a2'), mk('qr-outline')];

        const PAL = [[16,185,129],[167,139,250],[59,130,246]];   // [UBAH] 3 warna glow (hijau, ungu, biru)
        const HEAD_SOFT = 110, TAIL_SOFT = 60, CYCLE = 9000, E = .78;
        const col = pos => { pos = ((pos%3)+3)%3; const i = Math.floor(pos), f = pos-i, a = PAL[i], b = PAL[(i+1)%3]; return a.map((v,k) => Math.round(v+(b[k]-v)*f)); };
        const grad = (ang, k, body, h, tl) => {
            const tS = E - tl, set = new Set([0,h*.25,h*.5,h*.75,h,.2,.3,.45,tS,tS+tl/2,E,1]);
            const xs = [...set].filter(x => x>=0 && x<=1).sort((a,b) => a-b);
            const s = xs.map(x => {
                const r = Math.min(1,x/h), ramp = r*r*(3-2*r);
                const t = x<=tS ? 1 : x<E ? 1-(x-tS)/tl : 0, tail = t*t*(3-2*t);
                const c = col(k+x*2.2);
                return `rgba(${c[0]},${c[1]},${c[2]},${(body(x)*ramp*tail).toFixed(3)}) ${(x*100).toFixed(2)}%`;
            });
            return `conic-gradient(from ${ang}deg,${s.join(',')})`;
        };
        const outB = x => 1 - .2*Math.min(1,x/E);
        const auraB = m => x => m*Math.max(0,1-x/E);
        const h = .002 + HEAD_SOFT/100*.25, tl = .02 + TAIL_SOFT/100*.3;

        const t0 = performance.now();
        (function tick(t) {
            const d = t - t0, u = Math.min(1, d/dur), s = u*u*(3-2*u);
            const op = Math.min(1, u/.1, (1-u)/.15);
            box.style.setProperty('--go', grad(s*360, (d/CYCLE*3)%3, outB, h, tl));
            box.style.setProperty('--g1', grad(s*360, (d/CYCLE*3)%3, auraB(.8), h, tl));
            box.style.setProperty('--g2', grad(s*360, (d/CYCLE*3)%3, auraB(.7), h, tl));
            layers.forEach(l => l.style.opacity = Math.max(0, op));
            if (u < 1) box._qrRaf = requestAnimationFrame(tick);
            else { layers.forEach(l => l.remove()); done(); }
        })(t0);
        return finished;
    }

    // ----- 2d. Animasi tinggi panel saat isinya berganti -----
    // change() = fungsi yang mengubah isi panel; tinggi panel bergeser halus.
    function morph(change, bebas) {
        var h0 = glass.offsetHeight;
        change();
        var h1 = glass.offsetHeight;
        if (h0 === h1) return;
        if (!bebas) glass.style.overflow = 'hidden';
        glass.style.height = h0 + 'px';
        glass.offsetHeight; // paksa browser membaca tinggi awal
        glass.style.transition = 'height .45s cubic-bezier(.4,0,.2,1)';   // [UBAH] .45s = kecepatan
        glass.style.height = h1 + 'px';
        setTimeout(function () {
            glass.style.height = glass.style.transition = glass.style.overflow = '';
        }, 480);
    }


    // =================================================================
    // 3. FUNGSI SETUP BOT
    // =================================================================

    // ----- 3a. STUB BACKEND: ganti isi 3 fungsi ini dengan panggilan ke botmu [JAGA] -----
    function apiRequestPairingCode(number) {
        // number = nomor tanpa 0 depan, mis. "8123456789" (tambahkan "62" di depan saat dikirim ke bot)
        return new Promise(function (r) { setTimeout(function () { r({ code: 'ABCD1234' }); }, 900); });
    }
    function apiRequestQr() {
        // kembalikan string QR dari event connection.update (Baileys)
        return new Promise(function (r) { setTimeout(function () { r({ qr: 'DEMO-QR-STRING' }); }, 900); });
    }
    function apiDisconnect() {
        return Promise.resolve();
    }

    // ----- 3b. ELEMEN & KEADAAN -----
    var $ = function (id) { return document.getElementById(id); };
    var glass = $('glassCard'), loginView = $('loginView'), setupView = $('setupView');
    var seg = $('methodSeg'), actionBtn = $('actionBtn'), note = $('setupNote');
    var phoneInput = $('phoneInput'), phoneField = phoneInput.parentNode;
    var panes = {
        input: $('paneInput'), qrIdle: $('paneQrIdle'), code: $('paneCode'),
        qr: $('paneQr'), done: $('paneDone')
    };

    // method: 'code' | 'qr'
    // phase : 'idle' | 'loading' | 'waiting' | 'expired' | 'connected'
    var st = { method: 'code', phase: 'idle', number: '', code: '', qr: '', left: 0, timer: null };

    // ----- 3c. UTIL -----
    // Rapikan nomor: buang huruf, buang awalan 62 dan 0
    function normalize(v) {
        var n = String(v).replace(/\D/g, '');
        if (n.indexOf('62') === 0) n = n.slice(2);
        return n.replace(/^0+/, '');
    }
    function fmtTime(s) { return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }

    // Tulisan di bawah tombol: "Gunakan metode lain, ..."
    function renderNote() {
        var other = st.method === 'code' ? 'qr' : 'code';
        var label = other === 'qr' ? 'gunakan QR code' : 'gunakan pairing code';   // [UBAH] teks
        note.innerHTML = 'Gunakan metode lain, <a href="#" class="switch-link" data-method="' + other + '">' + label + '</a>';
    }
    function setError(msg) {
        if (msg) note.textContent = msg; else renderNote();
        note.classList.toggle('error', !!msg);
        phoneField.classList.toggle('error', !!msg);
    }

    function stopTimer() { clearInterval(st.timer); st.timer = null; }
    function startTimer(ttl) {
        stopTimer();
        st.left = ttl;
        st.phase = 'waiting';
        st.timer = setInterval(function () {
            st.left--;
            if (st.left <= 0) { stopTimer(); st.phase = 'expired'; }
            render();
        }, 1000);
    }

    // ----- 3d. RENDER (menampilkan keadaan ke layar) -----
    function renderCode() {
        var box = $('codeBoxes'), c = st.code || '········';
        var html = '';
        for (var i = 0; i < 8; i++) {
            if (i === 4) html += '<span class="dash">-</span>';
            html += '<span class="box">' + c.charAt(i) + '</span>';
        }
        box.innerHTML = html;
        box.classList.toggle('expired', st.phase === 'expired');
    }

    function render() {
        var m = st.method, p = st.phase;
        seg.setAttribute('data-method', m);
        seg.classList.toggle('locked', p === 'loading' || p === 'waiting' || p === 'connected');
        if (!note.classList.contains('error')) renderNote();
        note.classList.toggle('locked', seg.classList.contains('locked'));
        phoneInput.disabled = p !== 'idle';

        // Pilih bagian mana yang tampil
        var show = 'input';
        if (p === 'connected') show = 'done';
        else if (p === 'idle') show = m === 'code' ? 'input' : 'qrIdle';
        else show = m === 'code' ? 'code' : 'qr';
        Object.keys(panes).forEach(function (k) { panes[k].hidden = k !== show; });

        if (m === 'code') renderCode();

        // [UBAH] teks pewaktu
        $('codeTimer').textContent = p === 'loading' ? 'Memuat…' : p === 'expired' ? 'Kedaluwarsa' : 'Berlaku ' + fmtTime(st.left);
        $('qrTimer').textContent = p === 'loading' ? 'Memuat…' : p === 'expired' ? 'Kedaluwarsa' : 'Berlaku ' + fmtTime(st.left);
        $('qrBox').classList.toggle('expired', p === 'expired');

        // [UBAH] teks tombol utama sesuai keadaan
        var label = {
            idle: m === 'code' ? 'Minta Kode' : 'Tampilkan QR',
            loading: 'Memuat…',
            waiting: m === 'code' ? 'Salin Kode' : 'Muat Ulang',
            expired: m === 'code' ? 'Minta Kode Baru' : 'Muat Ulang',
            connected: 'Putuskan'
        }[p];
        actionBtn.textContent = label;
        actionBtn.disabled = p === 'loading';
    }

    function drawQr(text) {
        var box = $('qrBox');
        box.innerHTML = '';
        if (window.QRCode) {
            new QRCode(box, { text: text, width: 150, height: 150, colorDark: '#000000', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
        } else {
            box.textContent = text; // cadangan jika library gagal dimuat
        }
    }

    // ----- 3e. AKSI -----
    function startCode() {
        var n = normalize(phoneInput.value || st.number);
        if (n.length < 8 || n.length > 13) { setError('Nomor tidak valid. Contoh: 8123456789'); return; }
        setError('');
        st.number = n; st.code = ''; st.phase = 'loading'; render();
        apiRequestPairingCode(n).then(function (res) {
            st.code = String(res.code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8);
            startTimer(CODE_TTL); render();
        }).catch(function () { st.phase = 'idle'; setError('Gagal meminta kode. Coba lagi.'); render(); });
    }

    function startQr() {
        setError('');
        var box = $('qrBox');
        st.phase = 'loading'; box.innerHTML = ''; box.classList.add('loading'); morph(render);

        // Tunggu 2 frame, lalu jalankan glow
        var nextFrames = new Promise(function (r) {
            requestAnimationFrame(function () { requestAnimationFrame(r); });
        }).then(function () { return qrGlow(box); });

        // QR tampil setelah data dari bot dan glow sama-sama selesai
        Promise.all([apiRequestQr(), nextFrames]).then(function (r) {
            box.classList.remove('loading');
            box.classList.add('unveil');
            st.qr = r[0].qr; drawQr(r[0].qr);
            startTimer(QR_TTL); render();
            setTimeout(function () { box.classList.remove('unveil'); }, 700);
        }).catch(function () {
            box.classList.remove('loading');
            st.phase = 'idle'; setError('Gagal membuat QR. Coba lagi.'); render();
        });
    }

    function copyCode() {
        var text = st.code.slice(0, 4) + '-' + st.code.slice(4);
        var done = function () {
            var old = actionBtn.textContent;
            actionBtn.textContent = 'Tersalin ✓';   // [UBAH] teks setelah menyalin
            setTimeout(function () { if (st.phase === 'waiting') actionBtn.textContent = old; }, 1200);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, done);
        else done();
    }

    function disconnect() {
        apiDisconnect().then(function () {
            stopTimer(); st.phase = 'idle'; st.code = ''; phoneInput.value = ''; setError(''); render();
        });
    }

    // Tombol utama: aksinya tergantung keadaan sekarang
    function onAction() {
        var p = st.phase, m = st.method;
        if (p === 'idle' || p === 'expired') return m === 'code' ? startCode() : startQr();
        if (p === 'waiting') return m === 'code' ? copyCode() : startQr();
        if (p === 'connected') return disconnect();
    }

    // ----- 3f. API PUBLIK (dipanggil dari luar file ini) [JAGA] -----

    // Tampilkan kartu setup. Dipanggil script login di HTML setelah login berhasil.
    function showSetup() {
        loginView.hidden = true; setupView.hidden = false;
        glass.classList.add('is-setup');
        render();
    }
    // Panggil saat bot melaporkan koneksi berhasil. number = nomor yang tertaut.
    function onConnected(number) {
        stopTimer(); st.phase = 'connected';
        $('doneNumber').textContent = number ? '+' + String(number).replace(/\D/g, '') : '';
        render();
    }
    window.BecomeBot = { showSetup: showSetup, onConnected: onConnected, morph: morph };

    // ----- 3g. EVENT (sentuhan / ketikan pengguna) [JAGA] -----
    // Pilih Pairing Code / Scan QR
    seg.addEventListener('click', function (e) {
        var b = e.target.closest('.seg-btn');
        if (!b || seg.classList.contains('locked')) return;
        st.method = b.getAttribute('data-method');
        st.phase = 'idle'; setError(''); render();
    });
    // Tombol utama
    actionBtn.addEventListener('click', onAction);
    // Kolom nomor: hanya angka, Enter = tekan tombol
    phoneInput.addEventListener('input', function () {
        phoneInput.value = phoneInput.value.replace(/\D/g, '');
        if (note.classList.contains('error')) setError('');
    });
    phoneInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') onAction(); });
    // Mode uji: tombol Google langsung membuka setup
    if (DEMO_MODE) $('loginBtn').addEventListener('click', showSetup);
    // Link "gunakan metode lain" di bawah tombol
    note.addEventListener('click', function (e) {
        var a = e.target.closest('.switch-link');
        if (!a) return;
        e.preventDefault();
        if (seg.classList.contains('locked')) return;
        st.method = a.getAttribute('data-method');
        st.phase = 'idle'; setError(''); render();
    });

})();
