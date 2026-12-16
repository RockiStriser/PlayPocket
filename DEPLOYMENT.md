# Panduan Deploy PocketParty TV

PocketParty TV adalah aplikasi full-stack real-time yang menggunakan **Node.js (Express) + Socket.IO** untuk menyinkronkan layar TV dengan kontroler smartphone (tanpa login), serta antarmuka **React 15 / Vite / Tailwind CSS / Three.js 3D**.

Karena Vercel menggunakan arsitektur *Serverless Functions* yang tidak mendukung koneksi WebSocket persisten (Socket.IO) dalam jangka panjang, berikut adalah panduan dan pilihan terbaik untuk mendeploy aplikasi ini:

---

## Opsi 1: Deploy Full-Stack Real-Time di Render, Railway, atau Fly.io (Rekomendasi Utama)
Platform seperti **Render.com**, **Railway.app**, atau **Fly.io** mendukung server Node.js persisten sehingga Socket.IO berjalan sempurna.

1. **GitHub Repository**:
   - Push kode project ini ke GitHub repository Anda.
2. **Render.com (Web Service)**:
   - Buat Web Service baru di [Render Dashboard](https://dashboard.render.com).
   - Hubungkan repository GitHub Anda.
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start` (atau `node server.ts`)
   - **Environment Variables**:
     - `NODE_ENV`: `production`
3. **Railway.app**:
   - Import repository GitHub Anda ke Railway.
   - Railway otomatis mendeteksi `package.json` (`npm run build` dan `npm start`).

---

## Opsi 2: Deploy Frontend ke Vercel + Backend WebSocket ke Render/Railway
Jika Anda ingin hosting frontend di Vercel:

1. **Deploy Backend (Socket.IO)** di Render/Railway dan dapatkan URL backend (contoh: `https://pocketparty-backend.onrender.com`).
2. **Konfigurasi Frontend** agar terhubung ke URL backend tersebut.
3. Buat file `vercel.json` di root project untuk mengarahkan build Vite:
```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "framework": "vite"
}
```
4. Hubungkan repository ke Vercel dan deploy sebagai proyek Vite.
