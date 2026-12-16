# Product Requirement Document (PRD): **PocketParty TV** (Web Motion Party Game)

## 1. Executive Summary & Problem Statement
* **Overview:** **PocketParty TV** adalah platform *local party game* berbasis web yang mengubah browser bawaan Smart TV menjadi layar konsol utama dan smartphone anggota keluarga menjadi kontroler gerak (*motion controller*) tanpa perlu menginstal aplikasi maupun melakukan *login*.
* **Problem:** Bermain game konsol berbasis gerak (seperti Nintendo Wii Sports) bersama keluarga di ruang tamu membutuhkan perangkat keras khusus yang mahal dan kontroler fisik tambahan untuk setiap pemain. Sementara itu, aplikasi *party game* ponsel biasa membuat pemain menunduk menatap layar masing-masing, mengurangi interaksi sosial di ruang keluarga.
* **Objective:** Menghadirkan pengalaman bermain game gerak interaktif (*Bowling, Tennis, Badminton, Racing, Fishing,* dan *Family Quiz*) di layar Smart TV menggunakan perangkat yang sudah ada di rumah (Smart TV + HP anggota keluarga) melalui domain web gratis (HTTPS) dengan sistem ruangan instan tanpa akun.

---

## 2. Target Users & Personas
* **Host / Inisiator (Bev):** Membuka alamat web **PocketParty TV** melalui browser Smart TV di ruang keluarga dan mengarahkan anggota keluarga untuk memindai QR Code yang tampil di layar.
* **Pemain Keluarga (Orang Tua & Adik):** Anggota keluarga dengan berbagai rentang usia dan tingkat melek teknologi. Membutuhkan akses instan tanpa *login*, tanpa *install* aplikasi (cukup *scan* QR Code dari kamera HP dan ketik nama panggilan), serta kontrol gerak yang intuitif (ayun, miringkan, atau ketuk tombol besar).
* **Environmental Constraints:**
  * Layar TV diakses melalui **Browser Bawaan Smart TV** (umumnya berbasis Chromium/WebKit dengan keterbatasan RAM/CPU dibanding PC).
  * Kontroler diakses melalui browser HP (Chrome di Android / Safari di iOS).
  * **Deployment & Keamanan:** Dihosting menggunakan layanan *cloud hosting / free domain* gratis (seperti Render, Railway, atau Fly.io) yang menyediakan **sertifikat SSL (HTTPS) otomatis**, sehingga API sensor gerak browser (`DeviceMotion` & `DeviceOrientation`) langsung diizinkan oleh browser HP tanpa perlu menyalakan laptop/server lokal.

---

## 3. Success Metrics & KPIs
* **Connection Time (Time-to-Join):** Anggota keluarga dapat masuk ke lobi game di TV dalam waktu **< 15 detik** sejak memindai QR Code (tanpa proses registrasi/login).
* **Input-to-Screen Latency:** Jeda antara ayunan/kemiringan HP hingga respons visual di TV berada di bawah **< 100 ms** melalui koneksi WebSocket.
* **Smart TV Frame Rate:** Rendering grafis di browser Smart TV berjalan stabil di **30–60 FPS** tanpa *memory leak* atau *crash*.
* **Zero-Friction Onboarding:** **100%** anggota keluarga dapat bergabung hanya dengan nama panggilan (*nickname*) dan langsung bermain tanpa mengunduh aplikasi maupun membuat akun.

---

## 4. User Stories & Acceptance Criteria

### US-01: Akses Instan Tanpa Login & Bergabung via QR Code
* *As a* Pemain Keluarga, *I want to* membuka web di TV tanpa login, lalu memindai QR Code di layar TV menggunakan HP saya dan memasukkan nama panggilan, *so that* saya bisa langsung terhubung sebagai pemain dalam hitungan detik.
* **Acceptance Criteria:**
  * [ ] Saat browser Smart TV membuka halaman utama (`/`), server otomatis membuat **4-digit Room Code** acak (misal: `KLMN`) dan menampilkan QR Code dinamis yang mengarah ke URL ruangan tersebut (contoh: `https://pocketparty.onrender.com/play?room=KLMN`).
  * [ ] Tidak ada halaman *login*, *password*, atau autentikasi pihak ketiga baik di layar TV maupun HP.
  * [ ] Saat HP membuka tautan QR Code, muncul kolom input *Nickname* (maks. 12 karakter), pilihan warna/avatar, dan tombol **"Izinkan Sensor & Gabung"**.
  * [ ] Nama pemain langsung muncul di daftar lobi layar TV dalam < 1 detik dan terisolasi khusus di ruangan tersebut.

