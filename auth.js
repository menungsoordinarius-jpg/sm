// auth.js — login Supabase + foto profil. Dimuat otomatis oleh script.js.
(function () {
    const SUPABASE_URL = 'https://bafbfqxhtwhptrcvzpne.supabase.co';
    const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJhZmJmcXhodHdocHRyY3Z6cG5lIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3MTM4MjYsImV4cCI6MjExMjI4OTgyNn0.ngnI6L59ELeo_9lBoSS9b0JtcLiiA1Jc_2Xl-U2LE8Q';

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
            loginEmail: (e, p, t) => sb.auth.signInWithPassword({ email: e, password: p, options: { captchaToken: t } }),
    signup: (e, p, t) => sb.auth.signUp({ email: e, password: p, options: { captchaToken: t } }),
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
            },
async getProfile(id) {
    const r = await sb.from('profiles').select('*').eq('id', id).maybeSingle();
    return r.data;
},
// Username dianggap bebas kalau tidak dipakai orang lain (milik sendiri tidak dihitung)
async usernameFree(name) {
    const me = api.user ? api.user.id : '00000000-0000-0000-0000-000000000000';
    const r = await sb.from('profiles').select('id', { count: 'exact', head: true })
        .eq('username', name).neq('id', me);
    return !r.error && r.count === 0;
},
// Username dari email (tanpa @...). Kalau sudah dipakai: tambah angka 2, 3, 4, ...
// Kalau nama + angka melebihi 20 karakter, ujung nama dipotong supaya angkanya muat.
async makeUsername(email) {
    let base = (email || '').split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (base.length < 3) base += 'user';
    base = base.slice(0, 20);
    let name = base, n = 1;
    while (!(await api.usernameFree(name)) && n < 999) {
        n++;
        const suffix = String(n);
        name = base.slice(0, 20 - suffix.length) + suffix;
    }
    return name;
},
saveProfile(fields) {            // membuat profil (pertama kali)
    return sb.from('profiles').upsert({ id: api.user.id, ...fields });
},
updateProfile(fields) {          // mengubah profil yang sudah ada
    return sb.from('profiles').update(fields).eq('id', api.user.id);
}

        };
let ensuring = false;
async function ensureProfile() {
    if (!api.user || ensuring) return;
    ensuring = true;
    try {
        if (await api.getProfile(api.user.id)) return;
        for (let i = 0; i < 3; i++) { // ulang kalau ada dua orang rebutan username yang sama
            const username = await api.makeUsername(api.user.email);
            const r = await api.saveProfile({
                username: username,
                full_name: nameOf(api.user),
                avatar_url: avatarOf(api.user) || null
            });
            if (!r.error) {
                await sb.auth.updateUser({ data: { username: username } });
                window.dispatchEvent(new Event('smauth-change')); // halaman profile ikut menyegarkan diri
                return;
            }
            if (r.error.code !== '23505') return;
        }
    } finally { ensuring = false; }
}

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
                ensureProfile();
                window.dispatchEvent(new Event('smauth-change'));
                if (_e === 'SIGNED_IN') setTimeout(ensureProfile, 0);
            });
        });
    }

    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
    s.onload = init;
    document.head.appendChild(s);
})();