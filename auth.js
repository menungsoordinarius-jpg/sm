// auth.js — login Supabase + foto profil. Dimuat otomatis oleh script.js.
(function () {
    const SUPABASE_URL = 'https://ISI_PROJECT.supabase.co';
    const SUPABASE_KEY = 'ISI_ANON_KEY';

    const st = document.createElement('style');
    st.textContent = '.side-avatar{width:22px;height:22px;border-radius:50%;object-fit:cover;flex-shrink:0}';
    document.head.appendChild(st);

    const avatarOf = (u) => { const m = (u && u.user_metadata) || {}; return m.custom_avatar || m.avatar_url || m.picture || ''; };
    const nameOf = (u) => { const m = u.user_metadata || {}; return m.full_name || m.name || (u.email || '').split('@')[0] || 'User'; };

    // Ganti ikon Profile di sidebar dengan foto
    function setSidebar(url) {
    const a = document.querySelector('.sidebar a[href*="profile.html"]');
    if (!a || !url) return;
    let img = a.querySelector('.side-avatar');
    if (!img) {
        const ico = a.querySelector('.side-ico');
        if (ico) ico.style.display = 'none';
        img = document.createElement('img');
        img.className = 'side-ico side-avatar';
        img.alt = '';
        a.insertBefore(img, a.firstChild);
    }
    img.src = url;
}

    async function resize(file, size) {
        const bmp = await createImageBitmap(file);
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const s = Math.min(bmp.width, bmp.height);
        c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size);
        return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
    }

    function init() {
        const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
        const api = {
            sb, user: null, avatarOf, nameOf,
            loginGoogle: () => sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } }),
            loginEmail: (e, p) => sb.auth.signInWithPassword({ email: e, password: p }),
            signup: (e, p) => sb.auth.signUp({ email: e, password: p }),
            logout: async () => { await sb.auth.signOut(); localStorage.removeItem('sm_user'); location.reload(); },
            async uploadAvatar(file) {
                const blob = await resize(file, 256);
                const path = api.user.id + '/avatar.jpg';
                const up = await sb.storage.from('avatars').upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
                if (up.error) throw up.error;
                const url = sb.storage.from('avatars').getPublicUrl(path).data.publicUrl + '?t=' + Date.now();
                const r = await sb.auth.updateUser({ data: { custom_avatar: url } });
                if (r.error) throw r.error;
                return url;
            }
        };

        function apply() {
    const u = api.user;
    if (u) {
        // sidebar (script.js) membaca data ini saat halaman dibuka
        localStorage.setItem('sm_user', JSON.stringify({ name: nameOf(u), avatar: avatarOf(u) }));
        setSidebar(avatarOf(u));
    } else {
        localStorage.removeItem('sm_user');
    }
}

        sb.auth.getSession().then(({ data }) => {
            api.user = data.session ? data.session.user : null;
            window.SMAuth = api;
            apply();
            window.dispatchEvent(new Event('smauth-ready'));
            sb.auth.onAuthStateChange((_e, session) => {
                api.user = session ? session.user : null;
                apply();
                window.dispatchEvent(new Event('smauth-change'));
            });
        });
    }

    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
    s.onload = init;
    document.head.appendChild(s);
})();