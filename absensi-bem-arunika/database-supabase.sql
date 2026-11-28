CREATE TABLE public.profiles (
    id UUID PRIMARY KEY,
    nim TEXT,
    nama TEXT NOT NULL,
    kementerian TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'anggota' CHECK (role IN ('admin', 'anggota')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.rapat (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    judul_rapat TEXT NOT NULL,
    agenda TEXT NOT NULL,
    tanggal DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'selesai')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE public.presensi (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rapat_id UUID NOT NULL REFERENCES public.rapat(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('Hadir', 'Izin', 'Sakit', 'Alpha')),
    waktu_absen TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (rapat_id, user_id)
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rapat ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.presensi ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Semua user login bisa baca profil" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "User bisa insert profil saat registrasi" ON public.profiles FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Admin bebas update profil" ON public.profiles FOR UPDATE TO authenticated USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "Admin bebas hapus profil" ON public.profiles FOR DELETE TO authenticated USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

CREATE POLICY "Semua user login bisa lihat rapat" ON public.rapat FOR SELECT TO authenticated USING (true);
CREATE POLICY "Hanya admin kelola rapat" ON public.rapat FOR ALL TO authenticated USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

CREATE POLICY "Semua user login bisa lihat presensi" ON public.presensi FOR SELECT TO authenticated USING (true);
CREATE POLICY "User login bisa input hadir" ON public.presensi FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Hanya admin ubah status presensi" ON public.presensi FOR UPDATE TO authenticated USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);
