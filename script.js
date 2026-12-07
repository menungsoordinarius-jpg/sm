// script.js — navbar dan sidebar ditulis SEKALI di sini.
// Dipanggil di akhir <body> semua halaman.
//
// Tiap halaman wajib punya dua atribut di <body>:
//   data-page="..."  → nama halaman (untuk menandai menu yang aktif)
//   data-root="..."  → jalan dari halaman itu menuju folder utama
//                      (index.html: kosong, halaman di page/x/y/: "../../../")

(function () {

    const root = document.body.dataset.root || '';
    const current = document.body.dataset.page || 'home';
    
        // PWA: manifest + service worker
    const mf = document.createElement('link');
    mf.rel = 'manifest';
    mf.href = root + 'manifest.webmanifest';
    document.head.appendChild(mf);

    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
        navigator.serviceWorker.register(root + 'sw.js');
    }

    // ===== Matikan zoom di semua halaman =====
    let vp = document.querySelector('meta[name="viewport"]');
    if (!vp) {
        vp = document.createElement('meta');
        vp.name = 'viewport';
        document.head.appendChild(vp);
    }
    vp.content = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no';

    // iOS Safari: blokir cubit (pinch) dan zoom gesture
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (ev) {
        document.addEventListener(ev, function (e) { e.preventDefault(); });
    });

       // ===== Progress bar loading =====
    const bar = document.getElementById('load-bar') || document.createElement('div');
    bar.id = 'load-bar';
    document.body.appendChild(bar);
    
    // Waktu mulai loading (dari klik di halaman lama, atau saat halaman ini dibuka)
    const mulai = Number(sessionStorage.getItem('bar-mulai')) || Date.now();
    sessionStorage.removeItem('bar-mulai');
    // Lebih dari 1,5 detik: bar berubah jadi biru
        const lambatTimer = setTimeout(function () {
        void bar.offsetWidth;          // pastikan bar sudah tergambar, baru biru menyapu
        bar.classList.add('lambat');
    }, Math.max(0, 1000 - (Date.now() - mulai)));
    let timer;
    let berjalan = false;

    // Posisi bar saat ini (persen), termasuk saat sedang beranimasi
    function pos() {
        return bar.getBoundingClientRect().width / window.innerWidth * 100;
    }

    // Naik ke persen tertentu, TIDAK PERNAH mundur
    function naik(percent) {
        if (percent <= pos()) return;
        berjalan = true;
        bar.style.transition = '';
        bar.style.opacity = 1;
        bar.style.width = percent + '%';
    }

    // Muncul LANGSUNG (tanpa fade) di posisi awal, lalu merayap pelan ke 85%
    function rayap(dari) {
        berjalan = true;
        bar.style.transition = 'none';
        bar.style.opacity = 1;
        bar.style.width = dari + '%';
        void bar.offsetWidth;
        bar.style.transition = 'width 10s cubic-bezier(.1,.6,.2,1)';
        bar.style.width = '85%';
    }

    // Halaman baru setelah klik menu: lanjut dari posisi terakhir bar
    const lanjut = sessionStorage.getItem('bar-lanjut');
    if (lanjut) {
        sessionStorage.removeItem('bar-lanjut');
        rayap(Number(lanjut) || 15);
    } else {
        // Buka langsung / refresh: bar muncul hanya kalau lambat (> 150 ms)
        timer = setTimeout(function () { if (!berjalan) naik(30); }, 150);
    }

    document.addEventListener('readystatechange', function () {
        if (document.readyState === 'interactive' && berjalan) naik(70);
    });

        window.addEventListener('load', function() {
        clearTimeout(lambatTimer);
        clearTimeout(timer);
        if (!berjalan) return;
        // Kalau loading sudah lewat batas, pastikan biru terpasang
        if (Date.now() - mulai > 1000) bar.classList.add('lambat');
        naik(100);
        // Beri waktu biru menyapu dulu (0,8 detik) sebelum bar memudar
        const tunggu = bar.classList.contains('lambat') ? 900 : 250;
        setTimeout(function() { bar.style.opacity = 0; }, tunggu);
        setTimeout(function() {
            bar.style.transition = 'none';
            bar.style.width = '0';
            bar.classList.remove('lambat');
            berjalan = false;
        }, tunggu + 350);
    });

    // Simpan posisi bar saat halaman ditinggalkan
    window.addEventListener('pagehide', function () {
        if (berjalan) sessionStorage.setItem('bar-lanjut', Math.round(pos()));
    });

    // Tombol kembali: bersihkan bar yang tersangkut
    window.addEventListener('pageshow', function (e) {
        if (e.persisted) {
            bar.style.transition = 'none';
            bar.style.opacity = 0;
            bar.style.width = '0';
            berjalan = false;
            sessionStorage.removeItem('bar-lanjut');
            bar.classList.remove('lambat');
        }
    });

    // Klik menu: bar LANGSUNG muncul dan terus berjalan sampai halaman baru selesai
    document.addEventListener('click', function (e) {
        if (e.target.closest('a[href$="settings.html"]')) return;   // link Settings hanya membuka panel Settings yang diabaikan  // Settings dan klik lain yang tidak pindah halaman diabaikan
        const a = e.target.closest('a[href]');
        if (!a || a.target === '_blank' || e.ctrlKey || e.metaKey) return;
        if (a.origin !== location.origin || a.pathname === location.pathname) return;
                // Tombol "become a bot" menahan pindah halaman 700 ms, jeda itu tidak dihitung
        const tahan = a.classList.contains('generate-btn') ? 700 : 0;
        sessionStorage.setItem('bar-mulai', Date.now() + tahan);
        rayap(15);
        sessionStorage.setItem('bar-mulai', Date.now());
    });
    
    // [id, alamat dari folder utama, tulisan menu]
    const navbarLinks = [
    ['home', 'index.html', 'Home', 'home'],
    ['community', 'page/navbar/community/community.html', 'Community', 'community'],
    ['discover', 'page/navbar/Discover/discover.html', 'Discover', 'discover'],
    ['footage', 'page/navbar/footage/footage.html', 'Footage', 'footage']
];
    
    function sidebarLink(item) {
    return '<a href="' + root + item[1] + '"' +
           (item[0] === current ? ' class="active"' : '') +
           ' title="' + item[2] + '">' + item[3] +
           '<span class="side-label">' + item[2] + '</span></a>';
}

