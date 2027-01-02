import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import webpush from "npm:web-push@3.6.7"
import { Buffer } from "node:buffer"
import { createECDH } from "node:crypto"

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY')!
const vapidEcdh = createECDH('prime256v1')
vapidEcdh.setPrivateKey(Buffer.from(VAPID_PRIVATE_KEY, 'base64url'))
const VAPID_PUBLIC_KEY = vapidEcdh.getPublicKey().toString('base64url')
const MAIL_WEBHOOK_URL = Deno.env.get('ATTENDANCE_ALERT_WEBHOOK_URL') || 'https://siyerobs.com/api/yoklama-uyari-mail'
const ALERT_EMAIL = Deno.env.get('ATTENDANCE_ALERT_EMAIL') || 'siyeregitimbirim@gmail.com'
const headers = { apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' }
const gunler = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi']

webpush.setVapidDetails('mailto:siyeregitimbirim@gmail.com', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)

async function rest(path: string, init: RequestInit = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { ...headers, ...(init.headers || {}) } })
  if (!response.ok) throw new Error(`${path}: ${response.status} ${await response.text()}`)
  const text = await response.text()
  return text ? JSON.parse(text) : []
}

function tarihAnahtari(date: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

async function sha256(deger: string) {
  const bytes = new TextEncoder().encode(deger)
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash)).map(byte => byte.toString(16).padStart(2, '0')).join('')
}

function dersBuTarihteMi(ders: any, tarih: string) {
  const gun = new Date(`${tarih}T12:00:00+03:00`)
  if (ders.gun !== gunler[gun.getUTCDay()]) return false
  if (ders.bitis_tarihi && tarih > ders.bitis_tarihi) return false
  if (ders.baslangic_tarihi && tarih < ders.baslangic_tarihi) return false
  if (!ders.baslangic_tarihi) return true
  const baslangic = new Date(`${ders.baslangic_tarihi}T12:00:00+03:00`)
  const monday = (date: Date) => date.getTime() - ((date.getUTCDay() + 6) % 7) * 86400000
  const hafta = Math.round((monday(gun) - monday(baslangic)) / 604800000)
  const aralik = ({ '2haftada1': 2, '3haftada1': 3, ayda1: 4 } as Record<string, number>)[ders.periyot] || 1
  return hafta >= 0 && hafta % aralik === 0
}

// Re-read immediately before each external side effect. The initial schedule
// snapshot can become stale while the job is processing subscriptions.
async function iptalEdildi(dersId: string, tarih: string) {
  const rows = await rest(`ders_oturumlari?select=tarih&ders_id=eq.${dersId}&tarih=eq.${tarih}&durum=eq.iptal&limit=1`)
  if (!Array.isArray(rows)) throw new Error('İptal durumu doğrulanamadı.')
  return rows.length > 0
}

async function mailGonder(uyari: { id: string; ders_id: string; ders_tarihi: string }) {
  const path = `yoklama_mail_isleri?uyari_id=eq.${uyari.id}`
  const [job] = await rest(path + '&select=token,deneme,sonraki_deneme,bitis,resend_id')
  if (!job) return // Historical alerts have no job.
  const now = new Date().getTime()
  if (now >= Date.parse(job.bitis) || now < Date.parse(job.sonraki_deneme) || job.deneme >= 8) return
  if (await iptalEdildi(uyari.ders_id, uyari.ders_tarihi)) return
  const deneme = job.deneme + 1
  const retry = new Date(now + Math.min(120, 5 * 2 ** job.deneme) * 60000).toISOString()
  const claimed = await rest(path + `&deneme=eq.${job.deneme}`, {
    method: 'PATCH', headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ deneme, sonraki_deneme: retry }),
  })
  if (!claimed.length) return
  let providerId = job.resend_id
  let reason = 'network'
  if (!providerId) {
    try {
      const response = await fetch(MAIL_WEBHOOK_URL, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
        headers: { 'x-attendance-token': job.token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: uyari.id }),
      })
      const result = await response.json().catch(() => null)
      if (response.ok && result?.ok === true && typeof result.id === 'string' && result.id) providerId = result.id
      else reason = `http_${response.status}_${/^[a-z0-9_]+$/i.test(result?.code || '') ? result.code : 'invalid_response'}`
    } catch { /* Store a safe reason without headers, message body or student details. */ }
  }
  await rest(path, { method: 'PATCH', body: JSON.stringify({ resend_id: providerId || null, son_hata: providerId ? null : reason }) })
  if (providerId) await rest(`yoklama_uyarilari?id=eq.${uyari.id}`, { method: 'PATCH', body: JSON.stringify({ email_gonderildi: true }) })
}

