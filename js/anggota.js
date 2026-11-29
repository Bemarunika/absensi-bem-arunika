let currentUser = null;
let allMembers = [];

document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) {
        window.location.href = 'index.html';
        return;
    }

    const { data: profile } = await supabaseClient
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();

    if (!profile || profile.role === 'admin') {
        window.location.href = profile?.role === 'admin' ? 'admin.html' : 'index.html';
        return;
    }

    if (profile.status_aktif === false) {
        await supabaseClient.auth.signOut();
        window.location.href = 'index.html';
        return;
    }

    currentUser = profile;
    document.getElementById('banner-nama').textContent = profile.nama;
    document.getElementById('banner-kementerian').textContent = `${profile.kementerian} • NIM: ${profile.nim}`;
    pilihStatusAbsen('Hadir');

    await loadRapatAktif();
    await loadDaftarAnggota();
    await loadRiwayatPribadi();
});

function pilihStatusAbsen(status) {
    document.getElementById('status-absen-terpilih').value = status;

    const btnHadir = document.getElementById('btn-status-hadir');
    const btnIzin = document.getElementById('btn-status-izin');
    const btnSakit = document.getElementById('btn-status-sakit');

    btnHadir.className = 'status-btn py-2.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-emerald-50 text-slate-700 font-extrabold text-xs transition';
    btnIzin.className = 'status-btn py-2.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-blue-50 text-slate-700 font-extrabold text-xs transition';
    btnSakit.className = 'status-btn py-2.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-amber-50 text-slate-700 font-extrabold text-xs transition';

    if (status === 'Hadir') {
        btnHadir.className = 'status-btn py-2.5 px-3 rounded-xl border-2 border-emerald-500 bg-emerald-500 text-white font-extrabold text-xs transition';
    } else if (status === 'Izin') {
        btnIzin.className = 'status-btn py-2.5 px-3 rounded-xl border-2 border-blue-600 bg-blue-600 text-white font-extrabold text-xs transition';
    } else if (status === 'Sakit') {
        btnSakit.className = 'status-btn py-2.5 px-3 rounded-xl border-2 border-amber-500 bg-amber-500 text-slate-950 font-extrabold text-xs transition';
    }

    const wrapKet = document.getElementById('wrap-keterangan-izin');
    const inputKet = document.getElementById('input-keterangan-izin');
    if (status === 'Izin') {
        wrapKet.classList.remove('hidden');
        inputKet.focus();
    } else {
        wrapKet.classList.add('hidden');
        inputKet.value = '';
    }
}

async function loadRapatAktif() {
    const { data: rapatList } = await supabaseClient
        .from('rapat')
        .select('*')
        .eq('status', 'aktif')
        .order('tanggal', { ascending: false });

    const select = document.getElementById('select-rapat');
    select.innerHTML = '';

    if (!rapatList || rapatList.length === 0) {
        select.innerHTML = '<option value="">Belum ada sesi rapat aktif</option>';
        return;
    }

    rapatList.forEach(r => {
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = `${r.judul_rapat} (${formatTanggalIndo(r.tanggal)})`;
        opt.dataset.agenda = r.agenda;
        select.appendChild(opt);
    });

    document.getElementById('detail-agenda').textContent = `Agenda: ${rapatList[0].agenda}`;

    select.addEventListener('change', (e) => {
        const selected = e.target.options[e.target.selectedIndex];
        document.getElementById('detail-agenda').textContent = selected.dataset.agenda
            ? `Agenda: ${selected.dataset.agenda}`
            : '';
    });
}

async function loadDaftarAnggota() {
    const { data: members } = await supabaseClient
        .from('profiles')
        .select('id, nama, kementerian')
        .eq('role', 'anggota')
        .eq('status_aktif', true)
        .order('nama', { ascending: true });

    allMembers = members || [];
    const select = document.getElementById('select-anggota');
    select.innerHTML = '<option value="" disabled>-- Pilih Nama Anggota --</option>';

    allMembers.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = m.nama;
        if (m.id === currentUser.id) opt.selected = true;
        select.appendChild(opt);
    });

    document.getElementById('auto-kementerian').value = currentUser.kementerian;

    select.addEventListener('change', (e) => {
        const found = allMembers.find(m => m.id === e.target.value);
        document.getElementById('auto-kementerian').value = found ? found.kementerian : '';
    });
}

