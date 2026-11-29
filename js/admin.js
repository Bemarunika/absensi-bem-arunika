let chartUtamaInstance = null, chartKemInstance = null;
let dataProfiles = [], dataRapat = [], dataPresensi = [];

document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) { window.location.href = 'index.html'; return; }
    const { data: profile } = await supabaseClient.from('profiles').select('*').eq('id', session.user.id).single();
    if (!profile || profile.role !== 'admin') { window.location.href = 'anggota.html'; return; }
    document.getElementById('admin-badge').textContent = `Admin: ${profile.nama}`;
    await refreshAllData();
});

function showSection(sectionId) {
    document.querySelectorAll('.admin-section').forEach(el => el.classList.add('hidden'));
    document.getElementById(`sec-${sectionId}`).classList.remove('hidden');
    document.querySelectorAll('.nav-btn').forEach(btn => { btn.classList.remove('nav-active'); btn.classList.add('text-slate-600'); });
    const activeBtn = document.getElementById(`nav-${sectionId}`);
    activeBtn.classList.add('nav-active'); activeBtn.classList.remove('text-slate-600');
}

async function refreshAllData() {
    const [resProfiles, resRapat, resPresensi] = await Promise.all([
        supabaseClient.from('profiles').select('*').eq('role', 'anggota').order('nama'),
        supabaseClient.from('rapat').select('*').order('tanggal', { ascending: false }),
        supabaseClient.from('presensi').select('*, rapat(tanggal, judul_rapat), profiles(nama, kementerian)')
    ]);
    dataProfiles = resProfiles.data || [];
    dataRapat = resRapat.data || [];
    dataPresensi = resPresensi.data || [];

    document.getElementById('stat-anggota').textContent = dataProfiles.filter(m => m.status_aktif !== false).length;
    document.getElementById('stat-rapat').textContent = dataRapat.length;
    document.getElementById('stat-hadir').textContent = dataPresensi.filter(p => p.status === 'Hadir').length;
    document.getElementById('stat-tidak-hadir').textContent = dataPresensi.filter(p => p.status !== 'Hadir').length;

    renderChartUtama();
    renderDaftarRapat();
    renderRekap();
    renderDaftarAnggota();
}

function renderChartUtama() {
    const mode = document.getElementById('filter-chart-utama').value;
    const grouped = {};
    dataPresensi.forEach(p => {
        const tgl = p.rapat?.tanggal || '2026-01-01';
        let key = tgl;
        if (mode === 'bulanan') key = tgl.substring(0, 7);
        if (mode === 'tahunan') key = tgl.substring(0, 4);
        if (!grouped[key]) grouped[key] = { Hadir: 0, Izin: 0, Sakit: 0, Alpha: 0 };
        grouped[key][p.status] = (grouped[key][p.status] || 0) + 1;
    });
    const labels = Object.keys(grouped).sort();
    const ctx = document.getElementById('chartUtama').getContext('2d');
    if (chartUtamaInstance) chartUtamaInstance.destroy();
    chartUtamaInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels.length ? labels : ['Belum Ada Data'],
            datasets: [
                { label: 'Hadir', data: labels.map(l => grouped[l].Hadir), backgroundColor: '#10B981', borderRadius: 6 },
                { label: 'Izin', data: labels.map(l => grouped[l].Izin), backgroundColor: '#3B82F6', borderRadius: 6 },
                { label: 'Sakit', data: labels.map(l => grouped[l].Sakit), backgroundColor: '#F59E0B', borderRadius: 6 },
                { label: 'Alpha', data: labels.map(l => grouped[l].Alpha), backgroundColor: '#EF4444', borderRadius: 6 }
            ]
        },
        options: { responsive: true, maintainAspectRatio: false }
    });
}

document.getElementById('form-tambah-rapat').addEventListener('submit', async (e) => {
    e.preventDefault();
    const judul_rapat = document.getElementById('rapat-judul').value.trim();
    const tanggal = document.getElementById('rapat-tanggal').value;
    const agenda = document.getElementById('rapat-agenda').value.trim();
    const { error } = await supabaseClient.from('rapat').insert([{ judul_rapat, tanggal, agenda, status: 'aktif' }]);
    if (error) { Swal.fire('Gagal', error.message, 'error'); return; }
    e.target.reset();
    Swal.fire('Berhasil!', 'Rapat baru telah dibuka.', 'success');
    await refreshAllData();
    showSection('daftar-rapat');
});