async function sorumluyaPushGonder(ders: any, sorumlu: any, tarih: string) {
  const mevcut = (await rest(`yoklama_push_hatirlatmalari?select=*&ders_id=eq.${ders.id}&ders_tarihi=eq.${tarih}&sorumlu_ogrenci_id=eq.${sorumlu.id}&limit=1`))[0]
  if (mevcut?.gonderildi) return false

  let kayit = mevcut
  if (!kayit) {
    const eklenen = await rest('yoklama_push_hatirlatmalari?select=*', {
      method: 'POST',
      headers: { Prefer: 'return=representation,resolution=ignore-duplicates' },
      body: JSON.stringify({ ders_id: ders.id, ders_tarihi: tarih, sorumlu_ogrenci_id: sorumlu.id }),
    })
    kayit = eklenen[0] || (await rest(`yoklama_push_hatirlatmalari?select=*&ders_id=eq.${ders.id}&ders_tarihi=eq.${tarih}&sorumlu_ogrenci_id=eq.${sorumlu.id}&limit=1`))[0]
  }
  if (!kayit) return false

  const abonelikler = await rest(`push_abonelikleri?select=*&kullanici_id=eq.${sorumlu.kullanici_id}`)
  if (!abonelikler.length) {
    await rest(`yoklama_push_hatirlatmalari?id=eq.${kayit.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ deneme_sayisi: (kayit.deneme_sayisi || 0) + 1, son_hata: 'Aktif push aboneliği bulunamadı' }),
    })
    return false
  }

  const bildirim = JSON.stringify({
    title: `${ders.ad} yoklamasını unutma`,
    body: `${ders.siniflar?.ad || 'Sınıf'} sınıfındaki ders başladı. Yoklamayı 24 saat içinde girmeyi unutma.`,
    tag: `yoklama-${ders.id}-${tarih}`,
    url: '/ogrenci?sekme=sorumluluk',
  })
  let gonderildi = 0
  const hatalar: string[] = []

  if (await iptalEdildi(ders.id, tarih)) return false
  await Promise.all(abonelikler.map(async (abonelik: any) => {
    try {
      await webpush.sendNotification({ endpoint: abonelik.endpoint, keys: { p256dh: abonelik.p256dh, auth: abonelik.auth } }, bildirim)
      gonderildi++
    } catch (error: any) {
      if ([400, 404, 410].includes(error?.statusCode)) {
        await rest(`push_abonelikleri?id=eq.${abonelik.id}`, { method: 'DELETE' })
      }
      hatalar.push(error instanceof Error ? error.message : 'Push gönderilemedi')
    }
  }))

  await rest(`yoklama_push_hatirlatmalari?id=eq.${kayit.id}`, {
    method: 'PATCH',
    body: JSON.stringify({
      gonderildi: gonderildi > 0,
      gonderilme_tarihi: gonderildi > 0 ? new Date().toISOString() : null,
      deneme_sayisi: (kayit.deneme_sayisi || 0) + 1,
      son_hata: hatalar.length ? hatalar.join('; ').slice(0, 1000) : null,
    }),
  })
  return gonderildi > 0
}

Deno.serve(async (req) => {
  try {
    const sunulanAnahtar = req.headers.get('x-cron-secret') || ''
    const kayit = (await rest('sistem_anahtarlari?select=deger_hash&anahtar=eq.attendance_cron_secret&limit=1'))[0]
    if (!sunulanAnahtar || !kayit?.deger_hash || await sha256(sunulanAnahtar) !== kayit.deger_hash) {
      return Response.json({ ok: false, error: 'Yetkisiz istek' }, { status: 401 })
    }

    const sorumluluklar = await rest('ders_sorumlulari?select=id,ogrenci_id,ders_id')
    const nuri = (await rest(`kullanicilar?select=id,email&email=eq.${encodeURIComponent(ALERT_EMAIL)}&limit=1`))[0]
    const simdi = new Date()
    const bugun = tarihAnahtari(simdi)
    const adayTarihler = [1, 2, 3].map(gun => tarihAnahtari(new Date(simdi.getTime() - gun * 86400000)))
    let olusturulan = 0
    let pushGonderilen = 0

    for (const sorumluluk of sorumluluklar) {
      const ders = (await rest(`dersler?select=id,ad,gun,saat,program,periyot,baslangic_tarihi,bitis_tarihi,sinif_id,siniflar!inner(ad,program_id)&id=eq.${sorumluluk.ders_id}&aktif=eq.true&limit=1`))[0]
      if (!ders) continue
      const sorumlu = (await rest(`ogrenciler?select=id,kullanici_id,kullanicilar!inner(ad,soyad)&id=eq.${sorumluluk.ogrenci_id}&aktif=eq.true&limit=1`))[0]
      if (!sorumlu) continue

      const oturumlar = await rest(`ders_oturumlari?select=tarih,durum,gerceklesen_saat&ders_id=eq.${ders.id}&tarih=gte.${adayTarihler[2]}&tarih=lte.${bugun}`)
      const dersTarihi = (tarih: string) => {
        if (oturumlar.some((o: any) => o.tarih === tarih && o.durum === 'iptal')) return null
        const ek = oturumlar.find((o: any) => o.tarih === tarih && o.durum === 'ek_ders')
        if (ek) return { ...ders, saat: ek.gerceklesen_saat }
        const day = gunler[new Date(`${tarih}T12:00:00+03:00`).getUTCDay()]
        const slot = ders.program?.length ? ders.program.find((slot: any) => slot.gun === day) : { gun: ders.gun, saat: ders.saat }
        const scheduled = slot ? { ...ders, ...slot } : null
        return scheduled && dersBuTarihteMi(scheduled, tarih) ? scheduled : null
      }
      const bugunkuDers = dersTarihi(bugun)
      if (bugunkuDers?.saat) {
        const dersBaslangici = new Date(`${bugun}T${bugunkuDers.saat.slice(0, 5)}:00+03:00`).getTime()
        const gecenSure = simdi.getTime() - dersBaslangici
        if (gecenSure >= 0 && gecenSure < 60 * 60 * 1000) {
          const ogrenciler = await rest(`ogrenciler?select=id&sinif_id=eq.${ders.sinif_id}&aktif=eq.true`)
          const yoklamalar = await rest(`yoklamalar?select=id&ders_id=eq.${ders.id}&tarih=eq.${bugun}`)
          if (ogrenciler.length && yoklamalar.length < ogrenciler.length && await sorumluyaPushGonder(ders, sorumlu, bugun)) {
            pushGonderilen++
          }
        }
      }

      for (const tarih of adayTarihler) {
        const tarihliDers = dersTarihi(tarih)
        if (!tarihliDers) continue
        const kapanis = new Date(`${tarih}T${(tarihliDers.saat || '23:59').slice(0, 5)}:00+03:00`).getTime() + 86400000
        if (simdi.getTime() < kapanis) continue

        const ogrenciler = await rest(`ogrenciler?select=id&sinif_id=eq.${ders.sinif_id}&aktif=eq.true`)
        const yoklamalar = await rest(`yoklamalar?select=id&ders_id=eq.${ders.id}&tarih=eq.${tarih}`)
        if (!ogrenciler.length || yoklamalar.length >= ogrenciler.length) continue

        let uyari = (await rest(`yoklama_uyarilari?select=*&ders_id=eq.${ders.id}&ders_tarihi=eq.${tarih}&limit=1`))[0]
        if (!uyari) {
          if (await iptalEdildi(ders.id, tarih)) continue
          const eklenen = await rest('yoklama_uyarilari?select=*', {
            method: 'POST',
            headers: { Prefer: 'return=representation,resolution=ignore-duplicates' },
            body: JSON.stringify({ ders_id: ders.id, ders_tarihi: tarih, sorumlu_ogrenci_id: sorumlu.id }),
          })
          uyari = eklenen[0] || (await rest(`yoklama_uyarilari?select=*&ders_id=eq.${ders.id}&ders_tarihi=eq.${tarih}&limit=1`))[0]
        }
        if (!uyari) continue

        const sorumluAdi = `${sorumlu.kullanicilar?.ad || ''} ${sorumlu.kullanicilar?.soyad || ''}`.trim()
        const baslik = `Eksik yoklama: ${ders.ad}`
        const icerik = `${ders.siniflar?.ad || 'Sınıf'} sınıfındaki ${ders.ad} dersinin ${tarih} tarihli yoklaması 24 saat içinde tamamlanmadı.\n\nSorumlu öğrenci: ${sorumluAdi || 'Belirtilmedi'}\nGirilen kayıt: ${yoklamalar.length}/${ogrenciler.length}`

        if (!uyari.duyuru_id && nuri?.id) {
          if (await iptalEdildi(ders.id, tarih)) continue
          const duyurular = await rest('duyurular?select=id', {
            method: 'POST', headers: { Prefer: 'return=representation' },
            body: JSON.stringify({ program_id: ders.siniflar.program_id, baslik, icerik, yayinlayan_id: nuri.id, hedef_tipi: 'ogrenci', hedef_kullanici_id: nuri.id }),
          })
          if (duyurular[0]?.id) {
            await rest(`yoklama_uyarilari?id=eq.${uyari.id}`, { method: 'PATCH', body: JSON.stringify({ duyuru_id: duyurular[0].id }) })
          }
        }

        if (!uyari.email_gonderildi) {
          try { await mailGonder(uyari) }
          catch { console.error('Yoklama e-posta işlemi başarısız', uyari.id) }
        }
        olusturulan++
      }
    }
    return Response.json({ ok: true, processed: olusturulan, pushSent: pushGonderilen })
  } catch (error) {
    console.error('check-yoklama-reminders:', error)
    return Response.json({ ok: false, error: error instanceof Error ? error.message : 'Bilinmeyen hata' }, { status: 500 })
  }
})
