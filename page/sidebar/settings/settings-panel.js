// settings-panel.js — panel Settings melayang di tengah, di depan halaman yang sedang dibuka.
// Menekan link Settings di sidebar membuka panel ini (tanpa pindah halaman).
// Dimuat otomatis oleh script.js, jadi HTML halaman tidak perlu diubah.

(function () {

  // ===== Daftar menu di dalam panel: tambah satu baris = tambah satu menu =====
  const TABS = [
    { id: 'general',    label: 'General',    html: '<h2>General</h2><p>Isi pengaturan General.</p>' },
    { id: 's', label: 'Appearance', html: '<h2>Appearance</h2><p>Isi pengaturan Appearance.</p>' },
{ id: 'touch',  label: 'Touch Effect', html: '<h2>Touch Effect</h2><div id="touch-settings"></div>' },
{ id: 'cursor', label: 'Cursor Animation', html: '<h2>Cursor Animation</h2><p class="cb-na">Pengaturan ini aktif di halaman yang memakai efek kursor.</p><div id="cursor-settings"></div>' }
  ];

  // ===== Bangun panel =====
  const backdrop = document.createElement('div');
  backdrop.className = 'sp-backdrop';
  backdrop.innerHTML =
    '<div class="sp-panel" role="dialog" aria-modal="true" aria-label="Settings">' +
      '<div class="sp-header">' +
        '<button type="button" class="sp-back">‹ Settings</button>' +
      '</div>' +
      '<div class="sp-body">' +
        '<div class="sp-menu">' +
          TABS.map(function (t, i) {
            return '<button type="button" class="sp-tab' + (i === 0 ? ' active' : '') + '" data-tab="' + t.id + '">' + t.label + '</button>';
          }).join('') +
        '</div>' +
        '<div class="sp-content">' +
          TABS.map(function (t, i) {
            return '<section class="sp-section' + (i === 0 ? ' active' : '') + '" data-tab="' + t.id + '">' + t.html + '</section>';
          }).join('') +
        '</div>' +
      '</div>' +
    '</div>';
  document.body.appendChild(backdrop);

  const backBtn = backdrop.querySelector('.sp-back');

  function showTab(id) {
    backdrop.querySelectorAll('.sp-tab').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tab === id);
    });
    backdrop.querySelectorAll('.sp-section').forEach(function (s) {
      s.classList.toggle('active', s.dataset.tab === id);
    });
    if (window.smTouch) window.smTouch.onTab(id);
  }

  backdrop.querySelectorAll('.sp-tab').forEach(function (b) {
    b.addEventListener('click', function () { showTab(b.dataset.tab); });
  });

  // ===== Buka / tutup =====
  let isOpen = false;
  let pushed = false;     // apakah kita menambah satu entri riwayat (supaya tombol kembali HP menutup panel)
  let hideTimer = null;

  function slowmo(on) {
    if (window.smSlowMo) window.smSlowMo(on);     // efek slow-mo di belakang panel (slowmo.js)
  }

  function openPanel() {
    if (isOpen) return;
    isOpen = true;
    clearTimeout(hideTimer);

    // HP: tutup sidebar dulu supaya tidak menumpuk
    const sidebar = document.querySelector('.sidebar');
    if (sidebar && sidebar.classList.contains('open') && window.toggleSidebar) window.toggleSidebar();

    showTab(TABS[0].id);
    backdrop.style.display = 'flex';
    void backdrop.offsetWidth;                    // paksa render supaya transisi berjalan
    backdrop.classList.add('show');
    backBtn.focus({ preventScroll: true });
    slowmo(true);

    try {
      history.pushState({ smSettings: true }, '');
      pushed = true;
    } catch (e) {
      pushed = false;
    }
  }

  function hidePanel() {
    if (!isOpen) return;
    isOpen = false;
    backdrop.classList.remove('show');
    slowmo(false);
    if (window.smTouch) window.smTouch.onTab(null);
    hideTimer = setTimeout(function () { backdrop.style.display = 'none'; }, 300);
  }

  function closePanel() {
    if (!isOpen) return;
    hidePanel();
    if (pushed) {
      pushed = false;
      history.back();                             // buang entri riwayat yang tadi ditambah
    }
  }

  backBtn.addEventListener('click', closePanel);

  // sentuh area gelap di luar panel
  backdrop.addEventListener('click', function (e) {
    if (e.target === backdrop) closePanel();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen) closePanel();
  });

  // tombol/gestur kembali di HP menutup panel
  window.addEventListener('popstate', function () {
    if (isOpen) {
      pushed = false;
      hidePanel();
    }
  });

  // ===== Link Settings di sidebar membuka panel, bukan pindah halaman =====
  document.addEventListener('click', function (e) {
    const link = e.target.closest && e.target.closest('a[href$="settings.html"]');
    if (!link) return;
    e.preventDefault();
    openPanel();
  }, true);

  window.smSettings = { open: openPanel, close: closePanel };

})();
