(function () {
    const box = document.createElement('div');
    box.className = 'offline-screen';
    box.setAttribute('role', 'status');
    box.innerHTML =
        '<svg class="offline-clouds" viewBox="0 0 1440 420" preserveAspectRatio="none" aria-hidden="true">' +
          '<defs>' +
            '<filter id="oc-cloud" x="-20%" y="-60%" width="140%" height="220%">' +
              '<feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="2" seed="7" result="n"/>' +
              '<feDisplacementMap in="SourceGraphic" in2="n" scale="70"/>' +
              '<feGaussianBlur stdDeviation="16"/>' +
            '</filter>' +
          '</defs>' +
          '<g filter="url(#oc-cloud)">' +
            '<ellipse cx="170"  cy="150" rx="220" ry="60" fill="#5a73d6" opacity=".75"/>' +
            '<ellipse cx="520"  cy="110" rx="130" ry="40" fill="#8a62b8" opacity=".6"/>' +
            '<ellipse cx="920"  cy="160" rx="170" ry="45" fill="#9a68c4" opacity=".65"/>' +
            '<ellipse cx="1220" cy="40"  rx="200" ry="45" fill="#5a73d6" opacity=".7"/>' +
            '<ellipse cx="1180" cy="300" rx="260" ry="50" fill="#4a5fc0" opacity=".5"/>' +
            '<ellipse cx="260"  cy="380" rx="260" ry="50" fill="#3d4aa8" opacity=".5"/>' +
          '</g>' +
        '</svg>' +
        '<div class="offline-stars"></div>' +
        '<div class="offline-text">' +
          '<div class="offline-title">No internet connection</div>' +
          '<div class="offline-sub">WAITING FOR NETWORK</div>' +
        '</div>';
    document.body.appendChild(box);

    const field = box.querySelector('.offline-stars');
    const rand = (a, b) => a + Math.random() * (b - a);

    // Bintang berkelip: tiap selesai satu kelip, pindah ke tempat baru
    function placeStar(s) {
        s.style.left = rand(1, 99) + '%';
        s.style.top = rand(2, 95) + '%';
        const big = Math.random() < 0.25;
        const size = big ? rand(3, 4.5) : rand(1.5, 2.5);
        s.style.setProperty('--s', size + 'px');
        s.style.setProperty('--g', (big ? rand(6, 10) : 2) + 'px');
    }

    for (let i = 0; i < 28; i++) {
        const s = document.createElement('i');
        s.className = 'o-star';
        const t = rand(2.5, 6);
        s.style.setProperty('--t', t + 's');
        s.style.animationDelay = (-rand(0, t)) + 's';
        placeStar(s);
        s.addEventListener('animationiteration', function () { placeStar(s); });
        field.appendChild(s);
    }

    // Bintang jatuh: tempat, sudut, dan jeda acak
    function shoot() {
        const w = field.offsetWidth;
        if (!w) return;
        const el = document.createElement('i');
        el.className = 'o-shoot';
        let angle = rand(10, 35);
        if (Math.random() < 0.3) angle = 180 - angle;
        el.style.width = w * rand(0.10, 0.18) + 'px';
        el.style.left = rand(0, 85) + '%';
        el.style.top = rand(0, 85) + '%';
        el.style.setProperty('--a', angle + 'deg');
        el.style.setProperty('--d', w * rand(0.2, 0.45) + 'px');
        el.style.animationDuration = rand(0.8, 1.6) + 's';
        el.addEventListener('animationend', function () { el.remove(); });
        field.appendChild(el);
    }

    let timer = null;
    function loop() {
        shoot();
        timer = setTimeout(loop, rand(1200, 4200));
    }
    function start() { if (!timer) timer = setTimeout(loop, 600); }
    function stop() {
        clearTimeout(timer);
        timer = null;
        field.querySelectorAll('.o-shoot').forEach(function (e) { e.remove(); });
    }

    function update() {
        const off = !navigator.onLine;
        box.classList.toggle('show', off);
        if (off) start(); else stop();
    }
    window.addEventListener('offline', update);
    window.addEventListener('online', update);
    update();
})();