### US-02: Bermain Game Ayunan (Bowling, Tennis, Badminton)
* *As a* Pemain Keluarga, *I want to* mengayunkan HP saya layaknya bola boling atau raket, *so that* karakter/bola di TV bergerak sesuai kekuatan dan arah ayunan saya.
* **Acceptance Criteria:**
  * [ ] HP mengirimkan vektor akselerasi puncak (*peak acceleration*) dan sudut rotasi saat tombol tahan dilepas (untuk Bowling) atau saat kecepatan ayunan melewati ambang batas *threshold* (untuk Tennis/Badminton).
  * [ ] HP memberikan umpan balik getaran singkat (`navigator.vibrate(50)`) saat bola dilepas atau dipukul.

### US-03: Bermain Game Kemiringan (Kart / Motor Racing)
* *As a* Pemain Keluarga, *I want to* memegang HP secara horizontal seperti setir dan memiringkannya ke kiri/kanan, *so that* kendaraan saya di TV berbelok secara proporsional.
* **Acceptance Criteria:**
  * [ ] Kemiringan sudut *beta/gamma* HP dipetakan mulus ke sudut kemudi kendaraan (-45° hingga +45°) dengan zona mati (*deadzone*) ±5° agar kendaraan tidak bergetar saat lurus.
  * [ ] Layar HP menampilkan pedal Gas dan Rem berukuran besar yang mudah ditekan ibu jari tanpa melihat layar HP.

### US-04: Bermain Game Memancing & Kuis Keluarga (Fishing & Trivia Quiz)
* *As a* Pemain Keluarga, *I want to* melempar kail dan menyentak HP saat ikan menyambar, serta menjawab kuis cepat dari layar HP, *so that* ada variasi permainan santai untuk seluruh anggota keluarga.
* **Acceptance Criteria:**
  * [ ] **Fishing:** Ayunan ke depan melempar umpan; saat ikan menggigit, HP bergetar beruntun; pemain harus menyentak HP ke atas dan memutar gerakan menggulung (*reeling*) untuk menarik ikan.
  * [ ] **Family Quiz:** Pertanyaan dan pilihan jawaban A/B/C/D tampil di TV, sementara layar HP berubah menjadi 4 tombol warna besar dengan penghitung waktu mundur (*speed bonus*).

---

## 5. Functional & System Requirements

### A. Arsitektur Sistem & Tech Stack (Cloud Free-Tier Optimized)
* **Hosting & Domain:** Layanan *cloud PaaS* gratis (Render / Railway / Fly.io) dengan subdomain HTTPS gratis bawaan.
* **Backend Server:** **Node.js** + **Express** + **Socket.IO**.
* **Ephemeral In-Memory State (Tanpa Database):** Seluruh data ruangan (*Room ID*, daftar pemain, skor, dan status game) disimpan di memori RAM server (`Map` / Object JavaScript). Ruangan otomatis dihapus dari memori apabila layar TV ditutup atau tidak ada aktivitas selama 15 menit.
* **TV Host Frontend (`/`):** HTML5, CSS3, Vanilla JS + **HTML5 Canvas 2D / Three.js (Low-Poly)** yang ringan dan kompatibel dengan browser bawaan Smart TV.
* **Mobile Controller Frontend (`/play`):** Mobile-first HTML5/JS, Web Vibration API, dan Sensor Wrapper (`DeviceMotionEvent` & `DeviceOrientationEvent`).

### B. Katalog Mini-Game & Mekanika Input
| Game | Pemain | Mekanika Sensor HP | Logika Utama di TV |
| :--- | :--- | :--- | :--- |
| **1. Pin Party Bowling** | 1–4 (Bergantian) | Tahan tombol jempol + ayunkan HP dari bawah ke atas, lalu lepas tombol. | Menghitung kecepatan ayunan (*power*) dan kemiringan pergelangan (*spin*) untuk fisika jatuhnya 10 pin. |
| **2. Smash Court (Tennis & Badminton)** | 1v1 / 2v2 | Ayunkan HP ke depan (*forehand/backhand*) atau ke atas (*smash*) saat bola mendekat. | Deteksi *timing window* ayunan; ayunan lebih cepat menghasilkan pukulan *smash* yang lebih kencang. |
| **3. Pocket GP Racing** | 2–4 (Split-Screen) | Posisi HP *landscape*; miringkan kiri/kanan (*tilt*) untuk setir + tombol Gas/Rem. | Lintasan sirkuit *top-down* atau *pseudo-3D* dengan *checkpoint* dan *power-up* sederhana. |
| **4. Lake Master Fishing** | 2–4 (Bersamaan) | Ayun untuk lempar kail -> tunggu getaran -> sentak ke atas -> putar HP untuk menggulung. | Menarik ikan dengan berbagai ukuran/bobot; ketegangan senar putus jika ditarik terlalu paksa. |
| **5. Family Brain Quiz** | 2–8 (Bersamaan) | Layar HP menampilkan 4 tombol warna (Merah, Biru, Kuning, Hijau). | Bank soal kategori umum/keluarga/tebak gambar; poin dihitung berdasarkan akurasi + kecepatan. |

