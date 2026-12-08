# Arca

**Arca** adalah ruang kurasi web statis berbasis Astro dan Tailwind CSS untuk menampilkan mini-game, simulasi visual, dan alat produktivitas interaktif hasil **Gemini Canvas** dalam satu galeri yang rapi, ringan, dan siap dimainkan langsung di browser.

## Fitur Utama

- **Galeri Terkurasi & Filter Mood**: Pengelompokan karya berdasarkan suasana penggunaan (*Istirahat 3 Menit*, *Asah Logika*, *Eksperimen Visual*, dan *Alat Praktis*).
- **Mode Bermain Imersif (`/play/[slug]`)**: Mendukung tampilan `embed` iframe lokal layar penuh maupun tautan `external` ke halaman berbagi Gemini Canvas.
- **Arca Studio (`/studio`)**: Panel kurasi lokal berbasis web untuk mengunggah file `.html` Gemini Canvas (drag-and-drop atau tempel kode), pratinjau iframe sebelum terbit, mengatur karya unggulan (*featured*), serta mengedit atau menghapus entri.
- **Sanitasi HTML Otomatis**: Menyuntikkan tag `<meta name="viewport">` dan reset CSS dasar agar aplikasi HTML tunggal tampil presisi di desktop maupun perangkat sentuh.
- **CLI Interaktif (`npm run add`)**: Alternatif penambahan karya langsung melalui terminal.
- **Tema Terang & Gelap**: Mendukung deteksi otomatis preferensi sistem beserta pengalih tema manual.

## Mulai Cepat

Pastikan **Node.js 18+** sudah terpasang, lalu jalankan perintah berikut:

```bash
npm install
npm run dev
```

Server pengembangan akan berjalan di `http://localhost:4321`.

## Menambah & Mengelola Karya

### 1. Melalui Arca Studio (Web UI Lokal)

1. Jalankan `npm run dev`.
2. Buka `http://localhost:4321/studio` di browser.
3. Pilih mode publikasi:
   - **Embed HTML Lokal**: Seret & lepas file `.html` hasil ekspor Gemini Canvas (atau tempel kode HTML secara manual), lalu klik **Pratinjau Iframe** untuk memeriksa tampilan.
   - **Link Eksternal**: Masukkan URL berbagi Gemini Canvas (`https://...`).
4. Lengkapi judul, tagline, deskripsi, kategori mood, kontrol input, warna aksen, dan pola sampul.
5. Klik **Simpan & Publikasikan**. File HTML yang sudah dirapikan otomatis tersimpan ke `public/apps/<slug>.html` dan metadata ditambahkan ke `src/data/projects.json`.

> **Catatan:** API penyimpanan `/studio` hanya aktif saat `npm run dev` berjalan di komputer lokal. Pada hasil build statis (`dist/`), halaman `/studio` otomatis beralih ke mode baca-saja.

### 2. Melalui CLI Terminal

```bash
npm run add
```

Ikuti panduan interaktif di terminal untuk memilih mode `embed` atau `external`, mengisi metadata, dan menyalin file HTML ke `public/apps/`.

### 3. Sanitasi Ulang File HTML

Jika Anda menyalin file `.html` secara manual ke folder `public/apps/`, jalankan perintah berikut untuk memastikan seluruh file memiliki tag viewport dan reset CSS standar Arca:

```bash
npm run sanitize
```

## Struktur Proyek

```text
├── public/
│   └── apps/                  # File aplikasi HTML mandiri (mode embed)
├── scripts/
│   ├── add-project.mjs        # Skrip CLI interaktif untuk menambah karya
│   ├── sanitize-canvas.mjs    # Utilitas sanitasi viewport & reset CSS HTML
│   └── studio-api.mjs         # Middleware dev-server Astro untuk /studio
├── src/
│   ├── components/            # Komponen UI (Navbar, Kartu Karya, Pola SVG, SEO)
│   ├── data/
│   │   ├── projects.json      # Database metadata seluruh karya terkurasi
│   │   └── site.ts            # Konfigurasi situs dan daftar kategori mood
│   ├── layouts/               # Layout dasar halaman & mode imersif
│   ├── pages/
│   │   ├── index.astro        # Halaman utama galeri
│   │   ├── studio.astro       # Web UI lokal manajemen koleksi (/studio)
│   │   └── play/[id].astro    # Halaman pemutar karya (/play/<slug>)
│   ├── styles/                # Konfigurasi Tailwind CSS v4 & variabel tema
│   └── content.config.ts      # Skema validasi Astro Content Collections
└── astro.config.mjs           # Konfigurasi Astro, Tailwind, & integrasi Studio
```

## Build & Deployment Statis

Perintah `npm run build` otomatis menjalankan `npm run sanitize` terlebih dahulu sebelum menghasilkan situs statis di folder `dist/`:

```bash
SITE_URL=[https://domain-anda.com](https://domain-anda.com) npm run build
npm run preview
```
