export const LINKS = {
  webApp: "https://ocify-music.vercel.app",
  iosIpa: "https://github.com/Mingkhemx/ocify-music/releases/download/ios-latest/Ocify.ipa",
  iosReleasePage: "https://github.com/Mingkhemx/ocify-music/releases/tag/ios-latest",
  sidestoreSite: "https://sidestore.io",
  sideloadlySite: "https://sideloadly.io",
};

export const HERO_KEYWORDS = [
  "musik",
  "artis",
  "DJ remix",
  "penggemar",
  "audio penuh",
];

export const CORE_BENEFITS = [
  {
    id: "full-audio",
    icon: "music",
    title: "Putar lagu penuh tanpa batas",
    desc: "Dengarkan katalog lengkap mulai dari chart Indonesia, global, hingga DJ remix dan koplo populer tanpa potongan pratinjau.",
  },
  {
    id: "bg-audio",
    icon: "headphones",
    title: "Audio latar belakang native iOS",
    desc: "Mesin native Swift AVPlayer menjaga musik tetap berputar mulus saat kamu keluar aplikasi atau mematikan layar iPhone.",
  },
  {
    id: "cloud-wrapped",
    icon: "sparkles",
    title: "Profil cloud & Ocify Wrapped",
    desc: "Foto profil, playlist, lagu favorit, dan statistik mendengarkan tersimpan aman di database cloud Neon PostgreSQL.",
  },
  {
    id: "smart-eq",
    icon: "sliders",
    title: "Pencarian cerdas & Equalizer 5-Band",
    desc: "Cari nama penyanyi untuk langsung melihat profil artis teratas, lengkap dengan lirik sinkron dan pengaturan EQ presisi.",
  },
];

export const STACK_ONE_CARDS = [
  {
    id: "native-bg",
    bg: "#D92682",
    accent: "#FFD0E9",
    badge: "Ocify iOS Native",
    title: "Musik tetap hidup di layar kunci dan Dynamic Island",
    desc: "Ditenagai Swift AVPlayer sehingga musik tetap berjalan penuh saat kamu berpindah aplikasi atau mengunci layar iPhone.",
    mockup: "lockscreen",
  },
  {
    id: "smart-search",
    bg: "#5824E6",
    accent: "#D9CCFF",
    badge: "Pencarian Cerdas",
    title: "Cari nama artis, profil teratas langsung tampil pertama",
    desc: "Algoritma pencarian membedakan nama penyanyi dan judul lagu agar kamu menemukan artis atau remix favorit dalam satu ketukan.",
    mockup: "search",
  },
  {
    id: "dj-catalog",
    bg: "#586CF0",
    accent: "#DCE2FF",
    badge: "Katalog Lengkap",
    title: "Dari DJ viral TikTok, koplo, hingga Top Chart global",
    desc: "Semua katalog musik terbaru tersedia lengkap dalam satu pemutar ringan dengan pemutaran responsif bebas jeda.",
    mockup: "catalog",
  },
];

export const STACK_TWO_CARDS = [
  {
    id: "cinema-eq",
    bg: "#DF461C",
    accent: "#FFD8CC",
    badge: "Cinema Stage",
    title: "Panggung pemutar layar penuh dengan Equalizer 5-Band",
    desc: "Nikmati tampilan Liquid Glass, lirik berjalan sinkron, antrean instan, dan pengaturan bass hingga treble sesuai selera.",
    mockup: "cinema",
  },
  {
    id: "wrapped",
    bg: "#647620",
    accent: "#E8F5B5",
    badge: "Ocify Wrapped",
    title: "Wrapped dan statistik mendengarkanmu terekam otomatis",
    desc: "Pantau total menit mendengarkan, top artis, top lagu, hingga pola dengar bulanan langsung dari halaman profil pribadi.",
    mockup: "wrapped",
  },
  {
    id: "cloud-profile",
    bg: "#5630EB",
    accent: "#E1D8FF",
    badge: "Cloud Sync",
    title: "Satu akun untuk foto profil, playlist, dan semua perangkat",
    desc: "Upload foto profil favoritmu dan bawa seluruh koleksi playlist serta lagu disukai ke iPhone, Android, maupun browser desktop.",
    mockup: "profile",
  },
];

export const MOMENTS_CARDS = [
  {
    id: "m1",
    tag: "iOS Native v1.7.0",
    title: "Kontrol penuh di Lock Screen & AirPods",
    caption: "Putar, jeda, dan lompat lagu langsung dari layar kunci tanpa membuka aplikasi.",
    gradient: "linear-gradient(145deg, #1E1B4B 0%, #6D28D9 48%, #EC4899 100%)",
    stat: "AVPlayer Native",
  },
  {
    id: "m2",
    tag: "DJ & Remix Hub",
    title: "Kumpulan DJ Viral & Full Bass 2026",
    caption: "Akses set DJ TikTok, slow bass, jedag jedug, dan dangdut koplo terbaru.",
    gradient: "linear-gradient(145deg, #18181B 0%, #C2410C 52%, #F59E0B 100%)",
    stat: "Full Track",
  },
  {
    id: "m3",
    tag: "Ocify Wrapped",
    title: "Rayakan perjalanan musikmu setiap bulan",
    caption: "Statistik menit mendengarkan, artis teratas, dan gaya dengar tersimpan di cloud.",
    gradient: "linear-gradient(145deg, #064E3B 0%, #16A34A 54%, #A3E635 100%)",
    stat: "Neon Cloud DB",
  },
  {
    id: "m4",
    tag: "Liquid Glass UI",
    title: "Animasi mulus 120Hz tanpa lag",
    caption: "Navigasi mengambang modern yang terasa seperti aplikasi bawaan iOS.",
    gradient: "linear-gradient(145deg, #0F172A 0%, #2563EB 55%, #38BDF8 100%)",
    stat: "Auto-Update OTA",
  },
  {
    id: "m5",
    tag: "Lirik Sinkron",
    title: "Ikuti setiap bait lirik secara real-time",
    caption: "Ketuk baris lirik mana saja untuk langsung melompat ke detik lagu tersebut.",
    gradient: "linear-gradient(145deg, #3B0764 0%, #9333EA 52%, #F472B6 100%)",
    stat: "Synced Lyrics",
  },
];