function renderDaftarRapat() {
    const tbody = document.getElementById('tabel-daftar-rapat');
    tbody.innerHTML = dataRapat.map(r => `<tr><td class="py-3.5 px-4"><p class="font-bold text-slate-900">${r.judul_rapat}</p><p class="text-xs text-slate-500">${r.agenda}</p></td><td class="py-3.5 px-4 text-xs font-medium">${formatTanggalIndo(r.tanggal)}</td><td class="py-3.5 px-4"><span class="px-2.5 py-1 rounded-full text-xs font-bold ${r.status === 'aktif' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-700'}">${r.status === 'aktif' ? 'Aktif' : 'Selesai'}</span></td><td class="py-3.5 px-4 text-right space-x-1 whitespace-nowrap"><button onclick="bukaKelolaAbsen('${r.id}', '${r.judul_rapat}')" class="px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-900 font-bold text-xs">Kelola Absen</button>${r.status === 'aktif' ? `<button onclick="selesaikanRapat('${r.id}')" class="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-xs">Selesaikan</button>` : ''}<button onclick="editRapat('${r.id}', '${r.judul_rapat}', '${r.agenda}')" class="px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-600 font-bold text-xs">Edit</button><button onclick="hapusRapat('${r.id}')" class="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-600 font-bold text-xs">Hapus</button></td></tr>`).join('');
}

async function bukaKelolaAbsen(rapatId, judulRapat) {
    document.getElementById('panel-kelola-absen').classList.remove('hidden');
    document.getElementById('kelola-judul-rapat').textContent = judulRapat;
    const presensiRapat = dataPresensi.filter(p => p.rapat_id === rapatId);
    const tbody = document.getElementById('tabel-kelola-presensi');

    const anggotaTampil = dataProfiles.filter(m =>
        m.status_aktif !== false || presensiRapat.some(p => p.user_id === m.id)
    );

    tbody.innerHTML = anggotaTampil.map(m => {
        const record = presensiRapat.find(p => p.user_id === m.id);
        const status = record ? record.status : 'Belum Absen';
        const badgeColor = status === 'Hadir' ? 'bg-emerald-100 text-emerald-700' :
                           status === 'Belum Absen' ? 'bg-slate-100 text-slate-500' : 'bg-amber-100 text-amber-800';

        const ketHtml = record?.keterangan
            ? `<p class="text-[11px] text-slate-500 mt-1">Alasan: ${record.keterangan}</p>`
            : '';

        const aksiManual = status === 'Hadir'
            ? `<span class="text-xs font-semibold text-emerald-600 italic">✓ Tercatat Hadir</span>`
            : `<div class="space-x-1">
                <button onclick="setStatusManual('${rapatId}', '${m.id}', 'Izin', '${judulRapat}')" class="px-2.5 py-1 rounded bg-blue-100 hover:bg-blue-200 text-blue-800 text-xs font-bold">Izin</button>
                <button onclick="setStatusManual('${rapatId}', '${m.id}', 'Sakit', '${judulRapat}')" class="px-2.5 py-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-bold">Sakit</button>
                <button onclick="setStatusManual('${rapatId}', '${m.id}', 'Alpha', '${judulRapat}')" class="px-2.5 py-1 rounded bg-rose-100 hover:bg-rose-200 text-rose-800 text-xs font-bold">Alpha</button>
               </div>`;

        return `<tr>
            <td class="py-3 px-3 font-bold">${m.nama}</td>
            <td class="py-3 px-3 text-xs text-slate-600">${m.kementerian}</td>
            <td class="py-3 px-3">
                <span class="px-2.5 py-1 rounded-full text-xs font-bold ${badgeColor}">${status}</span>
                ${ketHtml}
            </td>
            <td class="py-3 px-3">${aksiManual}</td>
        </tr>`;
    }).join('');
}