### C. Manajemen Sesi & State Machine
1. `LOBBY`: TV menampilkan 4-digit *Room Code* & QR Code. Pemain bergabung dengan *nickname*, memilih avatar, dan menekan tombol "Siap" (*Ready*). Pemain pertama (P1) bertindak sebagai *Party Leader* yang bisa memilih game langsung dari layar HP-nya.
2. `TUTORIAL_OVERLAY`: Sebelum setiap mini-game dimulai, TV menampilkan ilustrasi cara memegang dan menggerakkan HP selama 5 detik.
3. `IN_GAME`: Pengiriman data sensor HP ke TV dibatasi (*throttled*) pada frekuensi **20–25 Hz** (setiap 40–50 ms) dalam payload JSON ringkas agar tetap hemat kuota dan anti-lag di hosting gratis.
4. `PODIUM / SCOREBOARD`: Menampilkan rekap skor, gelar lucu (misal: *"Raja Gutter"*, *"Jempol Kilat"*), dan opsi untuk bermain ulang atau kembali ke menu utama.

---

## 6. Non-Functional Requirements (NFR)
* **Strict Room Isolation:** Validasi *Room Code* di sisi server memastikan data input dari satu keluarga tidak pernah bocor ke layar TV pengguna lain yang mengakses domain yang sama.
* **Screen Wake Lock:** Menggunakan `navigator.wakeLock.request('screen')` pada halaman kontroler HP agar layar HP pemain tidak mati/terkunci otomatis di tengah permainan.
* **Graceful Reconnection:** Menyimpan `roomCode` dan `playerId` sementara di `sessionStorage` browser HP. Jika sinyal terputus sesaat atau halaman ter-refresh, pemain otomatis masuk kembali ke ruangan tanpa mengulang dari awal.
* **Cold-Start Handling (Free Hosting):** Menampilkan indikator status koneksi (*"Menghubungkan ke server..."*) pada layar TV saat server gratisan sedang bangun dari mode tidur (*sleep/cold start*).
* **TV Browser Optimization:** Menghindari aset gambar/tekstur berukuran besar dan meminimalkan manipulasi DOM berat selama *gameplay* agar browser bawaan Smart TV berjalan mulus.

---

## 7. Delivery Phases & Milestone Roadmap

### Phase 1: Walking Skeleton & Core Engine (MVP)
* Setup proyek Node.js + Express + Socket.IO dengan manajemen *Room 4-Huruf* tanpa login.
* Tampilan lobi TV (QR Code dinamis) + navigasi menu TV yang dikendalikan oleh *Party Leader* (P1) dari HP.
* Pembacaan sensor gerak HP (`DeviceMotion` & `DeviceOrientation`) beserta getaran (*haptics*) dan *Touch Fallback*.
* **Game Pertama (MVP):** **Pin Party Bowling** (1–4 pemain bergantian) + **Family Brain Quiz** (2–8 pemain serentak).
* Deploy ke layanan *free hosting / domain* HTTPS (Render/Railway) untuk uji coba langsung di Smart TV.

### Phase 2: Real-Time Action & Split-Screen Games
* Implementasi sistem deteksi ayunan *real-time* untuk **Smash Court (Tennis & Badminton)**.
* Implementasi sistem kemudi *tilt* untuk **Pocket GP Racing** (2–4 pemain *split-screen*).
* Penambahan efek suara (*SFX*) ceria dan musik latar di layar TV.

### Phase 3: Relaxation Mode & Polish
* Implementasi mini-game **Lake Master Fishing** dengan indikator ketegangan senar dan variasi ikan.
* Sistem turnamen *Pentathlon* (memainkan 3–5 game beruntun untuk mencari juara keluarga).
* Penyempurnaan visual UI, animasi konfeti, dan penambahan paket soal kuis keluarga.

---

## 8. Risks, Dependencies & Out of Scope
* **Risks & Mitigation:**
  * *Risiko HP terlepas saat diayunkan terlalu kencang:* Tambahkan peringatan visual di layar TV sebelum game *swing* dimulai (*"Pegang HP dengan erat / gunakan tali casing"*).
  * *Risiko pemblokiran sensor di iOS/Android atau HP tanpa Gyroscope:* Sediakan tombol eksplisit `"Aktifkan Sensor"` yang memicu `DeviceMotionEvent.requestPermission()` serta mode cadangan tombol sentuh/geser (*Touch/Swipe Fallback*) agar semua jenis HP tetap bisa ikut bermain.
* **Dependencies:** Koneksi internet stabil di Smart TV dan HP pemain untuk terhubung ke server WebSocket *free domain*.
* **Out of Scope (Tidak Dibangun pada Versi Ini):**
  * Sistem registrasi akun, *login*, password, atau profil pengguna permanen.
  * Penyimpanan riwayat skor jangka panjang di database eksternal (SQL/NoSQL).
  * Pembuatan aplikasi native Android (`.apk`) atau iOS (`.ipa`).