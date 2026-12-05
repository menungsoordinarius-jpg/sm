// generate-btn.js — efek tombol "become a bot" (glow + partikel).
// Dimuat otomatis oleh script.js, setelah tombolnya dibuat.

(function () {

    const current = document.body.dataset.page || 'home';
    const wrapper = document.querySelector('.button-wrapper');
    const button = document.querySelector('.generate-btn');
    const geminiColors = ['#4285f4', '#9b51e0', '#e91e63', '#f4b400', '#ffffff'];
    let geminiTimeout = null;

    function triggerGeminiEffect() {
        wrapper.classList.add('active-effect');
        if (geminiTimeout) clearTimeout(geminiTimeout);
        geminiTimeout = setTimeout(function () {
            wrapper.classList.remove('active-effect');
        }, 3000);
    }

    button.addEventListener('click', function (e) {
        e.preventDefault();          // tahan dulu, biar efeknya sempat terlihat
        triggerGeminiEffect();

        // posisi sentuhan dihitung terhadap wrapper supaya partikel tidak terpotong
        const rect = wrapper.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const clickY = e.clientY - rect.top;

        for (let i = 0; i < 15; i++) {
            const sparkle = document.createElement('span');
            sparkle.classList.add('sparkle-particle');
            sparkle.style.left = clickX - 2.5 + 'px';
            sparkle.style.top = clickY - 2.5 + 'px';

            const color = geminiColors[Math.floor(Math.random() * geminiColors.length)];
            sparkle.style.backgroundColor = color;
            sparkle.style.boxShadow = '0 0 8px ' + color + ', 0 0 15px ' + color;

            const angle = Math.random() * Math.PI * 2;
            const distance = 50 + Math.random() * 90;
            sparkle.style.setProperty('--mx', Math.cos(angle) * distance + 'px');
            sparkle.style.setProperty('--my', Math.sin(angle) * distance + 'px');

            wrapper.appendChild(sparkle);
            setTimeout(function () { sparkle.remove(); }, 1500);
        }

        // pindah halaman setelah 700 ms (kecuali sudah di halaman itu)
        if (current !== 'become_a_bot') {
            setTimeout(function () {
                window.location.href = button.getAttribute('href');
            }, 700);
        }
    });

    button.addEventListener('touchstart', function () {
        wrapper.classList.add('active-effect');
    }, { passive: true });

    button.addEventListener('touchend', triggerGeminiEffect, { passive: true });

})();
