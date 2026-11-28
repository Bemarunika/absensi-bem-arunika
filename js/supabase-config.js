const SUPABASE_URL = 'https://eketgafdkuemgouauyos.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_rTrtedccENytufUibzc9Sw_JGJZS7Fo';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

function toInternalEmail(identifier) {
    const clean = identifier.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    return `${clean}@arunika-umht.local`;
}

function formatTanggalIndo(dateStr) {
    if (!dateStr) return '-';
    const opsi = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    return new Date(dateStr).toLocaleDateString('id-ID', opsi);
}