document.getElementById('form-absen-anggota').addEventListener('submit', async (e) => {
    e.preventDefault();
    const rapatId = document.getElementById('select-rapat').value;
    const anggotaId = document.getElementById('select-anggota').value;
    const status = document.getElementById('status-absen-terpilih').value;
    const keterangan = status === 'Izin'
        ? document.getElementById('input-keterangan-izin').value.trim()
        : null;

    if (!rapatId) {
        Swal.fire('Info', 'Tidak ada rapat aktif saat ini.', 'info');
        return;
    }

    if (status === 'Izin' && !keterangan) {
        Swal.fire('Perhatian', 'Silakan isi alasan / keterangan izin terlebih dahulu.', 'warning');
        return;
    }

    const { error } = await supabaseClient
        .from('presensi')
        .insert([{ rapat_id: rapatId, user_id: anggotaId, status, keterangan }]);

    if (error) {
        if (error.code === '23505') {
            Swal.fire('Sudah Absen', 'Kamu sudah tercatat pada sesi rapat ini.', 'warning');
        } else {
            Swal.fire('Gagal', error.message, 'error');
        }
        return;
    }

    e.target.reset();
    pilihStatusAbsen('Hadir');
    document.getElementById('auto-kementerian').value = currentUser.kementerian;
    Swal.fire('Presensi Berhasil!', `Status ${status} kamu telah tercatat.`, 'success');
    await loadRiwayatPribadi();
});

async function loadRiwayatPribadi() {
    const { data } = await supabaseClient
        .from('presensi')
        .select('status, keterangan, rapat(judul_rapat, tanggal)')
        .eq('user_id', currentUser.id)
        .order('waktu_absen', { ascending: false });

    const tbody = document.getElementById('tabel-riwayat-pribadi');
    if (!data || data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" class="py-4 text-center text-slate-400 text-xs">Belum ada riwayat kehadiran.</td></tr>';
        return;
    }

    tbody.innerHTML = data.map(item => {
        const badgeClass = item.status === 'Hadir'
            ? 'bg-emerald-100 text-emerald-700'
            : item.status === 'Izin'
                ? 'bg-blue-100 text-blue-700'
                : 'bg-amber-100 text-amber-800';
        const ketText = item.keterangan
            ? `<p class="text-[11px] text-slate-500 mt-0.5">Ket: ${item.keterangan}</p>`
            : '';

        return `<tr>
            <td class="py-3 px-2 font-semibold text-slate-800">${item.rapat?.judul_rapat || '-'}</td>
            <td class="py-3 px-2 text-slate-500 text-xs">${formatTanggalIndo(item.rapat?.tanggal)}</td>
            <td class="py-3 px-2">
                <span class="px-2.5 py-1 rounded-full text-xs font-bold ${badgeClass}">${item.status}</span>
                ${ketText}
            </td>
        </tr>`;
    }).join('');
}

async function gantiPasswordAnggota() {
    const { value: passwordBaru } = await Swal.fire({
        title: 'Ganti Password Akun',
        input: 'password',
        inputLabel: 'Masukkan password baru (minimal 6 karakter)',
        inputPlaceholder: 'Ketik password baru...',
        inputAttributes: {
            minlength: 6,
            autocapitalize: 'off',
            autocorrect: 'off'
        },
        showCancelButton: true,
        confirmButtonText: 'Simpan Password',
        cancelButtonText: 'Batal',
        inputValidator: (value) => {
            if (!value || value.length < 6) {
                return 'Password minimal 6 karakter!';
            }
        }
    });

    if (!passwordBaru) return;

    const { error } = await supabaseClient.auth.updateUser({
        password: passwordBaru
    });

    if (error) {
        Swal.fire('Gagal Ganti Password', error.message, 'error');
        return;
    }

    Swal.fire('Berhasil!', 'Password kamu sudah diperbarui. Gunakan password baru saat login berikutnya.', 'success');
}

async function logoutUser() {
    await supabaseClient.auth.signOut();
    window.location.href = 'index.html';
}