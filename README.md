# Bali PET WebGIS

Aplikasi WebGIS interaktif berbasis PWA (*Progressive Web App*) untuk memvisualisasikan prediksi **kenyamanan termal** di berbagai destinasi wisata Provinsi Bali. Kenyamanan termal dihitung secara spasial dan temporal berdasarkan indeks **Physiological Equivalent Temperature (PET)** menggunakan integrasi data cuaca dari BMKG dan database Supabase.

Proyek ini dikembangkan sebagai bagian dari penelitian Tugas Akhir (Skripsi) di **Sekolah Tinggi Meteorologi Klimatologi dan Geofisika (STMKG)**.

[![React](https://img.shields.io/badge/React-18.3-blue?logo=react&logoColor=white)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-7.3-purple?logo=vite&logoColor=white)](https://vite.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue?logo=typescript&logoColor=white)](https://typescriptlang.org)
[![Vitest](https://img.shields.io/badge/Vitest-63%20Passed-green?logo=vitest&logoColor=white)](https://vitest.dev)
[![Playwright](https://img.shields.io/badge/Playwright-15%20Passed-green?logo=playwright&logoColor=white)](https://playwright.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-38B2AC?logo=tailwind-css&logoColor=white)](https://tailwindcss.com)
[![License](https://img.shields.io/badge/License-Proprietary-red)](#)

---

## Daftar Isi
- [Demonstrasi Visual](#demonstrasi-visual)
- [Tentang Proyek](#tentang-proyek)
- [Arsitektur & Aliran Data](#arsitektur--aliran-data)
- [Struktur Direktori Proyek](#struktur-direktori-proyek)
- [Fitur Utama](#fitur-utama)
- [Spesifikasi Teknologi (Tech Stack)](#spesifikasi-teknologi-tech-stack)
- [Panduan Instalasi & Penggunaan](#panduan-instalasi--penggunaan)
- [Pengujian & Penjaminan Kualitas (Testing)](#pengujian--penjaminan-kualitas-testing)
  - [1. Pengujian Unit (Vitest)](#1-pengujian-unit-vitest)
  - [2. Pengujian End-to-End (Playwright)](#2-pengujian-end-to-end-playwright)
- [Offline Mode & PWA Architecture](#offline-mode--pwa-architecture)
- [Kontribusi & Kontak](#kontribusi--kontak)

---

## Demonstrasi Visual

Berikut adalah cuplikan rekaman interaksi langsung pada dasbor WebGIS (memilih bahasa, melihat detail destinasi, dan berpindah tab ke grafik tren kenyamanan):

![Demonstrasi Fitur WebGIS](public/demo/webgis_demo.webp)

| Dasbor Utama & Peta Choropleth | Tab Tren Kenyamanan (Suhu vs PET) |
| :---: | :---: |
| ![Pemuatan Awal](public/demo/webgis_loaded.png) | ![Grafik Tren](public/demo/tren_kenyamanan_chart.png) |

---

## Tentang Proyek

Sistem informasi geospasial ini dirancang untuk memetakan beban panas (*thermal load*) dan kenyamanan tubuh manusia di ruang terbuka pada destinasi wisata Bali. Peta choropleth merender warna poligon desa berdasarkan kategori kenyamanan PET maksimum dari seluruh objek wisata di dalam wilayah tersebut, memberikan gambaran cepat bagi wisatawan untuk merencanakan waktu kunjungan terbaik.

---

## Arsitektur & Aliran Data

Aplikasi ini mengadopsi pendekatan *offline-first* dengan sinkronisasi real-time:

```mermaid
graph TD
    A[Pipeline Python: biometeo_worker] -->|1. Hitung PET & Upload Batch| B(Supabase PostgreSQL)
    B -->|2. Trigger Realtime Webhook| C[Supabase Edge Function]
    C -->|3. Kirim Web Push Notification| D[Service Worker PWA]
    D -->|4. Post Message / Auto-Update| E[WebGIS React UI]
    B -->|5. GET Query REST API| D
    D -->|6. Cache Interceptor| E
```

---

## Struktur Direktori Proyek

Repositori ini ditata secara modular untuk memisahkan logika database, skenario pengujian, dan komponen visual React:

```text
webgis/
├── .github/
│   └── workflows/
│       └── ci.yml              # CI otomatis (TypeScript strict, Vitest, Vite build, SW & config check)
├── db/                         # Skema database lokal & migrasi RLS (PostgreSQL)
│   ├── migrations/             # Migrasi keamanan RLS & RPC SECURITY DEFINER
│   ├── schema.sql              # Skema tabel dasar, foreign keys, triggers, dan index
│   ├── rls_policies.sql        # Kebijakan Row-Level Security (RLS) ketat
│   └── push_notifications.sql  # Tabel & RPC pendaftaran push notification VAPID
├── e2e/                        # Skenario pengujian integrasi visual (Playwright E2E)
│   └── webgis.spec.ts          # Rangkaian tes 5 skenario utama lintas browser
├── public/                     # Aset statis public (tidak dibundel oleh compiler)
│   ├── data/                   # File GeoJSON batas administrasi desa/kelurahan Bali (tersimplifikasi)
│   ├── icons/                  # Ikon resolusi tinggi & logo splash PWA
│   ├── sw.js                   # Service Worker utama (Caching + Eviction & Push Handler)
│   └── manifest.json           # Manifest PWA untuk instalasi di Android/iOS/Desktop
├── src/                        # Kode sumber React & TypeScript utama
│   ├── assets/                 # Logo instansi pendukung format WebP terkompresi
│   ├── components/             # Komponen UI modular
│   │   ├── ErrorBoundary.tsx   # Pembatas error rendering global & komponen berat
│   │   ├── controls/           # Kontrol legenda PET, time slider, bahasa, dan sumber data
│   │   ├── header/             # Header judul peta WebGIS
│   │   ├── map/                # Komponen rendering peta Leaflet (LeafletMap.tsx)
│   │   ├── notifications/      # Tombol toggle pendaftaran notifikasi push
│   │   ├── popup/              # Detail parameter cuaca & grafik tren (WeatherPopup.tsx)
│   │   ├── pwa/                # Prompt dialog instalasi PWA (InstallPrompt.tsx)
│   │   ├── sidebar/            # Panel pencarian & daftar destinasi wisata (DestinationSidebar.tsx)
│   │   └── ui/                 # Komponen UI visual dasar (Accordion, Button, Select, Slider, Toast, Tooltip)
│   ├── data/                   # Adapter API database & paginasi batch (supabaseQueries.ts)
│   ├── hooks/                  # React Hooks kustom (monitoring batch realtime, toast)
│   ├── lib/                    # Utilitas global (i18n, timezone, pushNotification, registerSw, pet)
│   ├── pages/                  # Halaman dasbor utama (Index.tsx)
│   ├── test/                   # Setup pengujian unit & mocks (Vitest)
│   ├── App.tsx                 # Entrypoint utama router aplikasi & ErrorBoundary
│   └── main.tsx                # File inisialisasi React & registrasi Service Worker
├── supabase/                   # Konfigurasi lokal Supabase & Edge Functions (Deno)
├── vercel.json                 # Konfigurasi deployment Vercel (Security Headers, CSP, Cache, SPA Rewrites)
└── vite.config.ts              # Konfigurasi bundler Vite, code-splitting, dan Vitest
```

---

## Fitur Utama

- **Peta Choropleth Dinamis & Efisien (Leaflet)**: Visualisasi spasial tingkat kenyamanan menggunakan basemap **OpenStreetMap (OSM)** dan GeoJSON tersimplifikasi (`~127 KB`) yang diperbarui melalui `setStyle()` ringan tanpa membuat ulang layer pada tiap perubahan waktu.
- **Grafik Tren Kenyamanan (Recharts Lazy-Loaded)**: Diagram area bergradien warna dinamis sesuai kategori kenyamanan termal PET diiringi garis putus-putus (*dashed line*) untuk tren suhu udara (°C), dimuat secara *lazy* pada chunk terpisah (`vendor-charts`) hanya saat popup dibuka.
- **Sinkronisasi Waktu Interaktif**: Mengklik titik mana pun pada grafik tren akan menyelaraskan jam aktif dasbor dan peta secara global.
- **Toleransi Pencocokan Waktu & Paginasi Batch**: Penanganan ketidakcocokan waktu data BMKG melalui pencarian data terdekat (±90 menit) serta pengambilan data terpaginasi (`1000` baris/halaman) guna mencegah pemotongan data pada batch besar.
- **Keamanan Berlapis (Defense-in-Depth)**:
  - Kebijakan RLS ketat pada `push_subscriptions` menggunakan fungsi RPC `SECURITY DEFINER`, autentikasi secret/service-role pada Supabase Edge Functions, sanitasi URL same-origin di `sw.js`, tooltip Leaflet berbasis DOM aman dari XSS, serta *HTTP Security Headers* lengkap (`CSP`, `HSTS`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) di `vercel.json`.
- **On-Demand Caching & Service Worker Auto-Update**: Menyimpan gambar destinasi dan ubin peta sesuai permintaan dengan pembatasan entri (*eviction*), serta mendeteksi push notifikasi batch baru untuk pembaruan data otomatis di latar belakang.
- **Optimasi Produksi**: Menonaktifkan log verbose (`console.log`, `console.warn`, `console.info`, `console.debug`) saat `VITE_APP_ENV=production` sembari mempertahankan `console.error` untuk observabilitas.

---

## Spesifikasi Teknologi (Tech Stack)

*   **UI Library**: React v18.3.1
*   **Bahasa Pemrograman**: TypeScript v5.8.3 (`strict: true`)
*   **Bundler & Test Runner**: Vite v7.3.0 + SWC Compiler & Vitest v4.1.5
*   **Styling**: Tailwind CSS v3.4.17 + shadcn/ui (Radix Primitives)
*   **Mapping & Charting**: Leaflet v1.9.4 & Recharts v2.15.4
*   **Database & Edge Runtime**: Supabase (PostgreSQL + Realtime + Deno Edge Functions)
*   **Hosting & Security Headers**: Vercel (`vercel.json`)

---

## Panduan Instalasi & Penggunaan

### 1. Prasyarat
Pastikan komputer Anda sudah terinstal:
*   [Node.js](https://nodejs.org) (Versi 18.x ke atas)
*   [Git](https://git-scm.com)

### 2. Instalasi Dependensi
Kloning atau buka folder proyek `webgis`, kemudian pasang seluruh modul dependensi:
```bash
cd webgis
npm install
```

### 3. Konfigurasi Environment
Buat berkas `.env.local` di direktori root `webgis/` dan masukkan konfigurasi Supabase Anda:
```env
VITE_SUPABASE_URL=https://proyek-anda.supabase.co
VITE_SUPABASE_ANON_KEY=token_anonim_supabase_anda
VITE_VAPID_PUBLIC_KEY=kunci_publik_push_notifikasi_anda
VITE_APP_ENV=development
```
> *Catatan Keamanan: Jangan pernah menambahkan `VAPID_PRIVATE_KEY` atau `SUPABASE_SERVICE_ROLE_KEY` dengan awalan `VITE_`. Kunci privat hanya boleh disimpan di Supabase Edge Function Secrets.*

### 4. Menjalankan di Server Lokal
Mulai server pengembangan lokal:
```bash
npm run dev
```
Aplikasi akan berjalan di alamat [http://127.0.0.1:8080](http://127.0.0.1:8080).

### 5. Build Produksi & Cek Tipe
Lakukan pengecekan TypeScript ketat dan build kompilasi produksi untuk menghasilkan bundel kode teroptimasi:
```bash
npx tsc -p tsconfig.app.json --noEmit
npm run build
npm run preview
```

---

## Pengujian & Penjaminan Kualitas (Testing)

Aplikasi WebGIS dilengkapi dengan dua metode pengujian komprehensif untuk memastikan seluruh alur fungsi berjalan stabil:

### 1. Pengujian Unit (Vitest)
Digunakan untuk memverifikasi logika deterministik (seperti fuzzy matching waktu, konversi timezone WITA, klasifikasi PET, multibahasa, dan state toggle notifikasi).
*   **Cakupan**: **63 skenario pengujian** (across 13 berkas test) termasuk proteksi XSS tooltip peta, paginasi query, ErrorBoundary, fuzzy matching waktu, konversi timezone WITA, klasifikasi PET, multibahasa, dan state toggle notifikasi.
*   **Perintah menjalankan tes**:
    ```bash
    # Eksekusi tes unit biasa (CLI)
    npm run test

    # Jalankan tes unit beserta pembuatan laporan coverage
    npm run test:coverage

    # Jalankan tes unit dengan dasbor Vitest UI interaktif di browser
    npm run test:ui
    ```

### 2. Pengujian End-to-End (Playwright)
Menguji interaksi antarmuka pengguna pada browser asli (**Chromium**, **Firefox**, dan **WebKit**) secara berurutan menggunakan 3 workers guna menjamin keandalan eksekusi tanpa kebocoran resource.
*   **Cakupan**: **15 pengujian** (5 skenario di masing-masing dari 3 peramban pengujian):
    1.  **Skenario 1: Halaman Utama** - Memastikan peta choropleth Leaflet terpasang di DOM dan sidebar utama terlihat.
    2.  **Skenario 2: Klik Sidebar Destinasi & Membuka Pop-up Cuaca** - Mengklik destinasi pertama dan memastikan pop-up detail cuaca terbuka dengan benar.
    3.  **Skenario 3: Interaksi Grafik Tren PET & Sinkronisasi Waktu** - Mensimulasikan gerakan pointer hover dan klik pada grafik tren Recharts untuk menyinkronkan waktu dasbor global, dilengkapi tombol navigasi waktu sebagai fallback.
    4.  **Skenario 4: Selektor Standar PET** - Mengganti klasifikasi iklim (Sedang/Tropis) via dropdown legenda pada layout responsif (desktop/mobile).
    5.  **Skenario 5: Pergantian Bahasa** - Mengubah bahasa aplikasi (Indonesia/Inggris) timbal-balik dan memvalidasi translasi seluruh teks UI secara langsung.
*   **Perintah menjalankan tes**:
    ```bash
    # Instal browser biner Playwright (jika pertama kali)
    npx playwright install

    # Jalankan pengujian E2E (mode headless)
    npm run test:e2e

    # Jalankan pengujian E2E dengan Playwright UI Mode interaktif
    npm run test:e2e:ui
    ```

### 3. Pemeliharaan Kode (Code Maintenance)
Baris komentar dalam kode sumber (`webgis/src/`) telah disederhanakan untuk menjaga keterbacaan tingkat tinggi, menghilangkan catatan penjelasan baris-demi-baris yang redundan (AI-generated) tanpa mempengaruhi fungsionalitas dan reaktivitas komponen dasbor WebGIS.

---

## Offline Mode & PWA Architecture

Aplikasi ini menggunakan teknologi Progressive Web App (PWA) untuk mendukung akses luring penuh (*fully offline support*):
1.  **Caching Strategis & Eviction**:
    *   `CACHE_NAME` (`bali-pet-v2`): Menyimpan aset statis yang stabil (HTML, manifest, ikon splash screen, GeoJSON peta).
    *   `IMAGE_CACHE` (`bali-pet-images-v2`): Menyimpan gambar objek wisata & ubin peta secara *on-demand* (Cache-First) dengan batas maksimum **150 entri**.
    *   `API_CACHE` (`bali-pet-api-v2`): Menyimpan respons data JSON dari tabel publik Supabase REST API (*Network-First falling back to Cache*, maks **30 entri**), mengecualikan endpoint sensitif (`push_subscriptions`, `rpc/`), serta otomatis menghapus cache `weather_forecasts` lama saat push batch baru diterima.
2.  **Penanganan Luring Komponen Peta**:
    Service worker mengintersept kegagalan unduhan ubin peta OpenStreetMap (OSM) saat offline dan mengembalikan status `503 Service Unavailable` secara anggun alih-alih memicu uncaught promise rejection pada peta Leaflet.
3.  **Penanganan Luring WebSocket**:
    Hook monitoring batch data Supabase mendeteksi status `navigator.onLine` untuk secara dinamis melepas koneksi WebSocket saat offline untuk mencegah konsumsi berlebih pada konsol error peramban.

---

## Kontribusi & Kontak

Proyek ini bersifat tertutup (private) untuk kepentingan Tugas Akhir. Hubungi penulis apabila memiliki pertanyaan terkait sistem ini:

*   **Nama**: Ahmad Meijlan Yasir
*   **Email**: yasirahmad220504@gmail.com
*   **Instansi**: Sekolah Tinggi Meteorologi Klimatologi dan Geofisika (STMKG), Tangerang.

