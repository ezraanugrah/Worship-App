# Memasang Worship-App online

Worship-App berjalan di browser dan tetap bisa dipakai tanpa internet setelah dibuka sekali. Supaya semua laptop membuka alamat yang sama dan selalu mendapat versi terbaru, taruh aplikasinya di Vercel (atau hosting statis lain yang memakai HTTPS).

## Vercel

1. Di Vercel, **Add New › Project**, pilih repo GitHub Worship-App.
2. Framework **Vite**, perintah build `npm run build`, folder hasil `dist` (Vercel biasanya mengisinya sendiri).
3. **Settings › Environment Variables** (semuanya boleh dikosongkan):

   | Nama | Isi | Gunanya |
   | --- | --- | --- |
   | `VITE_APP_HOST` | alamat utama, mis. `nama-gereja.vercel.app` (tanpa `https://`) | Bila aplikasi dibuka dari alamat salinan Vercel lain yang tidak pernah diperbarui, muncul peringatan dengan tautan ke alamat ini. Kosong: tidak ada peringatan. |
   | `VITE_SYNC_URL` | Project URL Supabase | Sinkron lagu, media, tema, dan jadwal antar laptop. Lihat [SYNC.md](SYNC.md). |
   | `VITE_SYNC_KEY` | anon / publishable key Supabase | Pasangan `VITE_SYNC_URL`. |

4. Deploy. Setiap push ke cabang utama membuat versi baru; laptop yang sedang membuka aplikasi melihat banner **Versi baru Worship-App tersedia**.

Setiap gereja atau tim memakai project Supabase sendiri; data satu tim tidak tercampur dengan tim lain.

## Tanpa hosting

`npm run build` lalu `npm run preview` menjalankan aplikasi di laptop itu saja (`http://127.0.0.1:4173`). Data tersimpan di browser laptop tersebut.