async function setStatusManual(rapatId, userId, status, judulRapat) {
    let keterangan = null;
    if (status === 'Izin') {
        const resKet = await Swal.fire({
            title: 'Keterangan / Alasan Izin',
            input: 'text',
            inputPlaceholder: 'Masukkan alasan izin anggota...',
            showCancelButton: true,
            confirmButtonText: 'Simpan Izin',
            cancelButtonText: 'Batal'
        });
        if (!resKet.isConfirmed) return;
        keterangan = (resKet.value || '').trim() || 'Izin (input admin)';
    }

    const { error } = await supabaseClient
        .from('presensi')
        .upsert({ rapat_id: rapatId, user_id: userId, status, keterangan }, { onConflict: 'rapat_id,user_id' });

    if (error) {
        Swal.fire('Error', error.message, 'error');
        return;
    }

    await refreshAllData();

    // Cek akumulasi Alpha anggota setelah data diperbarui: jika >= 3, otomatis nonaktifkan akun
    if (status === 'Alpha') {
        const totalAlpha = dataPresensi.filter(p => p.user_id === userId && p.status === 'Alpha').length;
        const anggota = dataProfiles.find(m => m.id === userId);
        if (totalAlpha >= 3 && anggota && anggota.status_aktif !== false) {
            await supabaseClient.from('profiles').update({ status_aktif: false }).eq('id', userId);
            await refreshAllData();
            await Swal.fire(
                'Akun Otomatis Dinonaktifkan',
                `${anggota.nama} sudah mencapai ${totalAlpha}x Alpha. Akun otomatis dinonaktifkan dan tidak bisa login sampai diaktifkan kembali oleh Admin.`,
                'warning'
            );
        }
    }

    bukaKelolaAbsen(rapatId, judulRapat);
}

async function selesaikanRapat(id) { await supabaseClient.from('rapat').update({ status: 'selesai' }).eq('id', id); await refreshAllData(); }

async function editRapat(id, oldJudul, oldAgenda) {
    const { value: v } = await Swal.fire({ title: 'Edit Rapat', html: `<input id="swal-judul" class="swal2-input" value="${oldJudul}"><input id="swal-agenda" class="swal2-input" value="${oldAgenda}">`, preConfirm: () => [document.getElementById('swal-judul').value, document.getElementById('swal-agenda').value] });
    if (v) { await supabaseClient.from('rapat').update({ judul_rapat: v[0], agenda: v[1] }).eq('id', id); await refreshAllData(); }
}

async function hapusRapat(id) {
    const c = await Swal.fire({ title: 'Hapus Rapat?', icon: 'warning', showCancelButton: true });
    if (c.isConfirmed) { await supabaseClient.from('rapat').delete().eq('id', id); await refreshAllData(); }
}

function hitungRekapTerurut() {
    const pembagiRapat = dataRapat.length > 0 ? dataRapat.length : 1;

    const rows = dataProfiles.map(m => {
        const logs = dataPresensi.filter(p => p.user_id === m.id);
        const hadir = logs.filter(p => p.status === 'Hadir').length;
        const izin = logs.filter(p => p.status === 'Izin').length;
        const sakit = logs.filter(p => p.status === 'Sakit').length;
        const alpha = logs.filter(p => p.status === 'Alpha').length;
        const persentase = dataRapat.length > 0 ? Math.round((hadir / pembagiRapat) * 100) : 0;

        return {
            id: m.id,
            nama: m.nama,
            kementerian: m.kementerian,
            status_aktif: m.status_aktif,
            hadir,
            izin,
            sakit,
            alpha,
            persentase
        };
    });

    // Urutkan persentase tertinggi di paling atas, terendah di paling bawah
    rows.sort((a, b) => {
        if (b.persentase !== a.persentase) return b.persentase - a.persentase;
        return b.hadir - a.hadir;
    });

    return rows;
}

