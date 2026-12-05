// JavaScript khusus halaman profile.
// Navbar dan sidebar sudah ditangani script.js,
// jadi tulis di sini hanya kode yang dipakai halaman ini saja.
const avatar = document.getElementById('avatar');
  const file = document.getElementById('file');

  // Satu fungsi untuk semua sumber foto
  function setAvatar(url) {
    avatar.src = url || 'https://i.pravatar.cc/300?img=12';
  }

  // 1. Upload: klik lingkaran -> pilih foto
  avatar.onclick = () => file.click();
    file.onchange = async () => {
    const f = file.files[0];
    if (!f) return;
    if (!window.SMAuth || !SMAuth.user) { alert('Login dulu di halaman Become a Bot.'); return; }
    setAvatar(URL.createObjectURL(f)); // tampil langsung
    try { setAvatar(await SMAuth.uploadAvatar(f)); }
    catch (e) { alert('Gagal upload: ' + e.message); }
  };

  // 2. Foto demo
  document.getElementById('demo').onclick = () =>
    setAvatar('https://i.pravatar.cc/300?img=5');

  // 3. Dari login: panggil setelah login berhasil
  // contoh Google/Firebase: setAvatar(user.photoURL);
  // contoh Supabase: setAvatar(user.user_metadata.avatar_url);

  setAvatar(); // tampilan awal
  
  function setProfile(name, username) {
  document.getElementById('name').textContent = name || 'User 1';
  document.getElementById('username').textContent = '@' + (username || 'user1');
}


  
  avatar.crossOrigin = 'anonymous'; // wajib agar warna piksel bisa dibaca

avatar.onload = () => {
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const ctx = c.getContext('2d');
    ctx.drawImage(avatar, 0, 0, 1, 1); // foto diperkecil jadi 1 piksel = warna rata-rata
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    avatar.style.borderColor = `rgb(${r}, ${g}, ${b})`;
  } catch (e) {
    avatar.style.borderColor = '#888'; // fallback kalau gagal dibaca
  }
};

function syncUser() {
  const A = window.SMAuth;
  if (!A || !A.user) return;
  setAvatar(A.avatarOf(A.user));
  setProfile(A.nameOf(A.user), (A.user.email || '').split('@')[0]);
}
if (window.SMAuth) syncUser();
window.addEventListener('smauth-ready', syncUser);
window.addEventListener('smauth-change', syncUser);
document.getElementById('logout').onclick = () => window.SMAuth && SMAuth.logout();