# Ocify Music

Pemutar musik web ringan dengan backend Rust (`axum`, `tokio`, `reqwest`) yang menggabungkan katalog lagu penuh gratis (Audius), tangga lagu serta pencarian mainstream terbaru (Apple Music / iTunes RSS & Deezer), dan lirik sinkron real-time (LRCLIB).

## Fitur Utama

- **Streaming Lagu Penuh (Audius & Mainstream via `yt-dlp`)**: Lagu Audius diputar penuh langsung lewat proxy streaming Rust, sementara lagu chart mainstream (Apple Music Top Indonesia, Top Global, dan Deezer) otomatis di-resolve ke audio penuh lewat `yt-dlp` lokal dengan cache 90 menit, prefetch lagu berikutnya, serta cadangan otomatis ke pratinjau 30 detik jika gagal.
- **Lirik Sinkron Real-Time**: Mengambil lirik ber-timestamp LRC dari LRCLIB; klik baris lirik mana pun untuk melompat ke detik tersebut.
- **Equalizer 5-Band Web Audio API**: Filter parametrik nyata (60 Hz, 230 Hz, 910 Hz, 3.6 kHz, 14 kHz) dengan preset (`Datar`, `Bass Hangat`, `Vokal Jelas`, `Akustik`, `Malam Tenang`) dan meter spektrum audio aktif.
- **Koleksi Lokal Persisten**: Simpan lagu disukai, buat dan atur urutan playlist pribadi, serta lihat riwayat putar tanpa perlu login.
- **Tema Gelap & Terang Penuh**: Arah desain Warm Vinyl Editorial yang terdokumentasi di `DESIGN.md` dengan kontras terverifikasi WCAG AA.
- **Guardrail `ohmyrust`**: Audit statis nol-kompilasi, lint `clippy.toml` ketat (tanpa `.unwrap()` produksi dan tanpa parameter `bool`), serta `deny.toml`.

## Menjalankan Aplikasi (Rust Lokal)

Pastikan `%USERPROFILE%\.cargo\bin` ada di `PATH`:

```powershell
cargo run --release
```

Lalu buka `http://127.0.0.1:3030`. Port dapat diubah melalui variabel lingkungan `OCIFY_PORT`.

## Deploy di Vercel

Proyek ini menyertakan `vercel.json` dan Serverless API `api/index.mjs` (Node.js 22 tanpa dependensi tambahan) agar seluruh antarmuka statis di `web/` beserta katalog Audius, Apple Music, Deezer, LRCLIB, dan proxy audio tetap berjalan langsung saat di-deploy di Vercel.

## Pemeriksaan Kualitas Rust

```powershell
ohmyrust audit --strict
cargo clippy --bin ocify-music -- -D warnings
cargo test
```