function renderRekap() {
    const mode = document.getElementById('filter-chart-kementerian').value;
    const kementerianMap = {};
    dataProfiles.forEach(m => { if (!kementerianMap[m.kementerian]) kementerianMap[m.kementerian] = { Hadir: 0, Izin: 0, Sakit: 0, Alpha: 0 }; });
    dataPresensi.forEach(p => {
        const kem = p.profiles?.kementerian;
        const tgl = p.rapat?.tanggal || '';
        let match = true;
        if (mode === 'harian' && tgl) match = tgl === new Date().toISOString().slice(0, 10) || true;
        if (kem && kementerianMap[kem] && match) kementerianMap[kem][p.status] = (kementerianMap[kem][p.status] || 0) + 1;
    });
    const labels = Object.keys(kementerianMap);
    const ctx = document.getElementById('chartKementerian').getContext('2d');
    if (chartKemInstance) chartKemInstance.destroy();
    chartKemInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [
                { label: 'Hadir', data: labels.map(k => kementerianMap[k].Hadir), backgroundColor: '#10B981' },
                { label: 'Izin', data: labels.map(k => kementerianMap[k].Izin), backgroundColor: '#3B82F6' },
                { label: 'Sakit', data: labels.map(k => kementerianMap[k].Sakit), backgroundColor: '#F59E0B' },
                { label: 'Alpha', data: labels.map(k => kementerianMap[k].Alpha), backgroundColor: '#EF4444' }
            ]
        },
        options: { responsive: true, maintainAspectRatio: false }
    });

    const sortedRows = hitungRekapTerurut();
    const tbody = document.getElementById('tabel-rekap-excel');

    if (sortedRows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="py-6 text-center text-slate-400 text-xs">Belum ada data rekap anggota.</td></tr>';
        return;
    }

    const totalHadir = sortedRows.reduce((acc, r) => acc + r.hadir, 0);
    const totalIzin = sortedRows.reduce((acc, r) => acc + r.izin, 0);
    const totalSakit = sortedRows.reduce((acc, r) => acc + r.sakit, 0);
    const totalAlpha = sortedRows.reduce((acc, r) => acc + r.alpha, 0);
    const rataPersentase = Math.round(sortedRows.reduce((acc, r) => acc + r.persentase, 0) / sortedRows.length);

    const bodyHtml = sortedRows.map((r, idx) => {
        const labelNonaktif = r.status_aktif === false
            ? ` <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 ml-1">Nonaktif</span>`
            : '';

        return `<tr>
            <td class="py-3 px-4">${idx + 1}</td>
            <td class="py-3 px-4 font-bold">${r.nama}${labelNonaktif}</td>
            <td class="py-3 px-4 text-xs">${r.kementerian}</td>
            <td class="py-3 px-4 text-center font-bold text-emerald-600">${r.hadir}</td>
            <td class="py-3 px-4 text-center font-bold text-blue-600">${r.izin}</td>
            <td class="py-3 px-4 text-center font-bold text-amber-600">${r.sakit}</td>
            <td class="py-3 px-4 text-center font-bold text-rose-600">${r.alpha}</td>
            <td class="py-3 px-4 text-center font-extrabold text-slate-900">${r.persentase}%</td>
        </tr>`;
    }).join('');

    const footerSummaryRow = `<tr class="bg-amber-50/90 border-t-2 border-amber-300 font-extrabold text-slate-900">
        <td class="py-3.5 px-4" colspan="3">Rata-Rata / Total Kehadiran Anggota</td>
        <td class="py-3.5 px-4 text-center text-emerald-700">${totalHadir}</td>
        <td class="py-3.5 px-4 text-center text-blue-700">${totalIzin}</td>
        <td class="py-3.5 px-4 text-center text-amber-700">${totalSakit}</td>
        <td class="py-3.5 px-4 text-center text-rose-700">${totalAlpha}</td>
        <td class="py-3.5 px-4 text-center text-amber-900">${rataPersentase}%</td>
    </tr>`;

    tbody.innerHTML = bodyHtml + footerSummaryRow;
}

function exportToExcel() {
    const sortedRows = hitungRekapTerurut();
    const rows = sortedRows.map((r, idx) => ({
        No: idx + 1,
        Nama: r.nama,
        Kementerian: r.kementerian,
        Hadir: r.hadir,
        Izin: r.izin,
        Sakit: r.sakit,
        Alpha: r.alpha,
        Persentase: `${r.persentase}%`
    }));

    if (rows.length > 0) {
        const rataPersentase = Math.round(sortedRows.reduce((acc, r) => acc + r.persentase, 0) / sortedRows.length);
        rows.push({
            No: '',
            Nama: 'Rata-Rata Kehadiran Anggota',
            Kementerian: '',
            Hadir: sortedRows.reduce((acc, r) => acc + r.hadir, 0),
            Izin: sortedRows.reduce((acc, r) => acc + r.izin, 0),
            Sakit: sortedRows.reduce((acc, r) => acc + r.sakit, 0),
            Alpha: sortedRows.reduce((acc, r) => acc + r.alpha, 0),
            Persentase: `${rataPersentase}%`
        });
    }

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekap Absensi Arunika');
    XLSX.writeFile(wb, 'Rekap_Absensi_BEM_Kabinet_Arunika.xlsx');
}

