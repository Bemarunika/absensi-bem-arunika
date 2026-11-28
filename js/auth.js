function switchTab(tab) {
    const formLogin = document.getElementById('form-login');
    const formRegister = document.getElementById('form-register');
    const tabLogin = document.getElementById('tab-login');
    const tabRegister = document.getElementById('tab-register');
    if (tab === 'login') {
        formLogin.classList.remove('hidden'); formRegister.classList.add('hidden');
        tabLogin.className = 'py-2.5 text-sm font-bold rounded-xl bg-white text-amber-900 shadow-sm';
        tabRegister.className = 'py-2.5 text-sm font-semibold rounded-xl text-slate-600 hover:text-slate-900';
    } else {
        formLogin.classList.add('hidden'); formRegister.classList.remove('hidden');
        tabRegister.className = 'py-2.5 text-sm font-bold rounded-xl bg-white text-amber-900 shadow-sm';
        tabLogin.className = 'py-2.5 text-sm font-semibold rounded-xl text-slate-600 hover:text-slate-900';
    }
}
document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (session) redirectByRole(session.user.id);
});
async function redirectByRole(userId) {
    const { data: profile } = await supabaseClient
        .from('profiles')
        .select('role, status_aktif')
        .eq('id', userId)
        .single();

    if (!profile) return;

    if (profile.role === 'admin') {
        window.location.href = 'admin.html';
        return;
    }

    // Cek apakah akun anggota dinonaktifkan admin
    if (profile.status_aktif === false) {
        await supabaseClient.auth.signOut();
        Swal.fire(
            'Akun Dinonaktifkan',
            'Status keanggotaan kamu sedang nonaktif. Hubungi Admin BEM Kabinet Arunika untuk informasi lebih lanjut.',
            'warning'
        );
        const btn = document.getElementById('btn-login');
        if (btn) {
            btn.disabled = false;
            btn.textContent = 'Masuk ke Dashboard →';
        }
        return;
    }

    window.location.href = 'anggota.html';
}
document.getElementById('form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-login');
    btn.disabled = true; btn.textContent = 'Memproses...';
    const email = toInternalEmail(document.getElementById('login-identifier').value);
    const password = document.getElementById('login-password').value;
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) {
        Swal.fire('Gagal Masuk', 'Nama/Username atau password salah.', 'error');
        btn.disabled = false; btn.textContent = 'Masuk ke Dashboard →';
        return;
    }
    await redirectByRole(data.user.id);
});
document.getElementById('form-register').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-register');
    btn.disabled = true; btn.textContent = 'Mendaftarkan...';
    const nama = document.getElementById('reg-nama').value.trim();
    const nim = document.getElementById('reg-nim').value.trim();
    const kementerian = document.getElementById('reg-kementerian').value;
    const password = document.getElementById('reg-password').value;
    const email = toInternalEmail(nama);
    const { data, error } = await supabaseClient.auth.signUp({ email, password });
    if (error) {
        Swal.fire('Registrasi Gagal', error.message, 'error');
        btn.disabled = false; btn.textContent = 'Daftar Akun Anggota';
        return;
    }
    if (data.user) {
        const { error: profileError } = await supabaseClient.from('profiles').insert([{ id: data.user.id, nama, nim, kementerian, role: 'anggota' }]);
        if (profileError) Swal.fire('Gagal Simpan Profil', profileError.message, 'error');
        else Swal.fire('Berhasil Terdaftar!', 'Akun anggota Kabinet Arunika siap digunakan.', 'success').then(() => window.location.href = 'anggota.html');
    }
});
