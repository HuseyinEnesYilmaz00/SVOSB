<p align="center"><img src="docs/readme/kapak.jpg" alt="SVOSB öğrenci ekranı: haftalık ders programı" width="100%"></p>

<h1 align="center">Siyer Vakfı Öğrenci Bilgi Sistemi</h1>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js">
  <img src="https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS">
  <img src="https://img.shields.io/badge/Supabase-3ECF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase">
  <img src="https://img.shields.io/badge/Cloudflare_Workers-F38020?style=flat-square&logo=cloudflare&logoColor=white" alt="Cloudflare Workers">
</p>

**Çağın Musabları**, **Çağın Esmaları** ve **Siyer Akademi** programları için öğrenci yönetim platformu. Dersler, yoklama, notlar, ödevler ve duyurular tek yerde durur.

## Kim ne yapar?

| 🛡️ Yönetici | 🧑‍🏫 Öğretmen | 🎓 Öğrenci |
|:---|:---|:---|
| Öğrenci, hoca, sınıf ve ders kayıtları | Yoklama alma | Haftalık ders programı |
| Devam, not ve ödev takibi | Sınav ekleme ve not girişi | Notlar ve devam durumu |
| Sınıf, tek öğrenci ya da herkese duyuru | Ödev verme | Word dosyasıyla ödev teslimi |
| Genel bakış ve Excel'e aktarma | Duyurular | Gelişim grafiği ve rozetler |

## Ekranlar

<table>
  <tr>
    <td width="50%"><img src="docs/readme/giris.jpg" alt="Giriş ekranı"></td>
    <td width="50%"><img src="docs/readme/dersler.jpg" alt="Öğrencinin dersleri, notları ve ödevleri"></td>
  </tr>
  <tr>
    <td align="center">Giriş</td>
    <td align="center">Dersler, ödevler ve notlar</td>
  </tr>
</table>

<sub>Görüntülerdeki kişiler, notlar ve dersler örnektir.</sub>

## Kurulum

Uygulama `svobs` klasöründedir.

```bash
git clone https://github.com/HuseyinEnesYilmaz00/SVOSB.git
cd SVOSB/svobs
npm ci
npm run dev
```

`svobs/.env.local` dosyasına şu değerler yazılır:

| Değişken | Ne için |
|:---|:---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase projesinin adresi |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Tarayıcıda kullanılan açık anahtar |
| `SUPABASE_SERVICE_ROLE_KEY` | Sunucu işlemleri, gizli tutulur |
| `RESEND_API_KEY` | Duyuru e-postaları |
| `OPENROUTER_API_KEY` | Ödevlere yapay zekâ geri bildirimi |

Veritabanı şeması bu depoda yoktur, tabloların Supabase projesinde hazır olması gerekir.

## Lisans

[MIT](LICENSE) © 2026 Hüseyin Enes Yılmaz

## Canlı ve yayınlama

Canlı adres: [siyerobs.com](https://siyerobs.com)

Cloudflare Workers yayını için:

```bash
cd svobs
npm run build
npm run deploy
```