function renderDaftarAnggota() {
    const tbody = document.getElementById('tabel-daftar-anggota');
    tbody.innerHTML = dataProfiles.map(m => {
        const isAktif = m.status_aktif !== false;
        const jumlahAlpha = dataPresensi.filter(p => p.user_id === m.id && p.status === 'Alpha').length;
        const badgeStatus = isAktif
            ? `<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700">Aktif</span>`
            : `<span class="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-700">Nonaktif${jumlahAlpha >= 3 ? ' (3x Alpha)' : ''}</span>`;

        const btnToggle = isAktif
            ? `<button onclick="toggleStatusAnggota('${m.id}', false, '${m.nama}')" class="px-2.5 py-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold">Nonaktifkan</button>`
            : `<button onclick="toggleStatusAnggota('${m.id}', true, '${m.nama}')" class="px-2.5 py-1 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-xs font-bold">Aktifkan</button>`;

        return `<tr class="${isAktif ? '' : 'bg-slate-50/80 opacity-80'}">
            <td class="py-3.5 px-4 font-bold">${m.nama}</td>
            <td class="py-3.5 px-4 text-xs">${m.nim || '-'}</td>
            <td class="py-3.5 px-4 text-xs">${m.kementerian}</td>
            <td class="py-3.5 px-4">${badgeStatus}</td>
            <td class="py-3.5 px-4 text-right space-x-1 whitespace-nowrap">
                ${btnToggle}
                <button onclick="editAnggota('${m.id}', '${m.nama}', '${m.kementerian}')" class="px-2.5 py-1 rounded bg-blue-50 text-blue-600 text-xs font-bold">Edit</button>
                <button onclick="hapusAnggota('${m.id}')" class="px-2.5 py-1 rounded bg-rose-50 text-rose-600 text-xs font-bold">Hapus</button>
            </td>
        </tr>`;
    }).join('');
}

async function toggleStatusAnggota(id, statusBaru, nama) {
    const aksiText = statusBaru ? 'mengaktifkan kembali' : 'menonaktifkan';
    const confirm = await Swal.fire({
        title: `${statusBaru ? 'Aktifkan' : 'Nonaktifkan'} Anggota?`,
        text: `Yakin ingin ${aksiText} ${nama}? Data rekap absensi tetap tersimpan.`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'Ya, Lanjutkan'
    });
    if (!confirm.isConfirmed) return;

    const { error } = await supabaseClient.from('profiles').update({ status_aktif: statusBaru }).eq('id', id);
    if (error) { Swal.fire('Gagal', error.message, 'error'); return; }

    Swal.fire('Berhasil!', `Status ${nama} sekarang ${statusBaru ? 'Aktif' : 'Nonaktif'}.`, 'success');
    await refreshAllData();
}

async function tambahAnggotaManual() {
    const { value: v } = await Swal.fire({ title: 'Tambah Anggota Manual', html: '<input id="add-nama" class="swal2-input" placeholder="Nama Lengkap"><input id="add-nim" class="swal2-input" placeholder="NIM"><input id="add-kem" class="swal2-input" placeholder="Kementerian">', preConfirm: () => [document.getElementById('add-nama').value, document.getElementById('add-nim').value, document.getElementById('add-kem').value] });
    if (v && v[0]) { await supabaseClient.from('profiles').insert([{ id: crypto.randomUUID(), nama: v[0], nim: v[1], kementerian: v[2], role: 'anggota', status_aktif: true }]); await refreshAllData(); }
}

async function editAnggota(id, oldNama, oldKem) {
    const { value: v } = await Swal.fire({ title: 'Edit Data Anggota', html: `<input id="ed-nama" class="swal2-input" value="${oldNama}"><input id="ed-kem" class="swal2-input" value="${oldKem}">`, preConfirm: () => [document.getElementById('ed-nama').value, document.getElementById('ed-kem').value] });
    if (v) { await supabaseClient.from('profiles').update({ nama: v[0], kementerian: v[1] }).eq('id', id); await refreshAllData(); }
}

async function hapusAnggota(id) {
    const c = await Swal.fire({ title: 'Hapus Anggota?', icon: 'warning', showCancelButton: true });
    if (c.isConfirmed) { await supabaseClient.from('profiles').delete().eq('id', id); await refreshAllData(); }
}

async function gantiPasswordAdmin() {
    const { value: passwordBaru } = await Swal.fire({
        title: 'Ganti Password Admin',
        input: 'password',
        inputLabel: 'Masukkan password baru admin (minimal 6 karakter)',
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

    Swal.fire('Berhasil!', 'Password admin sudah diperbarui.', 'success');
}

async function logoutAdmin() { await supabaseClient.auth.signOut(); window.location.href = 'index.html'; }