export const IOS_INSTALL_METHODS = [
  {
    id: "sidestore",
    label: "SideStore / AltStore (Rekomendasi)",
    summary: "Install Ocify.ipa langsung di iPhone tanpa jailbreak dan bisa refresh otomatis lewat Wi-Fi.",
    steps: [
      {
        step: "1",
        title: "Download file Ocify.ipa v1.7.0",
        desc: "Ketuk tombol kuning Download Ocify.ipa di atas dari Safari iPhone hingga file tersimpan di aplikasi Files (File).",
      },
      {
        step: "2",
        title: "Buka SideStore atau AltStore di iPhone",
        desc: "Masuk ke tab My Apps, ketuk ikon tambah (+) di pojok kiri atas, lalu pilih file Ocify.ipa yang baru saja kamu unduh.",
      },
      {
        step: "3",
        title: "Percayai profil pengembang di Pengaturan",
        desc: "Buka Pengaturan iPhone > Umum > VPN & Manajemen Perangkat > pilih Apple ID kamu > ketuk Percayai (Trust).",
      },
      {
        step: "4",
        title: "Buka Ocify dan nikmati audio latar belakang",
        desc: "Buka ikon Ocify di layar utama. Pastikan di halaman Profil tertulis iOS Native Audio Aktif dan Auto-Update Aktif.",
      },
    ],
  },
  {
    id: "sideloadly",
    label: "Sideloadly (PC Windows / Mac)",
    summary: "Cara tercepat jika kamu sedang di depan laptop Windows atau Mac menggunakan kabel USB.",
    steps: [
      {
        step: "1",
        title: "Download Ocify.ipa ke komputer",
        desc: "Unduh file Ocify.ipa v1.7.0 ke PC atau Mac, lalu pasang aplikasi Sideloadly gratis dari sideloadly.io.",
      },
      {
        step: "2",
        title: "Sambungkan iPhone lewat kabel USB",
        desc: "Buka Sideloadly, pastikan nama iPhone kamu terdeteksi, lalu seret (drag & drop) file Ocify.ipa ke ikon IPA.",
      },
      {
        step: "3",
        title: "Masukkan Apple ID & klik Start",
        desc: "Sideloadly akan menandatangani dan memasang Ocify langsung ke iPhone kamu dalam waktu sekitar 30 detik.",
      },
      {
        step: "4",
        title: "Aktifkan Mode Pengembang & Trust",
        desc: "Di iPhone, buka Pengaturan > Privasi & Keamanan > Mode Pengembang (ON), lalu Percayai profil di VPN & Manajemen Perangkat.",
      },
    ],
  },
  {
    id: "safari-pwa",
    label: "Instan via Safari (Tanpa PC)",
    summary: "Alternatif 10 detik tanpa komputer langsung dari browser Safari iPhone.",
    steps: [
      {
        step: "1",
        title: "Buka Web App Ocify di Safari",
        desc: "Kunjungi ocify-music.vercel.app menggunakan browser Safari bawaan iPhone.",
      },
      {
        step: "2",
        title: "Ketuk tombol Bagikan (Share)",
        desc: "Ketuk ikon kotak dengan panah ke atas di bagian bawah layar Safari.",
      },
      {
        step: "3",
        title: "Pilih Tambahkan ke Layar Utama",
        desc: "Gulir ke bawah, pilih Tambahkan ke Layar Utama (Add to Home Screen), lalu ketuk Tambah.",
      },
      {
        step: "4",
        title: "Tips audio latar penuh",
        desc: "Untuk pemutaran latar belakang penuh saat layar terkunci dengan kontrol AVPlayer native, sangat disarankan memakai metode Ocify.ipa.",
      },
    ],
  },
];

export const ANDROID_INSTALL_STEPS = [
  {
    step: "1",
    title: "Buka Ocify di Google Chrome Android",
    desc: "Ketuk tombol hijau Buka & Install Android untuk langsung membuka aplikasi Ocify v1.7.0.",
  },
  {
    step: "2",
    title: "Ketuk menu titik tiga (⋮) di pojok kanan atas",
    desc: "Pilih menu Install App atau Tambahkan ke Layar Utama (Add to Home Screen).",
  },
  {
    step: "3",
    title: "Konfirmasi Install untuk mode layar penuh",
    desc: "Ikon Ocify akan muncul di laci aplikasi Android kamu, berjalan layar penuh dengan Auto-Update otomatis.",
  },
];