// Ikon SVG (garis, warna ikut teks)
const ico = (d) => '<svg class="side-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';

// Satu-satunya tempat yang perlu disambungkan ke login asli
const DEMO = false;
function getUser() {
    // Mode demo: buka halaman dengan ?demo=1 (nyala) atau ?demo=0 (mati)
    const q = new URLSearchParams(location.search).get('demo');
    if (q === '1') localStorage.setItem('sm_demo', '1');
    if (q === '0') localStorage.removeItem('sm_demo');

    if (DEMO || localStorage.getItem('sm_demo') === '1') {
        // Foto demo dibuat sendiri (SVG), jadi tidak perlu internet
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
                    '<rect width="100" height="100" fill="#9b72cb"/>' +
                    '<text x="50" y="66" font-size="52" text-anchor="middle" fill="#fff">1</text></svg>';
        return { name: 'User 1', avatar: 'data:image/svg+xml,' + encodeURIComponent(svg) };
    }

    try { return JSON.parse(localStorage.getItem('sm_user')); } catch (e) { return null; }
}

function profileIcon(user) {
    if (user && user.avatar) {
        return '<img class="side-ico side-avatar" src="' + user.avatar.replace(/"/g, '&quot;') +
               '" alt="" referrerpolicy="no-referrer">';
    }
    // Belum login: ikon orang seperti sebelumnya
    return ico('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>');
}
const icons = {
    stats: ico('<path d="M5 20v-8M12 20V5M19 20v-5"/>'),
    settings: '<img class="side-ico" src="' + root + 'assets/icons/settings.svg" alt="">',
    profile: profileIcon(getUser())
};

// Ikon navbar (kelas nav-ico, terpisah dari ikon sidebar)
const navIco = (d) => ico(d).replace('side-ico', 'nav-ico');

const navIcons = {
    home:      navIco('<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>'),
    community: navIco('<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.6 2.7-5.8 6-5.8s6 2.2 6 5.8"/><circle cx="17.2" cy="9" r="2.4"/><path d="M17 14.4c2.5 0 4.4 1.7 4.4 4.6"/>'),
    discover:  navIco('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'),
    footage:   navIco('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10 9v6l5-3z"/>')
};

function navLink(item) {
    return '<a href="' + root + item[1] + '"' +
           (item[0] === current ? ' class="active"' : '') +
           ' title="' + item[2] + '">' + navIcons[item[3]] +
           '<span class="nav-label">' + item[2] + '</span></a>';
}

const sidebarTop = [
    ['dashboard', 'page/sidebar/dashboard/dashboard.html', 'dashboard', icons.stats],
    ['server_stats', 'page/sidebar/server_stats/server_stats.html', 'server stats', icons.stats]
];

const sidebarBottom = [
    ['settings', 'page/sidebar/settings/settings.html', 'Settings', icons.settings],
    ['profile', 'page/sidebar/profile/profile.html', 'Profile', icons.profile]
];

    // Tombol spesial
    const botHref = root + 'page/sidebar/become_a_bot/become_a_bot.html';

    // ----- fungsi bantu untuk memuat file CSS / JS tambahan -----
    function loadCss(href) {
        const l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = root + href;
        document.head.appendChild(l);
    }

    function loadJs(src) {
        const s = document.createElement('script');
        s.src = root + src;
        document.body.appendChild(s);
    }

    // Buat satu link; beri class "active" kalau itu halaman yang sedang dibuka
    function link(item) {
        return '<a href="' + root + item[1] + '"' +
               (item[0] === current ? ' class="active"' : '') + '>' + item[2] + '</a>';
    }

    // CSS tombol spesial dimuat sebelum HTML-nya dibuat
    loadCss('page/sidebar/settings/settings-panel.css');
    loadCss('style/slowmo.css');
    loadCss('style/generate-btn.css');
    loadCss('page/sidebar/settings/touch-effect.css');
    loadCss('style/offline.css');

    const html = `
    <div class="navbar">
        <button class="btn-sidebar" onclick="toggleSidebar()">☰</button>
        <div class="logo">SM</div>
        <div class="menu">
            ${navbarLinks.map(navLink).join('\n')}
        </div>
    </div>

    <div class="overlay" onclick="toggleSidebar()"></div>

    <div class="sidebar">
      <div class="side-main">
        <div class="button-wrapper">
            <div class="mainbtn">
                <a href="${botHref}" class="generate-btn">
                    <span class="btn-text">become a bot</span>
                </a>
            </div>
            <!-- Cahaya latar belakang (ambience lapisan Gemini) -->
            <div class="ambient-glow"></div>
        </div>
        
        ${sidebarTop.map(sidebarLink).join('\n')}

            <div class="sidebar-bottom">
            ${sidebarBottom.map(sidebarLink).join('\n            ')}
        </div>
      </div>

    </div>`;

    document.body.insertAdjacentHTML('afterbegin', html);
    // ===== Cahaya di belakang menu Profile (warna dari foto) =====
    function dominantColor(src, done) {
        const img = new Image();
        img.crossOrigin = 'anonymous';   // wajib supaya foto dari URL luar bisa dibaca
        img.onload = function () {
            try {
                const c = document.createElement('canvas');
                c.width = c.height = 32;
                const ctx = c.getContext('2d');
                ctx.drawImage(img, 0, 0, 32, 32);
                const d = ctx.getImageData(0, 0, 32, 32).data;
                const bins = {};
                for (let i = 0; i < d.length; i += 4) {
                    const r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
                    if (a < 128) continue;
                    const max = Math.max(r, g, b), min = Math.min(r, g, b);
                    if (max < 40 || min > 220) continue;   // buang hitam & putih
                    const w = 1 + (max - min) / 64;        // warna pekat dihitung lebih berat
                    const k = (r >> 4) + ',' + (g >> 4) + ',' + (b >> 4);
                    const o = bins[k] || (bins[k] = { n: 0, r: 0, g: 0, b: 0 });
                    o.n += w; o.r += r * w; o.g += g * w; o.b += b * w;
                }
                let best = null;
                for (const k in bins) if (!best || bins[k].n > best.n) best = bins[k];
                done(best ? [Math.round(best.r / best.n), Math.round(best.g / best.n), Math.round(best.b / best.n)] : null);
            } catch (e) { done(null); }
        };
        img.onerror = function () { done(null); };
        img.src = src;
    }

    const glowUser = getUser();
    const glowSidebar = document.querySelector('.sidebar');
    if (glowUser && glowUser.avatar && glowSidebar) {
        dominantColor(glowUser.avatar, function (rgb) {
            glowSidebar.style.setProperty('--glow', (rgb || [66, 133, 244]).join(','));
            glowSidebar.classList.add('has-glow');
        });
    }
    // ===== Buka / tutup sidebar (HP) =====
    const sidebar = document.querySelector('.sidebar');
    const overlay = document.querySelector('.overlay');

    window.toggleSidebar = function () {
        sidebar.classList.toggle('open');
        overlay.classList.toggle('show');
    };
    
    // Kalau layar diputar, tutup sidebar supaya latar gelap tidak tersangkut
window.matchMedia('(orientation: portrait)').addEventListener('change', function () {
    sidebar.classList.remove('open');
    overlay.classList.remove('show');
});

    // JavaScript tombol spesial dimuat SETELAH tombolnya ada di halaman
    loadJs('page/sidebar/settings/settings-panel.js');
    loadJs('style/slowmo.js');
    loadJs('style/generate-btn.js');
    loadJs('page/sidebar/settings/touch-effect.js');
    loadJs('auth.js');
    loadJs('style/offline.js');
    loadJs('style/cursor-build.js');

})();