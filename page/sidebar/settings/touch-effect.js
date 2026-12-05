// style/touch-effect.js — pengatur efek sentuhan.
// - Memuat file efek di style/touch/ (urut sesuai ORDER)
// - Menjalankan efek pilihan (tersimpan di localStorage, berlaku di semua halaman)
// - Mengisi menu "Touch Effect" di Settings: daftar efek + preview live per efek
// Tambah efek baru: buat style/touch/efek-3.js lalu tambahkan 'efek-3' ke ORDER.
(function () {
  const KEY = 'sm-touch-effect';
  const ORDER = ['efek-1', 'efek-2'];
  const DEFAULT = 'efek-2';
  const BASE = document.currentScript ? document.currentScript.src : '';

  let mainInst = null;
  let mainCanvas = null;
  let previews = [];

  function registry() { return window.smTouchEffects || {}; }
  function available() { return ORDER.filter(function (id) { return registry()[id]; }); }

  function getChoice() {
    let v = null;
    try { v = localStorage.getItem(KEY); } catch (e) {}
    const list = available();
    if (list.indexOf(v) > -1) return v;
    return list.indexOf(DEFAULT) > -1 ? DEFAULT : list[0];
  }

  function setChoice(id) {
    try { localStorage.setItem(KEY, id); } catch (e) {}
  }

  // ----- efek utama (seluruh layar) -----
  function stopMain() {
    if (mainInst) { try { mainInst.destroy(); } catch (e) {} mainInst = null; }
    if (mainCanvas) { mainCanvas.remove(); mainCanvas = null; }
  }

  function startMain() {
    stopMain();
    const id = getChoice();
    if (!id) return;
    mainCanvas = document.createElement('canvas');
    mainCanvas.id = 'fxCanvas';
    document.body.appendChild(mainCanvas);
    try {
      mainInst = registry()[id].create(mainCanvas, {
        // sentuhan di kotak preview tidak memicu efek layar penuh
        ignore: function (e) { return !!(e.target && e.target.closest && e.target.closest('.te-box')); }
      });
    } catch (err) {
      console.error('Efek sentuhan gagal dijalankan:', err);
    }
  }

  // ----- preview di Settings -----
  function unmountPreviews() {
    previews.forEach(function (p) { try { p.destroy(); } catch (e) {} });
    previews = [];
  }

  function refreshLabels(holder) {
    const cur = getChoice();
    holder.querySelectorAll('.te-item').forEach(function (item) {
      const on = item.dataset.id === cur;
      item.classList.toggle('selected', on);
      item.querySelector('.te-use').textContent = on ? 'Dipakai' : 'Pakai';
    });
  }

  function mountPreviews() {
    unmountPreviews();
    const holder = document.getElementById('touch-settings');
    if (!holder) return;

    holder.innerHTML = available().map(function (id) {
      return '<div class="te-item" data-id="' + id + '">' +
        '<div class="te-head">' +
          '<span class="te-name">' + registry()[id].name + '</span>' +
          '<button type="button" class="te-use">Pakai</button>' +
        '</div>' +
        '<div class="te-box"><canvas></canvas><span class="te-hint">Sentuh / geser di sini</span></div>' +
      '</div>';
    }).join('');

    holder.querySelectorAll('.te-item').forEach(function (item) {
      const box = item.querySelector('.te-box');
      try {
        previews.push(registry()[item.dataset.id].create(box.querySelector('canvas'), { preview: true, target: box }));
      } catch (err) {
        console.error('Preview gagal:', err);
      }
    });

    holder.onclick = function (e) {
      const btn = e.target.closest('.te-use');
      if (!btn) return;
      setChoice(btn.closest('.te-item').dataset.id);
      startMain();
      refreshLabels(holder);
    };
    refreshLabels(holder);
  }

  // dipanggil settings-panel.js tiap pindah menu (id) dan saat panel ditutup (null)
  window.smTouch = {
    onTab: function (id) {
      if (id === 'touch') mountPreviews();
      else unmountPreviews();
    }
  };

  // ----- muat file efek secara berurutan, lalu jalankan -----
  function loadAll(done) {
    let i = 0;
    (function next() {
      if (i >= ORDER.length) return done();
      const s = document.createElement('script');
      s.src = new URL(ORDER[i++] + '.js', BASE).href;
      s.onload = next;
      s.onerror = next;   // satu file gagal, yang lain tetap jalan
      document.body.appendChild(s);
    })();
  }

  loadAll(startMain);
})();
