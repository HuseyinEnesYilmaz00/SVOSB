'use client'
import { istanbulDateKey } from '@/lib/responsible-schedule'
import { toast } from 'sonner'
import { LessonReadingEditor } from '@/components/student/lesson-reading-editor'
import { conflictingLesson } from '@/lib/exam-lesson'
import { saveExamGrades } from '@/lib/save-grades'

import { studentAverages } from '@/lib/averages'
import { programGorunenAdi, programTema } from '@/lib/tema'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import { ui } from '@/lib/ui'
import { WorkspaceShell } from '@/components/workspace/workspace-shell'
import dynamic from 'next/dynamic'
const ExportButton = dynamic(() => import('@/components/ui/ExportButton'))
import { motion, AnimatePresence } from "framer-motion"
import { DockItem } from "@/components/FloatingDock"
import { Users, BookOpen, CalendarCheck, FileCheck, MoreHorizontal, GraduationCap, FileText, Bell, LayoutDashboard, Download } from "lucide-react"
import { guncelAkademikDonem } from '@/lib/donem'

type YoklamaHedefi = { ders_id: string, ders_tarihi: string, dersler: { sinif_id: string } }

const ADMIN_ANA_SEKMELER: DockItem[] = [
  { id: "ogrenciler", ad: "Öğrenciler", ikon: Users },
  { id: "dersler", ad: "Dersler", ikon: BookOpen },
  { id: "yoklama", ad: "Devam", ikon: CalendarCheck },
  { id: "odevler", ad: "Ödevler", ikon: FileCheck },
  { id: "diger", ad: "Diğer", ikon: MoreHorizontal },
];

const DIGER_SEKMELER = [
  { id: "siniflar", ad: "Sınıflar", ikon: GraduationCap },
  { id: "notlar", ad: "Notlar", ikon: FileText },
  { id: "duyurular", ad: "Duyurular", ikon: Bell },
  { id: "genelbakis", ad: "Genel Bakış", ikon: LayoutDashboard },
  { id: "disaaktar", ad: "Dışa Aktar", ikon: Download },
];

export default function AdminPage() {
  const [kullanici, setKullanici] = useState<any>(null)
  const [programlar, setProgramlar] = useState<any[]>([])
  const [aktifProgram, setAktifProgram] = useState<any>(null)
  const [hedef, setHedef] = useState<YoklamaHedefi | null>(null)
  const [aktifSekme, setAktifSekme] = useState('ogrenciler')
  const [disaAktarAcik, setDisaAktarAcik] = useState(false);
  const [yukleniyor, setYukleniyor] = useState(true)
  const [hata, setHata] = useState('')
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    async function yukle() {
      const { data: { user }, error: oturumHata } = await supabase.auth.getUser()
      if (oturumHata) {
        setHata(`Oturum doğrulanamadı: ${oturumHata.message}`)
        setYukleniyor(false)
        return
      }
      if (!user) { router.push('/giris'); return }

      const { data: k } = await supabase
        .from('kullanicilar')
        .select('*')
        .eq('id', user.id)
        .single()

      if (!k || !['super_admin', 'program_admin'].includes(k.rol)) {
        router.push('/giris'); return
      }

      setKullanici(k)

      let programSorgu = supabase.from('programlar').select('*').order('ad')

      if (k.rol === 'program_admin') {
        const { data: kp, error: kpHata } = await supabase
          .from('kullanici_programlar')
          .select('program_id')
          .eq('kullanici_id', user.id)

        if (kpHata) {
          setHata(`Program yetkileri yüklenemedi: ${kpHata.message}`)
          setYukleniyor(false)
          return
        }

        const izinliIdler = (kp || []).map((x: any) => x.program_id)
        if (izinliIdler.length === 0) {
          setHata('Bu admin hesabına henüz bir program yetkisi tanımlanmamış.')
          setYukleniyor(false)
          return
        }
        programSorgu = programSorgu.in('id', izinliIdler)
      }

      const { data: p, error: programHata } = await programSorgu

      if (programHata) {
        setHata(`Programlar yüklenemedi: ${programHata.message}`)
      } else if (!p || p.length === 0) {
        setHata('Bu admin hesabının görüntüleyebileceği program bulunamadı.')
      }

      if (p && p.length > 0) {
        setProgramlar(p)
        setAktifProgram(p[0])
      }

      setYukleniyor(false)
    }
    yukle()
  }, [])

  async function cikisYap() {
    await supabase.auth.signOut()
    router.push('/giris')
  }

  if (yukleniyor) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">Yükleniyor...</p>
      </div>
    )
  }

  if (hata) {
    return (
      <div className="min-h-svh bg-background flex items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-destructive/20 bg-card p-6 text-center shadow-sm">
          <p className="text-sm font-medium text-foreground">Admin paneli açılamadı</p>
          <p className="mt-2 text-sm text-muted-foreground">{hata}</p>
          <button type="button" onClick={cikisYap} className="mt-5 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
            Çıkış yap
          </button>
        </div>
      </div>
    )
  }

  const tema = programTema(aktifProgram?.ad || '')

  return (
  <div className={`tema-${tema} min-h-svh bg-background`}>
      <WorkspaceShell role="Yönetim" name={`${kullanici?.ad || ''} ${kullanici?.soyad || ''}`} context={programGorunenAdi(aktifProgram?.ad)}
        items={[...ADMIN_ANA_SEKMELER.filter(item => item.id !== 'diger'), ...DIGER_SEKMELER]}
        active={aktifSekme} onSelect={id => id === 'disaaktar' ? setDisaAktarAcik(true) : (setHedef(null), setAktifSekme(id))} onLogout={cikisYap}
        selector={<label className="block text-xs font-medium text-muted-foreground">Eğitim programı
          <select aria-label="Eğitim programı" value={aktifProgram?.id || ''} onChange={event => { setHedef(null); setAktifProgram(programlar.find(program => program.id === event.target.value)) }} className="workspace-context-select mt-2">
            {programlar.map(program => <option key={program.id} value={program.id}>{programGorunenAdi(program.ad)}</option>)}
          </select>
        </label>}>
        <AnimatePresence mode="wait">
          <motion.div
            key={`${aktifProgram?.id}-${aktifSekme}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
          >
            {aktifSekme === "ogrenciler" && (
              <OgrencilerSekme programId={aktifProgram?.id} supabase={supabase} tema={tema} />
            )}
            {aktifSekme === "siniflar" && (
              <SiniflarSekme programId={aktifProgram?.id} supabase={supabase} tema={tema} />
            )}
            {aktifSekme === "dersler" && (
              <DerslerSekme programId={aktifProgram?.id} supabase={supabase} kullanici={kullanici} />
            )}
            {aktifSekme === "yoklama" && (
              <YoklamaSekmesi hedef={hedef} programId={aktifProgram?.id} supabase={supabase} kullanici={kullanici} tema={tema} />
            )}
            {aktifSekme === "notlar" && (
              <NotlarSekmesi programId={aktifProgram?.id} supabase={supabase} />
            )}
            {aktifSekme === "odevler" && (
              <OdevlerSekmesi programId={aktifProgram?.id} supabase={supabase} />
            )}
            {aktifSekme === "duyurular" && (
              <DuyurularSekmesi yoklamaAc={uyari => {
                setHedef(uyari)
                setAktifSekme('yoklama')
              }} programId={aktifProgram?.id} supabase={supabase} kullanici={kullanici} />
            )}
            {aktifSekme === "genelbakis" && (
              <GenelBakisSekmesi programId={aktifProgram?.id} supabase={supabase} tema={tema} />
            )}
          </motion.div>
        </AnimatePresence>
        {disaAktarAcik && <ExportButton
          izinliProgramIdler={aktifProgram ? [aktifProgram.id] : []} 
          disaAktarAcik={disaAktarAcik} 
          onKapat={() => setDisaAktarAcik(false)} 
        />}
      </WorkspaceShell>
    </div>
  );
}

// ===== SINIFLAR =====
function SiniflarSekme({ programId, supabase, tema }: { programId: string, supabase: any, tema: string }) {
  const [siniflar, setSiniflar] = useState<any[]>([])
  const [yukleniyor, setYukleniyor] = useState(true)
  const [modalAcik, setModalAcik] = useState(false)
  const [yeniAd, setYeniAd] = useState('')
  const [yeniDonem, setYeniDonem] = useState(() => guncelAkademikDonem())
  const [kaydediyor, setKaydediyor] = useState(false)
  const [arsivGoster, setArsivGoster] = useState(false)

  const [gecmisModalAcik, setGecmisModalAcik] = useState(false)
  const [secilenArsivSinif, setSecilenArsivSinif] = useState<any>(null)
  const [gecmisNotlar, setGecmisNotlar] = useState<any[]>([])
  const [gecmisYoklamalar, setGecmisYoklamalar] = useState<any[]>([])
  const [gecmisYukleniyor, setGecmisYukleniyor] = useState(false)
  const [gecmisSekme, setGecmisSekme] = useState<'genelbakis' | 'notlar' | 'yoklamalar'>('genelbakis')
  const [arsivDisaAktarAcik, setArsivDisaAktarAcik] = useState(false)

  async function yukle() {
    if (!programId) return
    setYukleniyor(true)
    let query = supabase.from('siniflar').select('*').eq('program_id', programId).order('ad')

    if (arsivGoster) {
      query = query.eq('arsivlendi', true)
    } else {
      query = query.or('arsivlendi.eq.false,arsivlendi.is.null')
    }

    const { data } = await query
    setSiniflar(data || [])
    setYukleniyor(false)
  }

  useEffect(() => { yukle() }, [programId, arsivGoster])

  async function sinifEkle() {
    if (!yeniAd.trim()) return
    setKaydediyor(true)
    await supabase.from('siniflar').insert({
      program_id: programId,
      ad: yeniAd.trim(),
      donem: yeniDonem.trim() || guncelAkademikDonem()
    })
    setYeniAd('')
    setYeniDonem('')
    setModalAcik(false)
    setKaydediyor(false)
    yukle()
  }

  function sinifSil(id: string) {
    toast('Bu sınıf silinecek', {
      description: 'Bu işlem geri alınamaz.',
      action: {
        label: 'Sil',
        onClick: async () => {
          await supabase.from('siniflar').delete().eq('id', id)
          toast.success('Sınıf silindi')
          yukle()
        },
      },
      cancel: { label: 'Vazgeç', onClick: () => {} },
    })
  }

  function sinifArsivle(id: string) {
    toast('Bu sınıf arşive kaldırılacak', {
      description: 'Sınıf ve bağlı verileri salt okunur olarak geçmişe taşınacak.',
      action: {
        label: 'Arşivle',
        onClick: async () => {
          await supabase.from('siniflar').update({ arsivlendi: true }).eq('id', id)
          toast.success('Sınıf başarıyla arşivlendi!')
          yukle()
        },
      },
      cancel: { label: 'Vazgeç', onClick: () => {} },
    })
  }

  function sinifArsivdenCikar(id: string) {
    toast('Bu sınıf arşivden çıkarılacak', {
      description: 'Sınıf tekrar aktif hale gelecek.',
      action: {
        label: 'Aktif Et',
        onClick: async () => {
          await supabase.from('siniflar').update({ arsivlendi: false }).eq('id', id)
          toast.success('Sınıf başarıyla aktif edildi!')
          yukle()
        },
      },
      cancel: { label: 'Vazgeç', onClick: () => {} },
    })
  }

  function sonrakiDonemBilgisi(s: any): { yeniDonem: string, yeniYariyil: string } {
    const yariyil = s.yariyil === 'bahar' ? 'bahar' : 'guz'
    if (yariyil === 'guz') {
      return { yeniDonem: s.donem, yeniYariyil: 'bahar' }
    }
    const eslesme = s.donem?.match(/(\d{4})/)
    const baslangicYili = eslesme ? parseInt(eslesme[1], 10) : new Date().getFullYear()
    return { yeniDonem: `${baslangicYili + 1}-${baslangicYili + 2}`, yeniYariyil: 'guz' }
  }

  async function sinifiYeniDonemeGecir(s: any) {
    const { yeniDonem, yeniYariyil } = sonrakiDonemBilgisi(s)
    const { data: yeniSinif, error: olusturmaHata } = await supabase
      .from('siniflar')
      .insert({ program_id: programId, ad: s.ad, donem: yeniDonem, yariyil: yeniYariyil, arsivlendi: false })
      .select()
      .single()

    if (olusturmaHata || !yeniSinif) {
      toast.error('Yeni sınıf oluşturulamadı: ' + (olusturmaHata?.message || 'bilinmeyen hata'))
      return false
    }

    const { error: tasimaHata } = await supabase
      .from('ogrenciler')
      .update({ sinif_id: yeniSinif.id })
      .eq('sinif_id', s.id)
      .eq('aktif', true)

    if (tasimaHata) {
      toast.error('Öğrenciler taşınamadı: ' + tasimaHata.message)
      return false
    }

    const { error: arsivHata } = await supabase
      .from('siniflar')
      .update({ arsivlendi: true })
      .eq('id', s.id)

    if (arsivHata) {
      toast.error('Eski sınıf arşivlenemedi: ' + arsivHata.message)
      return false
    }

    return true
  }

  function yeniDonemeGecisBaslat(s: any) {
    toast(`"${s.ad}" yeni döneme geçirilecek`, {
      description: 'Eski sınıf tüm ders/yoklama/not/ödev kayıtlarıyla arşive kaldırılacak. Aynı isimle boş bir yeni sınıf açılacak, aktif öğrenciler oraya taşınacak. Bu işlem geri alınamaz.',
      action: {
        label: 'Yeni Döneme Geçir',
        onClick: async () => {
          const basarili = await sinifiYeniDonemeGecir(s)
          if (basarili) {
            toast.success(`"${s.ad}" yeni döneme geçirildi!`)
            yukle()
          }
        },
      },
      cancel: { label: 'Vazgeç', onClick: () => {} },
    })
  }

  async function tumSiniflariYeniDonemeGecir() {
    setYukleniyor(true)
    let basariliSayisi = 0
    for (const s of siniflar) {
      const basarili = await sinifiYeniDonemeGecir(s)
      if (basarili) basariliSayisi++
    }
    toast.success(`${basariliSayisi} / ${siniflar.length} sınıf yeni döneme geçirildi`)
    yukle()
  }

  function tumSiniflariYeniDonemeGecisBaslat() {
    toast(`Bu programdaki TÜM sınıflar (${siniflar.length}) yeni döneme geçirilecek`, {
      description: 'Her sınıf ayrı ayrı arşivlenecek, aynı isimlerle boş yeni sınıflar açılacak, aktif öğrenciler taşınacak.',
      action: {
        label: 'Hepsini Geçir',
        onClick: tumSiniflariYeniDonemeGecir,
      },
      cancel: { label: 'Vazgeç', onClick: () => {} },
    })
  }

  async function gecmisiIncele(s: any) {
    setSecilenArsivSinif(s)
    setGecmisModalAcik(true)
    setGecmisYukleniyor(true)
    setGecmisSekme('genelbakis')

    const { data: dersData } = await supabase.from('dersler').select('id, ad').eq('sinif_id', s.id)
    const dersIdleri = dersData?.map((d: any) => d.id) || []

    if (dersIdleri.length === 0) {
      setGecmisNotlar([])
      setGecmisYoklamalar([])
      setGecmisYukleniyor(false)
      return
    }

    const { data: nData } = await supabase.from('notlar').select('*').in('ders_id', dersIdleri).order('tarih', { ascending: false })
    const { data: yData } = await supabase.from('yoklamalar').select('*').in('ders_id', dersIdleri).order('tarih', { ascending: false })

    const ogrIdleri = new Set<string>()
    nData?.forEach((n: any) => ogrIdleri.add(n.ogrenci_id))
    yData?.forEach((y: any) => ogrIdleri.add(y.ogrenci_id))
    
    if (ogrIdleri.size > 0) {
      const { data: ogrData } = await supabase.from('ogrenciler').select('id, numara, kullanici_id').in('id', Array.from(ogrIdleri))
      const kullIdleri = ogrData?.map((o: any) => o.kullanici_id).filter(Boolean) || []
      const { data: kullData } = await supabase.from('kullanicilar').select('id, ad, soyad').in('id', kullIdleri)

      const zenginNotlar = (nData || []).map((n: any) => {
        const ders = dersData?.find((d: any) => d.id === n.ders_id)
        const ogrenci = ogrData?.find((o: any) => o.id === n.ogrenci_id)
        const kullanici = kullData?.find((k: any) => k.id === ogrenci?.kullanici_id)
        return {
          ...n,
          dersAd: ders?.ad || '-',
          ogrenciNo: ogrenci?.numara || '-',
          ogrenciAdSoyad: kullanici ? `${kullanici.ad} ${kullanici.soyad}` : 'Silinmiş Öğrenci'
        }
      })

      const zenginYoklamalar = (yData || []).map((y: any) => {
        const ders = dersData?.find((d: any) => d.id === y.ders_id)
        const ogrenci = ogrData?.find((o: any) => o.id === y.ogrenci_id)
        const kullanici = kullData?.find((k: any) => k.id === ogrenci?.kullanici_id)
        return {
          ...y,
          dersAd: ders?.ad || '-',
          ogrenciNo: ogrenci?.numara || '-',
          ogrenciAdSoyad: kullanici ? `${kullanici.ad} ${kullanici.soyad}` : 'Silinmiş Öğrenci'
        }
      })

      setGecmisNotlar(zenginNotlar)
      setGecmisYoklamalar(zenginYoklamalar)
    } else {
      setGecmisNotlar([])
      setGecmisYoklamalar([])
    }
    setGecmisYukleniyor(false)
  }

  const durumRozet = (durum: string) => {
    switch(durum) {
      case 'katildi': return 'bg-green-100 text-green-700'
      case 'katilmadi': return 'bg-red-100 text-red-700'
      case 'gec': return 'bg-yellow-100 text-yellow-700'
      case 'izinli': return 'bg-blue-100 text-blue-700'
      default: return 'bg-muted text-foreground'
    }
  }

  const durumEtiket = (durum: string) => {
    switch(durum) {
      case 'katildi': return 'Katıldı'
      case 'katilmadi': return 'Katılmadı'
      case 'gec': return 'Geç'
      case 'izinli': return 'İzinli'
      default: return durum
    }
  }

  const gecmisOgrenciOzetleri = Array.from(new Set([
    ...gecmisNotlar.map((kayit) => kayit.ogrenci_id),
    ...gecmisYoklamalar.map((kayit) => kayit.ogrenci_id),
  ])).map((ogrenciId) => {
    const notlar = gecmisNotlar.filter((kayit) => kayit.ogrenci_id === ogrenciId)
    const yoklamalar = gecmisYoklamalar.filter((kayit) => kayit.ogrenci_id === ogrenciId)
    const ad = notlar[0]?.ogrenciAdSoyad || yoklamalar[0]?.ogrenciAdSoyad || 'Silinmiş Öğrenci'
    const notOrtalamasi = notlar.length ? notlar.reduce((toplam, kayit) => toplam + Number(kayit.puan || 0), 0) / notlar.length : null
    const katilan = yoklamalar.filter((kayit) => kayit.durum === 'katildi' || kayit.durum === 'gec').length
    const katilim = yoklamalar.length ? (katilan / yoklamalar.length) * 100 : null
    const genel = notOrtalamasi !== null && katilim !== null ? (notOrtalamasi + katilim) / 2 : (notOrtalamasi ?? katilim)
    return { ogrenciId, ad, notOrtalamasi, katilim, genel, toplamYoklama: yoklamalar.length }
  }).sort((a, b) => (b.genel ?? -1) - (a.genel ?? -1))

  const gecmisNotOrtalamasi = gecmisNotlar.length
    ? gecmisNotlar.reduce((toplam, kayit) => toplam + Number(kayit.puan || 0), 0) / gecmisNotlar.length
    : null
  const gecmisKatilimOrani = gecmisYoklamalar.length
    ? (gecmisYoklamalar.filter((kayit) => kayit.durum === 'katildi' || kayit.durum === 'gec').length / gecmisYoklamalar.length) * 100
    : null

  if (yukleniyor) return <p className="text-muted-foreground">Yükleniyor...</p>

  return (
    <div>
      <div className={ui.card}>
        <div className={ui.cardHeader}>
          <p className={ui.cardTitle}>
            {arsivGoster ? 'Arşivlenen Sınıflar' : 'Sınıflar'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setArsivGoster(!arsivGoster)}
              className="glass-btn-secondary"
            >
              {arsivGoster ? 'Aktif Sınıflar' : 'Arşivlenenleri Gör'}
            </button>
            

            {!arsivGoster && (
              <button
                onClick={() => setModalAcik(true)}
                className="glass-btn-primary"
              >
                + Sınıf Ekle
              </button>
            )}
            {!arsivGoster && siniflar.length > 0 && (
              <button
                onClick={tumSiniflariYeniDonemeGecisBaslat}
                className="glass-btn-secondary"
              >
                Tüm Sınıfları Yeni Döneme Geçir
              </button>
            )}
          </div>
        </div>

        {siniflar.length === 0 ? (
          <div className={ui.cardEmpty}>
            {arsivGoster ? 'Arşivlenmiş sınıf bulunmuyor.' : 'Henüz sınıf eklenmemiş veya tümü arşivlenmiş.'}
          </div>
          ) : (
          <div className="overflow-x-auto">
          <table className="w-full">
            <thead className={ui.tableHead}>
              <tr>
                <th className={`${ui.tableHeadCell} px-4 py-3`}>Sınıf Adı</th>
                <th className={`${ui.tableHeadCell} px-4 py-3`}>Dönem</th>
                <th className={`${ui.tableHeadCell} px-4 py-3`}>İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {siniflar.map((s) => (
                <tr key={s.id} className="hover:bg-muted">
                  <td className="px-4 py-3 text-sm font-medium text-foreground">{s.ad}</td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">
                    {s.donem} {s.yariyil === 'bahar' ? 'Bahar' : 'Güz'}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-3 flex-wrap">
                      {!arsivGoster ? (
                        <>
                          <button
                            onClick={() => yeniDonemeGecisBaslat(s)}
                            className={tema === 'esma' ? "text-primary text-xs font-medium hover:text-primary/80" : "text-green-600 text-xs font-medium hover:text-green-800"}
                          >
                            Yeni Döneme Geçir
                          </button>
                          <button
                            onClick={() => sinifArsivle(s.id)}
                            className="text-blue-600 text-xs font-medium hover:text-blue-800"
                          >
                            Arşivle
                          </button>
                          <button
                            onClick={() => sinifSil(s.id)}
                            className={ui.btnDanger}
                          >
                            Sil
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => gecmisiIncele(s)}
                            className="text-primary text-xs font-medium hover:underline"
                          >
                            Geçmişi İncele
                          </button>
                          <button
                            onClick={() => sinifArsivdenCikar(s.id)}
                            className={tema === 'esma' ? "text-primary text-xs font-medium hover:text-primary/80" : "text-green-600 text-xs font-medium hover:text-green-800"}
                          >
                            Çıkar
                          </button>
                          <button
                            onClick={() => sinifSil(s.id)}
                            className={ui.btnDanger}
                          >
                            Sil
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>

      {/* GEÇMİŞİ İNCELE MODAL'I */}
      <AnimatePresence>
        {gecmisModalAcik && (
          <motion.div key="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className={`${ui.modalOverlay} p-4`}>
            <motion.div
              key="card"
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
              className={`${ui.modalCard} !max-w-6xl h-[90vh] flex flex-col`}
            >
              <div className={`${ui.modalHeader} shrink-0 flex items-center justify-between gap-3`}>
                <div className="min-w-0">
                  <p className={ui.modalTitle}>{secilenArsivSinif?.ad}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{secilenArsivSinif?.donem} {secilenArsivSinif?.yariyil === 'bahar' ? 'Bahar' : 'Güz'} arşiv raporu</p>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => setArsivDisaAktarAcik(true)} className="glass-btn-primary">Dışa Aktar</button>
                  <button onClick={() => setGecmisModalAcik(false)} aria-label="Arşiv raporunu kapat" className="flex size-10 items-center justify-center rounded-xl text-xl text-muted-foreground hover:bg-muted hover:text-foreground">✕</button>
                </div>
              </div>

              <div className="flex-1 overflow-hidden flex flex-col">
                {gecmisYukleniyor ? (
                  <div className="flex items-center justify-center h-full">
                    <p className="text-muted-foreground">Kayıtlar toplanıyor...</p>
                  </div>
                ) : (
                  <>
                    <div className="px-6 flex gap-1 border-b shrink-0 bg-muted pt-2 overflow-x-auto">
                      <button
                        onClick={() => setGecmisSekme('genelbakis')}
                        className={`px-4 py-2 text-sm font-medium border-b-2 transition whitespace-nowrap ${
                          gecmisSekme === 'genelbakis' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        Genel Bakış
                      </button>
                      <button
                        onClick={() => setGecmisSekme('notlar')}
                        className={`px-4 py-2 text-sm font-medium border-b-2 transition whitespace-nowrap ${
                          gecmisSekme === 'notlar' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        Geçmiş Notlar ({gecmisNotlar.length})
                      </button>
                      <button
                        onClick={() => setGecmisSekme('yoklamalar')}
                        className={`px-4 py-2 text-sm font-medium border-b-2 transition whitespace-nowrap ${
                          gecmisSekme === 'yoklamalar' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        Geçmiş Yoklamalar ({gecmisYoklamalar.length})
                      </button>
                    </div>

                    <div className="flex-1 overflow-auto p-6 bg-card">
                      {gecmisSekme === 'genelbakis' && (
                        <div className="space-y-5">
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            {[
                              { etiket: 'Öğrenci', deger: gecmisOgrenciOzetleri.length },
                              { etiket: 'Not Kaydı', deger: gecmisNotlar.length },
                              { etiket: 'Not Ortalaması', deger: gecmisNotOrtalamasi === null ? '—' : gecmisNotOrtalamasi.toFixed(1) },
                              { etiket: 'Katılım Oranı', deger: gecmisKatilimOrani === null ? '—' : `%${gecmisKatilimOrani.toFixed(1)}` },
                            ].map((kart) => (
                              <div key={kart.etiket} className="rounded-2xl border border-border bg-muted p-4">
                                <p className="text-xs font-medium text-muted-foreground">{kart.etiket}</p>
                                <p className="mt-2 text-2xl font-semibold text-foreground">{kart.deger}</p>
                              </div>
                            ))}
                          </div>
                          <div className="overflow-x-auto rounded-2xl border border-border">
                            <table className="w-full min-w-[640px] text-left text-sm">
                              <thead className="bg-muted text-muted-foreground">
                                <tr><th className="px-4 py-3">Sıra</th><th className="px-4 py-3">Öğrenci</th><th className="px-4 py-3 text-right">Not Ort.</th><th className="px-4 py-3 text-right">Katılım</th><th className="px-4 py-3 text-right">Genel</th></tr>
                              </thead>
                              <tbody className="divide-y divide-border">
                                {gecmisOgrenciOzetleri.map((ogrenci, index) => (
                                  <tr key={ogrenci.ogrenciId}>
                                    <td className="px-4 py-3 text-muted-foreground">{index + 1}</td>
                                    <td className="px-4 py-3 font-medium text-foreground">{ogrenci.ad}</td>
                                    <td className="px-4 py-3 text-right">{ogrenci.notOrtalamasi === null ? '—' : ogrenci.notOrtalamasi.toFixed(1)}</td>
                                    <td className="px-4 py-3 text-right">{ogrenci.katilim === null ? '—' : `%${ogrenci.katilim.toFixed(1)}`} <span className="text-xs text-muted-foreground">({ogrenci.toplamYoklama})</span></td>
                                    <td className="px-4 py-3 text-right font-semibold">{ogrenci.genel === null ? '—' : ogrenci.genel.toFixed(1)}</td>
                                  </tr>
                                ))}
                                {gecmisOgrenciOzetleri.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">Bu arşivde analiz edilecek kayıt bulunmuyor.</td></tr>}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}

                      {gecmisSekme === 'notlar' && (
                        gecmisNotlar.length === 0 ? <p className="text-center text-muted-foreground mt-10">Bu sınıfa ait girilmiş not bulunmuyor.</p> : (
                          <table className="w-full text-left text-sm">
                            <thead className="bg-muted text-muted-foreground sticky top-0">
                              <tr>
                                <th className="py-3 px-4 font-medium border-b">Tarih</th>
                                <th className="py-3 px-4 font-medium border-b">Ders</th>
                                <th className="py-3 px-4 font-medium border-b">Başlık</th>
                                <th className="py-3 px-4 font-medium border-b">Öğrenci</th>
                                <th className="py-3 px-4 font-medium border-b text-right">Puan</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                              {gecmisNotlar.map((n, idx) => (
                                <tr key={idx} className="hover:bg-muted">
                                  <td className="py-3 px-4 text-muted-foreground">{new Date(n.tarih).toLocaleDateString('tr-TR')}</td>
                                  <td className="py-3 px-4">{n.dersAd}</td>
                                  <td className="py-3 px-4">{n.baslik}</td>
                                  <td className="py-3 px-4">{n.ogrenciAdSoyad}</td>
                                  <td className="py-3 px-4 text-right font-medium">{n.puan}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )
                      )}

                      {gecmisSekme === 'yoklamalar' && (
                        gecmisYoklamalar.length === 0 ? <p className="text-center text-muted-foreground mt-10">Bu sınıfa ait yoklama kaydı bulunmuyor.</p> : (
                          <table className="w-full text-left text-sm">
                            <thead className="bg-muted text-muted-foreground sticky top-0">
                              <tr>
                                <th className="py-3 px-4 font-medium border-b">Tarih</th>
                                <th className="py-3 px-4 font-medium border-b">Ders</th>
                                <th className="py-3 px-4 font-medium border-b">Öğrenci</th>
                                <th className="py-3 px-4 font-medium border-b text-right">Durum</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                              {gecmisYoklamalar.map((y, idx) => (
                                <tr key={idx} className="hover:bg-muted">
                                  <td className="py-3 px-4 text-muted-foreground">{new Date(y.tarih).toLocaleDateString('tr-TR')}</td>
                                  <td className="py-3 px-4">{y.dersAd}</td>
                                  <td className="py-3 px-4">{y.ogrenciAdSoyad}</td>
                                  <td className="py-3 px-4 text-right">
                                    <span className={`px-2 py-1 rounded text-xs font-medium ${durumRozet(y.durum)}`}>
                                      {durumEtiket(y.durum)}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )
                      )}
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ExportButton
        izinliProgramIdler={[programId]}
        disaAktarAcik={arsivDisaAktarAcik}
        onKapat={() => setArsivDisaAktarAcik(false)}
        arsivSinif={secilenArsivSinif ? { id: secilenArsivSinif.id, ad: `${secilenArsivSinif.ad} (${secilenArsivSinif.donem})` } : null}
      />

      {/* YENİ SINIF EKLE MODAL'I */}
      <AnimatePresence>
        {modalAcik && (
          <motion.div key="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className={`${ui.modalOverlay} p-4`}>
            <motion.div
              key="card"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
              className={ui.modalCard}
            >
              <div className={ui.modalHeader}>
                <p className={ui.modalTitle}>Yeni Sınıf Ekle</p>
              </div>
              <div className={`${ui.modalBody} space-y-3`}>
                <div>
                  <label className={ui.label}>Sınıf Adı</label>
                  <input
                    value={yeniAd}
                    onChange={(e) => setYeniAd(e.target.value)}
                    className={`${ui.select} w-full`}
                    placeholder="örn: Grup A, İleri Seviye..."
                  />
                </div>
                <div>
                  <label className={ui.label}>Dönem</label>
                  <input
                    value={yeniDonem}
                    onChange={(e) => setYeniDonem(e.target.value)}
                    className={`${ui.select} w-full`}
                    placeholder="örn: 2024-2025"
                  />
                </div>
              </div>
              <div className={ui.modalFooter}>
                <button
                  onClick={() => setModalAcik(false)}
                  className={`${ui.btnSecondary} flex-1`}
                >
                  İptal
                </button>
                <button
                  onClick={sinifEkle}
                  disabled={kaydediyor}
                  className="glass-btn-primary flex-1"
                >
                  {kaydediyor ? 'Kaydediliyor...' : 'Kaydet'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}



// ===== ÖĞRENCİLER =====
function OgrencilerSekme({ programId, supabase, tema }: { programId: string, supabase: any, tema: string }) {
  const [arama, setArama] = useState('')
  const [ogrenciler, setOgrenciler] = useState<any[]>([])
  const [siniflar, setSiniflar] = useState<any[]>([])
  const [ortalamalar, setOrtalamalar] = useState<Record<string, number | null>>({})
  const [yukleniyor, setYukleniyor] = useState(true)
  const [modalAcik, setModalAcik] = useState(false)
  const [kaydediyor, setKaydediyor] = useState(false)
  const [sorumlulukModalAcik, setSorumlulukModalAcik] = useState(false)
  const [sifreModalAcik, setSifreModalAcik] = useState(false)
  const [sifreHedefOgrenci, setSifreHedefOgrenci] = useState<any>(null)
  const [yeniSifreDegeri, setYeniSifreDegeri] = useState('')
  const [pasifGoster, setPasifGoster] = useState(false)
  const [secilenOgrenci, setSecilenOgrenci] = useState<any>(null)
  const [tumDersler, setTumDersler] = useState<any[]>([])
  const [secilenSorumlulukDers, setSecilenSorumlulukDers] = useState('')
  const [form, setForm] = useState({
    ad: '', soyad: '', email: '', telefon: '', sinif_id: '', sifre: ''
  })

  async function yukle() {
    if (!programId) return
    const { data: s } = await supabase.from('siniflar').select('*').eq('program_id', programId).order('ad')
    setSiniflar((s || []).filter((sinif: { arsivlendi: boolean | null }) => !sinif.arsivlendi))
    const sinifIdleri = (s || []).map((sinif: any) => sinif.id)
    const aktifSinifIdleri = (s || []).filter((sinif: any) => !sinif.arsivlendi).map((sinif: any) => sinif.id)

    const { data: o } = sinifIdleri.length > 0
      ? await supabase.from('ogrenciler').select(`
          id, numara, aktif, kullanici_id,
          kullanicilar (ad, soyad, email, telefon, avatar_url),
          siniflar (ad),
          ders_sorumlulari (ders_id, dersler (ad))
        `).in('sinif_id', sinifIdleri).order('numara')
      : { data: [] }

    setOgrenciler(o || [])

    if (o && o.length > 0) {
      const ogrenciIdleri = o.map((og: any) => og.id)

      const { data: aktifDersler } = aktifSinifIdleri.length > 0
        ? await supabase.from('dersler').select('id').in('sinif_id', aktifSinifIdleri)
        : { data: [] }
      const aktifDersIdleri = (aktifDersler || []).map((d: any) => d.id)

      const [notSonuc, yoklamaSonuc] = aktifDersIdleri.length ? await Promise.all([
        supabase.from('notlar').select('ogrenci_id, puan').in('ogrenci_id', ogrenciIdleri).in('ders_id', aktifDersIdleri),
        supabase.from('yoklamalar').select('ogrenci_id, durum').in('ogrenci_id', ogrenciIdleri).in('ders_id', aktifDersIdleri),
      ]) : [{ data: [] }, { data: [] }]
      setOrtalamalar(studentAverages(ogrenciIdleri, notSonuc.data || [], yoklamaSonuc.data || []))
    } else {
      setOrtalamalar({})
    }

    const { data: td } = aktifSinifIdleri.length > 0
      ? await supabase.from('dersler').select('id, ad, siniflar (ad)').in('sinif_id', aktifSinifIdleri)
      : { data: [] }
    setTumDersler(td || [])
    setYukleniyor(false)
  }

  useEffect(() => { yukle() }, [programId])

  async function ogrenciEkle() {
    if (!form.ad || !form.email || !form.sinif_id || !form.sifre) { toast('Ad, email, sınıf ve şifre zorunlu!'); return }
    setKaydediyor(true)
    try {
      const res = await fetch('/api/admin/kullanici-olustur', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.email, password: form.sifre, ad: form.ad, soyad: form.soyad, telefon: form.telefon, sinif_id: form.sinif_id })
      })

      let json: any = null
      try { json = await res.json() } catch { json = null }

      if (!res.ok || !json?.user) {
        toast.error('Kullanıcı oluşturulamadı: ' + (json?.error || `HTTP ${res.status}`))
        return
      }

      toast.success('Öğrenci başarıyla eklendi')
      setForm({ ad: '', soyad: '', email: '', telefon: '', sinif_id: '', sifre: '' })
      setModalAcik(false)
      yukle()
    } catch (err: any) {
      alert('Beklenmeyen hata: ' + JSON.stringify(err?.message || err))
    } finally {
      setKaydediyor(false)
    }
  }

  function ogrenciSil(ogrenci: any) {
    toast(`${ogrenci.kullanicilar?.ad} ${ogrenci.kullanicilar?.soyad} pasife alınacak`, {
      description: 'Veri silinmez, istenirse geri aktif edilebilir.',
      action: {
        label: 'Pasife Al',
        onClick: async () => {
          await supabase.from('ogrenciler').update({ aktif: false }).eq('id', ogrenci.id)
          toast.success(`${ogrenci.kullanicilar?.ad} pasife alındı`)
          yukle()
        },
      },
      cancel: {
        label: 'Vazgeç',
        onClick: () => {},
      },
    })
  }

  async function ogrenciAktifEt(ogrenci: any) {
    await supabase.from('ogrenciler').update({ aktif: true }).eq('id', ogrenci.id)
    yukle()
  }

  function ogrenciKaliciSil(ogrenci: any) {
    toast(`${ogrenci.kullanicilar?.ad} ${ogrenci.kullanicilar?.soyad} KALICI olarak silinecek`, {
      description: 'Bu işlem geri alınamaz! Tüm yoklama, not ve giriş bilgileri tamamen silinir.',
      action: {
        label: 'Kalıcı Sil',
        onClick: async () => {
          try {
            const res = await fetch('/api/admin/ogrenci-sil', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ogrenciId: ogrenci.id, kullaniciId: ogrenci.kullanici_id })
            })
            const json = await res.json()
            if (!res.ok) {
              toast.error('Silinemedi: ' + (json?.error || `HTTP ${res.status}`))
              return
            }
            toast.success('Öğrenci kalıcı olarak silindi')
            yukle()
          } catch (err: any) {
            toast.error('Beklenmeyen hata: ' + (err?.message || err))
          }
        },
      },
      cancel: { label: 'Vazgeç', onClick: () => {} },
    })
  }

  function sifreSifirlaAc(kullaniciId: string, ad: string) {
    setSifreHedefOgrenci({ kullaniciId, ad })
    setYeniSifreDegeri('')
    setSifreModalAcik(true)
  }

  async function sifreSifirlaKaydet() {
    if (!yeniSifreDegeri || yeniSifreDegeri.length < 6) {
      toast.error('Şifre en az 6 karakter olmalı!')
      return
    }
    const res = await fetch('/api/admin/sifre-sifirla', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: sifreHedefOgrenci.kullaniciId, password: yeniSifreDegeri }) })
    if (res.ok) {
      toast.success('Şifre değiştirildi!')
      setSifreModalAcik(false)
    } else {
      toast.error('Şifre değiştirilemedi')
    }
  }

  async function sorumlulukAta() {
    if (!secilenOgrenci || !tumDersler.some(ders => ders.id === secilenSorumlulukDers)) return
    const { error } = await supabase.from('ders_sorumlulari').upsert({ ogrenci_id: secilenOgrenci.id, ders_id: secilenSorumlulukDers })
    if (error) { toast.error('Sorumluluk atanamadı: ' + error.message); return }
    toast.success('Ders sorumluluğu atandı')
    setSorumlulukModalAcik(false); setSecilenSorumlulukDers(''); yukle()
  }

  async function sorumlulukGeriAl(dersId: string) {
    if (!secilenOgrenci) return
    const { error } = await supabase.from('ders_sorumlulari').delete().eq('ogrenci_id', secilenOgrenci.id).eq('ders_id', dersId)
    if (error) { toast.error('Sorumluluk geri alınamadı: ' + error.message); return }
    setSecilenOgrenci((onceki: any) => ({ ...onceki, ders_sorumlulari: (onceki?.ders_sorumlulari || []).filter((ds: any) => ds.ders_id !== dersId) }))
    toast.success('Ders sorumluluğu geri alındı')
    await yukle()
  }

  const ortalamaRenk = (ort: number | null) => {
    if (ort === null) return ui.badgeGray
    if (ort >= 85) return ui.badgeGreen
    if (ort >= 70) return ui.badgeBlue
    if (ort >= 50) return ui.badgeYellow
    return ui.badgeRed
  }

  const gorunenOgrenciler = ogrenciler.filter((o) => (pasifGoster ? !o.aktif : o.aktif) && `${o.kullanicilar?.ad || ''} ${o.kullanicilar?.soyad || ''} ${o.siniflar?.ad || ''}`.toLocaleLowerCase('tr-TR').includes(arama.trim().toLocaleLowerCase('tr-TR')))

  if (yukleniyor) return (
    <div className="flex items-center justify-center py-20">
      <div className={`w-6 h-6 border-2 border-t-transparent rounded-full animate-spin ${tema === 'esma' ? 'border-[#a53860]' : 'border-emerald-600'}`} />
    </div>
  )

  return (
    <div className="space-y-4">
      <div className={ui.card}>
        <div className={ui.cardHeader}>
          <div>
            <p className={ui.cardTitle}>Öğrenciler</p>
            <p className="text-xs text-muted-foreground mt-0.5">{ogrenciler.filter(o => o.aktif).length} kayıtlı öğrenci</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setPasifGoster(!pasifGoster)}
              className="glass-btn-secondary"
            >
              {pasifGoster ? 'Aktif Öğrenciler' : `Pasif Öğrenciler (${ogrenciler.filter(o => !o.aktif).length})`}
            </button>
            <button onClick={() => setModalAcik(true)} className="glass-btn-primary">
              + Öğrenci Ekle
            </button>
          </div>
        </div>

        <div className="border-b border-border/60 px-4 py-3 sm:px-6">
          <label htmlFor="student-search" className="sr-only">Öğrenci ara</label>
          <input id="student-search" type="search" value={arama} onChange={event => setArama(event.target.value)} placeholder="Ad veya sınıf ile öğrenci ara…" className={ui.input} />
        </div>
        {ogrenciler.length === 0 ? (
          <div className={ui.cardEmpty}>Henüz öğrenci eklenmemiş</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="student-roster w-full">
              <thead>
                <tr className={ui.tableHead}>
                  <th className={`${ui.tableHeadCell} px-6 py-3`}>Ad Soyad</th>
                  <th className={`${ui.tableHeadCell} px-6 py-3 hidden md:table-cell`}>Email</th>
                  <th className={`${ui.tableHeadCell} px-6 py-3 hidden md:table-cell`}>Sınıf</th>
                  <th className={`${ui.tableHeadCell} px-6 py-3`}>Ort.</th>
                  <th className={`${ui.tableHeadCell} px-6 py-3`}></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {gorunenOgrenciler.length === 0 && <tr><td colSpan={5} className="px-6 py-12 text-center text-sm text-muted-foreground">Aramana uygun öğrenci bulunamadı.</td></tr>}
                {gorunenOgrenciler.map((o) => (
                  <tr key={o.id} className={`hover:bg-muted/50 transition-colors ${!o.aktif ? 'opacity-50' : ''}`}>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2.5">
                        {o.kullanicilar?.avatar_url ? (
                          <img src={o.kullanicilar.avatar_url} alt="" className="w-7 h-7 rounded-full object-cover shrink-0" />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-muted text-muted-foreground flex items-center justify-center text-[10px] font-semibold shrink-0">
                            {(o.kullanicilar?.ad?.[0] || '') + (o.kullanicilar?.soyad?.[0] || '')}
                          </div>
                        )}
                        <div>
                      <p className="text-sm font-medium text-foreground">{o.kullanicilar?.ad} {o.kullanicilar?.soyad}</p>
                      <p className="mt-1 text-xs text-muted-foreground sm:hidden">{o.siniflar?.ad || 'Sınıf atanmamış'}</p>
                      {o.ders_sorumlulari?.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {o.ders_sorumlulari.map((ds: any) => (
                            <span key={ds.ders_id} className={ui.badgePurple}>{ds.dersler?.ad}</span>
                          ))}
                        </div>
                      )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 hidden md:table-cell">
                      <p className="text-sm text-muted-foreground">{o.kullanicilar?.email}</p>
                    </td>
                    <td className="px-6 py-4 hidden md:table-cell">
                      <span className={ui.badgeGray}>{o.siniflar?.ad || '-'}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={ortalamaRenk(ortalamalar[o.id])}>
                        {ortalamalar[o.id] !== null && ortalamalar[o.id] !== undefined
                          ? ortalamalar[o.id]!.toFixed(1) : '—'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3 justify-end flex-wrap">
                        {o.aktif ? (
                          <>
                            <button onClick={() => { setSecilenOgrenci(o); setSecilenSorumlulukDers(''); setSorumlulukModalAcik(true) }} className={ui.btnGhost}>Sorumluluk</button>
                            <button onClick={() => sifreSifirlaAc(o.kullanici_id, `${o.kullanicilar?.ad}`)} className={ui.btnGhost}>Şifre</button>
                            <button onClick={() => ogrenciSil(o)} className={ui.btnDanger}>Pasife Al</button>
                          </>
                        ) : (
                          <>
                            <button onClick={() => ogrenciAktifEt(o)} className={tema === 'esma' ? "text-primary text-xs font-medium hover:text-primary/80" : "text-green-600 text-xs font-medium hover:text-green-800"}>Aktif Et</button>
                            <button onClick={() => ogrenciKaliciSil(o)} className={ui.btnDanger}>Kalıcı Sil</button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Öğrenci Ekle Modal */}
      <AnimatePresence>
        {modalAcik && (
          <motion.div key="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className={`${ui.modalOverlay} p-4`}>
            <motion.div
              key="card"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
              className={ui.modalCard}
            >
              <div className={ui.modalHeader}>
                <p className={ui.modalTitle}>Yeni Öğrenci</p>
              </div>
              {siniflar.length === 0 ? (
                <div className={ui.modalBody}>
                  <p className="text-sm text-amber-600">Önce bir sınıf oluşturman lazım!</p>
                </div>
              ) : (
                <div className={`${ui.modalBody} space-y-3`}>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={ui.label}>Ad</label>
                      <input value={form.ad} onChange={(e) => setForm({...form, ad: e.target.value})} className={`${ui.select} w-full`} placeholder="Ad" />
                    </div>
                    <div>
                      <label className={ui.label}>Soyad</label>
                      <input value={form.soyad} onChange={(e) => setForm({...form, soyad: e.target.value})} className={`${ui.select} w-full`} placeholder="Soyad" />
                    </div>
                  </div>
                  <div>
                    <label className={ui.label}>Email</label>
                    <input type="email" value={form.email} onChange={(e) => setForm({...form, email: e.target.value})} className={`${ui.select} w-full`} placeholder="ornek@mail.com" />
                  </div>
                  <div>
                    <label className={ui.label}>Telefon</label>
                    <input value={form.telefon} onChange={(e) => setForm({...form, telefon: e.target.value})} className={`${ui.select} w-full`} placeholder="05xx xxx xx xx" />
                  </div>
                  <div>
                    <label className={ui.label}>Sınıf</label>
                    <select value={form.sinif_id} onChange={(e) => setForm({...form, sinif_id: e.target.value})} className={`${ui.select} w-full`}>
                      <option value="">Sınıf seç...</option>
                      {siniflar.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className={ui.label}>Geçici Şifre</label>
                    <input type="password" value={form.sifre} onChange={(e) => setForm({...form, sifre: e.target.value})} className={`${ui.select} w-full`} placeholder="En az 8 karakter" />
                  </div>
                </div>
              )}
              <div className={ui.modalFooter}>
                <button onClick={() => setModalAcik(false)} className={`${ui.btnSecondary} flex-1`}>İptal</button>
                {siniflar.length > 0 && (
                  <button onClick={ogrenciEkle} disabled={kaydediyor} className="glass-btn-primary flex-1">
                    {kaydediyor ? 'Kaydediliyor...' : 'Kaydet'}
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sorumluluk Modal */}
      <AnimatePresence>
        {sorumlulukModalAcik && (
          <motion.div key="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className={`${ui.modalOverlay} p-4`}>
            <motion.div
              key="card"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
              className={ui.modalCard}
            >
              <div className={ui.modalHeader}>
                <p className={ui.modalTitle}>Sorumluluk Ata</p>
                <p className="text-xs text-muted-foreground mt-0.5">{secilenOgrenci?.kullanicilar?.ad} {secilenOgrenci?.kullanicilar?.soyad}</p>
              </div>
              <div className={`${ui.modalBody} space-y-4`}>
                <div>
                  <p className={ui.label}>Mevcut Sorumluluklar</p>
                  {secilenOgrenci?.ders_sorumlulari?.length ? (
                    <div className="mt-2 space-y-2">
                      {secilenOgrenci.ders_sorumlulari.map((ds: any) => (
                        <div key={ds.ders_id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted px-3 py-2">
                          <span className="text-sm font-medium text-foreground">{ds.dersler?.ad}</span>
                          <button type="button" onClick={() => void sorumlulukGeriAl(ds.ders_id)} className={ui.btnDanger}>Geri Al</button>
                        </div>
                      ))}
                    </div>
                  ) : <p className="mt-2 text-sm text-muted-foreground">Atanmış ders sorumluluğu yok.</p>}
                </div>
                <div>
                  <label htmlFor="responsibility-course" className={ui.label}>Yeni Ders Sorumluluğu</label>
                  <select id="responsibility-course" value={secilenSorumlulukDers} onChange={(e) => setSecilenSorumlulukDers(e.target.value)} className={`${ui.select} w-full`}>
                    <option value="">Ders seç...</option>
                    {tumDersler.filter((d) => !secilenOgrenci?.ders_sorumlulari?.some((ds: any) => ds.ders_id === d.id)).map((d) => <option key={d.id} value={d.id}>{d.ad} — {d.siniflar?.ad}</option>)}
                  </select>
                  {tumDersler.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Aktif sınıflara ait ders bulunamadı.</p>}
                </div>
              </div>
              <div className={ui.modalFooter}>
                <button onClick={() => setSorumlulukModalAcik(false)} className={`${ui.btnSecondary} flex-1`}>İptal</button>
                <button onClick={sorumlulukAta} disabled={!secilenSorumlulukDers} className="glass-btn-primary flex-1">Ata</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Şifre Değiştir Modal */}
      <AnimatePresence>
        {sifreModalAcik && (
          <motion.div key="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className={`${ui.modalOverlay} p-4`}>
            <motion.div
              key="card"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
              className={ui.modalCard}
            >
              <div className={ui.modalHeader}>
                <p className={ui.modalTitle}>Şifre Değiştir</p>
                <p className="text-xs text-muted-foreground mt-0.5">{sifreHedefOgrenci?.ad}</p>
              </div>
              <div className={ui.modalBody}>
                <div>
                  <label className={ui.label}>Yeni Şifre</label>
                  <input
                    type="password"
                    value={yeniSifreDegeri}
                    onChange={(e) => setYeniSifreDegeri(e.target.value)}
                    className={`${ui.select} w-full`}
                    placeholder="En az 8 karakter"
                  />
                </div>
              </div>
              <div className={ui.modalFooter}>
                <button onClick={() => setSifreModalAcik(false)} className={`${ui.btnSecondary} flex-1`}>İptal</button>
                <button onClick={sifreSifirlaKaydet} className="glass-btn-primary flex-1">Kaydet</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ===== DERSLER =====
function DerslerSekme({ programId, supabase, kullanici }: { programId: string, supabase: any, kullanici: any }) {
  const [siniflar, setSiniflar] = useState<any[]>([])
  const [secilenSinif, setSecilenSinif] = useState<any>(null)
  const [dersler, setDersler] = useState<any[]>([])
  const [yukleniyor, setYukleniyor] = useState(true)
  const [modalAcik, setModalAcik] = useState(false)
  const [bitisModalAcik, setBitisModalAcik] = useState(false)
  const [bitisTarihleri, setBitisTarihleri] = useState<Record<string, string>>({})
  const [kaydediyor, setKaydediyor] = useState(false)
  const [form, setForm] = useState({
    ad: '', ogretmen_adi: '', aciklama: '', gun: '', saat: '', periyot: 'haftalik', baslangic_tarihi: ''
  })

  const [okumaDersi, setOkumaDersi] = useState<any>(null)
  const [ekGunler, setEkGunler] = useState<{ gun: string; saat: string }[]>([])
  const [iptalModalAcik, setIptalModalAcik] = useState(false)
  const [iptalDersi, setIptalDersi] = useState<any>(null)
  const [iptalGerekce, setIptalGerekce] = useState('')
  const [iptalTarih, setIptalTarih] = useState(new Date().toISOString().split('T')[0])

  const [telafiModalAcik, setTelafiModalAcik] = useState(false)
  const [telafiDersi, setTelafiDersi] = useState<any>(null)
  const [telafiTarih, setTelafiTarih] = useState(new Date().toISOString().split('T')[0])
  const [telafiSaat, setTelafiSaat] = useState('')

  async function siniflarıYukle() {
    if (!programId) return
    const { data } = await supabase
      .from('siniflar')
      .select('*')
      .eq('program_id', programId)
      .or('arsivlendi.eq.false,arsivlendi.is.null')
      .order('ad')
    setSiniflar(data || [])
    if (data && data.length > 0) setSecilenSinif(data[0])
    setYukleniyor(false)
  }

  async function dersleriYukle(sinifId: string) {
    const { data } = await supabase
      .from('dersler')
      .select('*')
      .eq('sinif_id', sinifId)
      .order('gun')
    setDersler(data || [])
  }

  function bugununTarihi() {
    const bugun = new Date()
    return `${bugun.getFullYear()}-${String(bugun.getMonth() + 1).padStart(2, '0')}-${String(bugun.getDate()).padStart(2, '0')}`
  }

  function dersBitirmeModaliniAc() {
    const bugun = bugununTarihi()
    setBitisTarihleri(Object.fromEntries(
      dersler.filter((ders) => ders.aktif !== false).map((ders) => [ders.id, ders.bitis_tarihi?.slice(0, 10) || bugun])
    ))
    setBitisModalAcik(true)
  }

  async function dersleriBitir() {
    const aktifDersler = dersler.filter((ders) => ders.aktif !== false)
    if (aktifDersler.some((ders) => !bitisTarihleri[ders.id])) {
      toast.error('Her ders için son ders tarihini seç.')
      return
    }

    const tarihGruplari = new Map<string, string[]>()
    for (const ders of aktifDersler) {
      const tarih = bitisTarihleri[ders.id]
      tarihGruplari.set(tarih, [...(tarihGruplari.get(tarih) || []), ders.id])
    }

    for (const [tarih, dersIdleri] of tarihGruplari) {
      const { error } = await supabase.from('dersler').update({ bitis_tarihi: tarih }).in('id', dersIdleri)
      if (error) {
        toast.error('Ders bitiş tarihleri kaydedilemedi: ' + error.message)
        await dersleriYukle(secilenSinif.id)
        return
      }
    }

    setBitisModalAcik(false)
    toast.success('Derslerin bitiş tarihleri kaydedildi. Seçilen tarihlerden sonraki tekrarlar takvimde görünmeyecek.')
    await dersleriYukle(secilenSinif.id)
  }

  useEffect(() => { siniflarıYukle() }, [programId])
  useEffect(() => { setOkumaDersi(null); if (secilenSinif) dersleriYukle(secilenSinif.id) }, [secilenSinif])

  async function dersEkle() {
    if (!form.ad || !form.ogretmen_adi.trim() || !form.gun || !form.saat) {
      toast('Ders adı, dersin hocası, gün ve saat zorunlu!')
      return
    }
    if (form.periyot !== 'haftalik' && !form.baslangic_tarihi) {
      toast('Haftalık olmayan dersler için başlangıç tarihi seçmen lazım!')
      return
    }
    if (ekGunler.some(slot => !slot.gun || !slot.saat) || new Set([form.gun, ...ekGunler.map(slot => slot.gun)]).size !== ekGunler.length + 1) {
      toast.error('Her gün için bir saat seç ve aynı günü tekrar ekleme.'); return
    }
    setKaydediyor(true)
    const { error } = await supabase.from('dersler').insert({
      sinif_id: secilenSinif.id,
      ad: form.ad,
      ogretmen_adi: form.ogretmen_adi.trim(),
      aciklama: form.aciklama,
      gun: form.gun,
      program: [{ gun: form.gun, saat: form.saat }, ...ekGunler],
      saat: form.saat,
      periyot: form.periyot,
      baslangic_tarihi: form.periyot !== 'haftalik' ? form.baslangic_tarihi : null,
      aktif: true
    })
    setKaydediyor(false)
    if (error) { toast.error('Ders kaydedilemedi.'); return }
    setEkGunler([])
    setForm({ ad: '', ogretmen_adi: '', aciklama: '', gun: '', saat: '', periyot: 'haftalik', baslangic_tarihi: '' })
    setModalAcik(false)
    dersleriYukle(secilenSinif.id)
  }

  function dersSil(id: string) {
    toast('Bu ders silinecek', {
      description: 'Bu işlem geri alınamaz.',
      action: {
        label: 'Sil',
        onClick: async () => {
          await supabase.from('dersler').delete().eq('id', id)
          toast.success('Ders silindi')
          dersleriYukle(secilenSinif.id)
        },
      },
      cancel: { label: 'Vazgeç', onClick: () => {} },
    })
  }

  async function iptalKaydet() {
    if (!iptalGerekce.trim()) { toast('Gerekçe yazman lazım!'); return }
    await supabase.from('ders_oturumlari').insert({
      ders_id: iptalDersi.id,
      tarih: iptalTarih,
      durum: 'iptal',
      iptal_gerekce: iptalGerekce.trim()
    })

    await supabase.from('duyurular').insert({
      program_id: programId,
      baslik: `Ders İptali: ${iptalDersi.ad}`,
      icerik: `${iptalDersi.ad} dersi ${new Date(iptalTarih).toLocaleDateString('tr-TR')} tarihinde iptal edilmiştir.\n\nGerekçe: ${iptalGerekce.trim()}`,
      yayinlayan_id: kullanici.id
    })

    setIptalGerekce('')
    setIptalModalAcik(false)
    toast('Ders iptali kaydedildi ve duyuru yapıldı!')
  }

  async function telafiKaydet() {
    if (!telafiSaat) { toast('Saat seçmen lazım!'); return }
    await supabase.from('ders_oturumlari').insert({
      ders_id: telafiDersi.id,
      tarih: telafiTarih,
      durum: 'ek_ders',
      gerceklesen_saat: telafiSaat
    })
    setTelafiSaat('')
    setTelafiModalAcik(false)
    toast('Telafi dersi eklendi!')
  }

  const gunler = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar']
  const periyotlar = [
    { value: 'haftalik', label: 'Her hafta' },
    { value: '2haftada1', label: '2 haftada bir' },
    { value: '3haftada1', label: '3 haftada bir' },
    { value: 'ayda1', label: 'Ayda bir' },
  ]

  if (yukleniyor) return <p className="text-muted-foreground">Yükleniyor...</p>

  return (
    <div>
      {siniflar.length === 0 ? (
        <div className="bg-card rounded-xl p-6 text-amber-600">
          Önce Sınıflar sekmesinden bir sınıf oluştur!
        </div>
      ) : (
        <>
          <div className="flex gap-2 mb-4 overflow-x-auto pb-1">
            {siniflar.map((s) => (
              <button
                key={s.id}
                onClick={() => setSecilenSinif(s)}
                className={secilenSinif?.id === s.id ? 'glass-btn-primary shrink-0' : 'glass-btn-secondary shrink-0'}
              >
                {s.ad}
              </button>
            ))}
          </div>

          <div className={ui.card}>
            <div className={ui.cardHeader}>
              <p className={ui.cardTitle}>
                {secilenSinif?.ad} — Dersler
              </p>
              <button
                onClick={() => setModalAcik(true)}
                className="glass-btn-primary"
              >
                + Ders Ekle
              </button>
              {dersler.some((ders) => ders.aktif !== false) && (
                <button onClick={dersBitirmeModaliniAc} className="glass-btn-secondary">
                  Dersleri Bitir
                </button>
              )}
            </div>

            {dersler.length === 0 ? (
              <div className={ui.cardEmpty}>
                Bu sınıfa henüz ders eklenmemiş
              </div>
            ) : (
              <div className="overflow-x-auto">
              <table className="w-full">
                <thead className={ui.tableHead}>
                  <tr>
                    <th className={`${ui.tableHeadCell} px-4 py-3`}>Ders Adı</th>
                    <th className={`${ui.tableHeadCell} px-4 py-3`}>Gün</th>
                    <th className={`${ui.tableHeadCell} px-4 py-3`}>Saat</th>
                    <th className={`${ui.tableHeadCell} px-4 py-3`}>Periyot</th>
                    <th className={`${ui.tableHeadCell} px-4 py-3`}>Hoca</th>
                    <th className={`${ui.tableHeadCell} px-4 py-3`}>İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {dersler.map((d) => (
                    <tr key={d.id} className="hover:bg-muted">
                      <td className="px-4 py-3 text-sm font-medium text-foreground">{d.ad}</td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">{d.program?.length ? d.program.map((slot: any) => `${slot.gun} ${slot.saat}`).join(', ') : d.gun}</td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">{d.saat}</td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {periyotlar.find(p => p.value === d.periyot)?.label || d.periyot}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {d.ogretmen_adi || <span className="text-amber-500">Belirtilmedi</span>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2 flex-wrap">
                          <button
                            onClick={() => { setIptalDersi(d); setIptalModalAcik(true) }}
                            className="text-amber-600 text-xs font-medium hover:text-amber-800"
                          >
                            İptal Et
                          </button>
                          <button
                            onClick={() => { setTelafiDersi(d); setTelafiModalAcik(true) }}
                            className="text-blue-600 text-xs font-medium hover:text-blue-800"
                          >
                            Telafi Ekle
                          </button>
                          <button onClick={() => setOkumaDersi(d)} className="text-primary text-xs font-medium">Okuma planı</button>
                          <button
                            onClick={() => dersSil(d.id)}
                            className={ui.btnDanger}
                          >
                            Sil
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            )}
          </div>
        </>
      )}

      {okumaDersi && <div className="mt-4 space-y-2">
        <button type="button" onClick={() => setOkumaDersi(null)} className={ui.btnSecondary}>Okuma planını kapat</button>
        <LessonReadingEditor key={okumaDersi.id} lesson={okumaDersi} supabase={supabase} />
      </div>}

      <AnimatePresence>
        {bitisModalAcik && (
          <motion.div key="lesson-end-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className={`${ui.modalOverlay} p-4`}>
            <motion.div key="lesson-end-card" initial={{ opacity: 0, scale: 0.96, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }} className={ui.modalCard}>
              <div className={ui.modalHeader}><p className={ui.modalTitle}>Dersleri Bitir</p></div>
              <div className={`${ui.modalBody} space-y-3`}>
                <p className="text-sm text-muted-foreground">Her dersin son yapılacağı tarihi seç. O tarihe kadar olan dersler takvimde kalır; sonraki tekrarlar durur. Ders, yoklama ve geçmiş kayıtları silinmez.</p>
                {dersler.filter((ders) => ders.aktif !== false).map((ders) => (
                  <label key={ders.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                    <span className="min-w-0 text-sm font-medium">{ders.ad}</span>
                    <input type="date" aria-label={`${ders.ad} son ders tarihi`} value={bitisTarihleri[ders.id] || ''}
                      onChange={(event) => setBitisTarihleri((current) => ({ ...current, [ders.id]: event.target.value }))}
                      className={`${ui.select} w-40 shrink-0`} />
                  </label>
                ))}
              </div>
              <div className={ui.modalFooter}>
                <button onClick={() => setBitisModalAcik(false)} className={`${ui.btnSecondary} flex-1`}>Vazgeç</button>
                <button onClick={dersleriBitir} className="glass-btn-primary flex-1">Bitişleri Kaydet</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {modalAcik && (
          <motion.div key="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className={`${ui.modalOverlay} p-4`}>
            <motion.div
              key="card"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
              className={ui.modalCard}
            >
              <div className={ui.modalHeader}>
                <p className={ui.modalTitle}>Yeni Ders Ekle</p>
              </div>
              <div className={`${ui.modalBody} space-y-3`}>
                <div>
                  <label className={ui.label}>Ders Adı</label>
                  <input value={form.ad} onChange={(e) => setForm({...form, ad: e.target.value})}
                    className={`${ui.select} w-full`}
                    placeholder="örn: Kitap Müzakeresi" />
                </div>
                <div>
                  <label className={ui.label}>Dersin Hocası</label>
                  <input value={form.ogretmen_adi} onChange={(e) => setForm({...form, ogretmen_adi: e.target.value})}
                    className={`${ui.select} w-full`}
                    placeholder="Ad Soyad" />
                </div>
                <div>
                  <label className={ui.label}>Açıklama (isteğe bağlı)</label>
                  <input value={form.aciklama} onChange={(e) => setForm({...form, aciklama: e.target.value})}
                    className={`${ui.select} w-full`}
                    placeholder="Kısa açıklama..." />
                </div>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <label className={ui.label}>Gün</label>
                    <select value={form.gun} onChange={(e) => setForm({...form, gun: e.target.value})}
                      className={`${ui.select} w-full`}>
                      <option value="">Seç...</option>
                      {gunler.map(g => <option key={g} value={g}>{g}</option>)}
                    </select>
                  </div>
                  <div className="flex-1">
                    <label className={ui.label}>Saat</label>
                    <input type="time" value={form.saat} onChange={(e) => setForm({...form, saat: e.target.value})}
                      className={`${ui.select} w-full`} />
                  </div>
                </div>
                {ekGunler.map((slot, index) => <div key={index} className="flex gap-2">
                  <select aria-label={`Ek gün ${index + 1}`} value={slot.gun} onChange={e => setEkGunler(rows => rows.map((row, i) => i === index ? { ...row, gun: e.target.value } : row))} className={ui.select}>
                    <option value="">Gün seç...</option>{gunler.map(g => <option key={g}>{g}</option>)}
                  </select>
                  <input aria-label={`Ek saat ${index + 1}`} type="time" value={slot.saat} onChange={e => setEkGunler(rows => rows.map((row, i) => i === index ? { ...row, saat: e.target.value } : row))} className={ui.select} />
                  <button type="button" onClick={() => setEkGunler(rows => rows.filter((_, i) => i !== index))}>Kaldır</button>
                </div>)}
                <button type="button" className={ui.btnSecondary} onClick={() => setEkGunler(rows => [...rows, { gun: '', saat: '' }])}>Gün ve saat ekle</button>
                <div>
                  <label className={ui.label}>Periyot</label>
                  <select value={form.periyot} onChange={(e) => setForm({...form, periyot: e.target.value})}
                    className={`${ui.select} w-full`}>
                    {periyotlar.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </select>
                </div>
                {form.periyot !== 'haftalik' && (
                  <div>
                    <label className={ui.label}>Başlangıç Tarihi (ilk ders günü)</label>
                    <input type="date" value={form.baslangic_tarihi} onChange={(e) => setForm({...form, baslangic_tarihi: e.target.value})}
                      className={`${ui.select} w-full`} />
                  </div>
                )}
              </div>
              <div className={ui.modalFooter}>
                <button onClick={() => setModalAcik(false)} className={`${ui.btnSecondary} flex-1`}>
                  İptal
                </button>
                <button onClick={dersEkle} disabled={kaydediyor} className="glass-btn-primary flex-1">
                  {kaydediyor ? 'Kaydediliyor...' : 'Kaydet'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {iptalModalAcik && (
          <motion.div key="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className={`${ui.modalOverlay} p-4`}>
            <motion.div
              key="card"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
              className={ui.modalCard}
            >
              <div className={ui.modalHeader}>
                <p className={ui.modalTitle}>Ders İptal Et</p>
                <p className="text-sm text-muted-foreground mt-0.5">{iptalDersi?.ad}</p>
              </div>
              <div className={`${ui.modalBody} space-y-3`}>
                <div>
                  <label className={ui.label}>Tarih</label>
                  <input type="date" value={iptalTarih} onChange={(e) => setIptalTarih(e.target.value)}
                    className={`${ui.select} w-full`} />
                </div>
                <div>
                  <label className={ui.label}>Gerekçe</label>
                  <textarea value={iptalGerekce} onChange={(e) => setIptalGerekce(e.target.value)}
                    rows={3}
                    className={`${ui.select} w-full resize-none`}
                    placeholder="İptal nedeni..." />
                </div>
              </div>
              <div className={ui.modalFooter}>
                <button onClick={() => setIptalModalAcik(false)} className={`${ui.btnSecondary} flex-1`}>
                  İptal
                </button>
                <button onClick={iptalKaydet} className="flex-1 bg-amber-600 text-white py-2 rounded-xl text-sm font-medium hover:bg-amber-700 transition active:scale-95">
                  Onayla
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {telafiModalAcik && (
          <motion.div key="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className={`${ui.modalOverlay} p-4`}>
            <motion.div
              key="card"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
              className={ui.modalCard}
            >
              <div className={ui.modalHeader}>
                <p className={ui.modalTitle}>Telafi Dersi Ekle</p>
                <p className="text-sm text-muted-foreground mt-0.5">{telafiDersi?.ad}</p>
              </div>
              <div className={`${ui.modalBody} space-y-3`}>
                <div>
                  <label className={ui.label}>Tarih</label>
                  <input type="date" value={telafiTarih} onChange={(e) => setTelafiTarih(e.target.value)}
                    className={`${ui.select} w-full`} />
                </div>
                <div>
                  <label className={ui.label}>Saat</label>
                  <input type="time" value={telafiSaat} onChange={(e) => setTelafiSaat(e.target.value)}
                    className={`${ui.select} w-full`} />
                </div>
              </div>
              <div className={ui.modalFooter}>
                <button onClick={() => setTelafiModalAcik(false)} className={`${ui.btnSecondary} flex-1`}>
                  İptal
                </button>
                <button onClick={telafiKaydet} className="flex-1 bg-blue-600 text-white py-2 rounded-xl text-sm font-medium hover:bg-blue-700 transition active:scale-95">
                  Ekle
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ===== HOCALAR =====
function HocalarSekme({ programId, supabase }: { programId: string, supabase: any }) {
  const [hocalar, setHocalar] = useState<any[]>([])
  const [dersler, setDersler] = useState<any[]>([])
  const [yukleniyor, setYukleniyor] = useState(true)
  const [modalAcik, setModalAcik] = useState(false)
  const [dersModalAcik, setDersModalAcik] = useState(false)
  const [secilenHoca, setSecilenHoca] = useState<any>(null)
  const [secilenDers, setSecilenDers] = useState('')
  const [kaydediyor, setKaydediyor] = useState(false)
  const [form, setForm] = useState({
    ad: '', soyad: '', email: '', telefon: '', sifre: ''
  })

  async function yukle() {
    if (!programId) return
    const { data: tumOgretmenler } = await supabase
      .from('kullanicilar')
      .select(`
        *,
        ogretmen_dersleri (
          ders_id,
          dersler (ad, siniflar (ad, program_id))
        )
      `)
      .eq('rol', 'ogretmen')

    const h = (tumOgretmenler ?? [])
      .map((hoca: any) => {
        const tumDersleri = hoca.ogretmen_dersleri ?? []
        const buProgramDersleri = tumDersleri.filter((od: any) => od.dersler?.siniflar?.program_id === programId)
        return { ...hoca, ogretmen_dersleri: buProgramDersleri, _tumDersSayisi: tumDersleri.length }
      })
      .filter((hoca: any) => hoca.kullanici_programlar?.some((p: { program_id: string }) => p.program_id === programId) || hoca.ogretmen_dersleri.length > 0)

    const { data: d } = await supabase
      .from('dersler')
      .select('*, siniflar!inner (ad, program_id)')
      .eq('siniflar.program_id', programId)
    setHocalar(h)
    setDersler(d || [])
    setYukleniyor(false)
  }

  useEffect(() => { yukle() }, [programId])

  async function hocaEkle() {
    if (!form.ad || !form.email || !form.sifre) {
      toast('Ad, email ve şifre zorunlu!')
      return
    }
    setKaydediyor(true)

    const res = await fetch('/api/admin/kullanici-olustur', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: form.email,
        password: form.sifre,
        ad: form.ad,
        soyad: form.soyad,
        telefon: form.telefon,
        rol: 'ogretmen',
        program_id: programId
      })
    })

    const json = await res.json()
    if (!res.ok || !json.user) {
      toast.error('Hoca eklenemedi: ' + (json.error || 'Hata'))
      setKaydediyor(false)
      return
    }

    toast.success('Hoca başarıyla eklendi')
    setForm({ ad: '', soyad: '', email: '', telefon: '', sifre: '' })
    setModalAcik(false)
    setKaydediyor(false)
    yukle()
  }

  async function dersAta() {
    if (!secilenDers || !secilenHoca) return
    setKaydediyor(true)
    await supabase.from('ogretmen_dersleri').upsert({
      ogretmen_id: secilenHoca.id,
      ders_id: secilenDers
    })
    setDersModalAcik(false)
    setSecilenDers('')
    setKaydediyor(false)
    yukle()
  }

  async function dersKaldir(ogretmenId: string, dersId: string) {
    if (!confirm('Bu dersi hocadan kaldırmak istediğine emin misin?')) return
    await supabase.from('ogretmen_dersleri')
      .delete()
      .eq('ogretmen_id', ogretmenId)
      .eq('ders_id', dersId)
    yukle()
  }

  function hocaSil(id: string) {
    toast('Bu hoca silinecek', {
      description: 'Bu işlem geri alınamaz.',
      action: {
        label: 'Sil',
        onClick: async () => {
          const res = await fetch('/api/admin/kullanici-sil', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: id }),
          })
          if (!res.ok) { toast.error((await res.json()).error || 'Hoca silinemedi'); return }
          toast.success('Hoca silindi')
          yukle()
        },
      },
      cancel: { label: 'Vazgeç', onClick: () => {} },
    })
  }

  if (yukleniyor) return <p className="text-muted-foreground">Yükleniyor...</p>

  return (
    <div>
      <div className={ui.card}>
        <div className={ui.cardHeader}>
          <p className={ui.cardTitle}>Hocalar</p>
          <button
            onClick={() => setModalAcik(true)}
            className="glass-btn-primary"
          >
            + Hoca Ekle
          </button>
        </div>

        {hocalar.length === 0 ? (
          <div className={ui.cardEmpty}>Henüz hoca eklenmemiş</div>
        ) : (
          <div className="divide-y divide-border">
            {hocalar.map((h) => (
              <div key={h.id} className="p-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-2">
                  <div>
                    <p className="font-medium text-foreground">{h.ad} {h.soyad}</p>
                    <p className="text-sm text-muted-foreground">{h.email}</p>
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    <button
                      onClick={() => { setSecilenHoca(h); setDersModalAcik(true) }}
                      className={ui.btnGhost}
                    >
                      + Ders Ata
                    </button>
                    <button
                      onClick={() => hocaSil(h.id)}
                      className={ui.btnDanger}
                    >
                      Sil
                    </button>
                  </div>
                </div>
                {h.ogretmen_dersleri?.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {h.ogretmen_dersleri.map((od: any) => (
                      <span key={od.ders_id} className={`${ui.badgeGray} flex items-center gap-1`}>
                        {od.dersler?.ad} — {od.dersler?.siniflar?.ad}
                        <button
                          onClick={() => dersKaldir(h.id, od.ders_id)}
                          className="text-red-400 hover:text-red-600 ml-1"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <AnimatePresence>
        {modalAcik && (
          <motion.div key="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className={`${ui.modalOverlay} p-4`}>
            <motion.div
              key="card"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
              className={ui.modalCard}
            >
              <div className={ui.modalHeader}>
                <p className={ui.modalTitle}>Yeni Hoca Ekle</p>
              </div>
              <div className={`${ui.modalBody} space-y-3`}>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <label className={ui.label}>Ad</label>
                    <input value={form.ad} onChange={(e) => setForm({...form, ad: e.target.value})}
                      className={`${ui.select} w-full`}
                      placeholder="Ad" />
                  </div>
                  <div className="flex-1">
                    <label className={ui.label}>Soyad</label>
                    <input value={form.soyad} onChange={(e) => setForm({...form, soyad: e.target.value})}
                      className={`${ui.select} w-full`}
                      placeholder="Soyad" />
                  </div>
                </div>
                <div>
                  <label className={ui.label}>Email</label>
                  <input value={form.email} onChange={(e) => setForm({...form, email: e.target.value})}
                    className={`${ui.select} w-full`}
                    placeholder="ornek@mail.com" />
                </div>
                <div>
                  <label className={ui.label}>Telefon</label>
                  <input value={form.telefon} onChange={(e) => setForm({...form, telefon: e.target.value})}
                    className={`${ui.select} w-full`}
                    placeholder="05xx xxx xx xx" />
                </div>
                <div>
                  <label className={ui.label}>Geçici Şifre</label>
                  <input type="password" value={form.sifre} onChange={(e) => setForm({...form, sifre: e.target.value})}
                    className={`${ui.select} w-full`}
                    placeholder="En az 8 karakter" />
                </div>
              </div>
              <div className={ui.modalFooter}>
                <button onClick={() => setModalAcik(false)} className={`${ui.btnSecondary} flex-1`}>
                  İptal
                </button>
                <button onClick={hocaEkle} disabled={kaydediyor} className="glass-btn-primary flex-1">
                  {kaydediyor ? 'Kaydediliyor...' : 'Kaydet'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {dersModalAcik && (
          <motion.div key="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className={`${ui.modalOverlay} p-4`}>
            <motion.div
              key="card"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
              className={ui.modalCard}
            >
              <div className={ui.modalHeader}>
                <p className={ui.modalTitle}>Ders Ata</p>
                <p className="text-sm text-muted-foreground mt-0.5">{secilenHoca?.ad} {secilenHoca?.soyad}</p>
              </div>
              <div className={ui.modalBody}>
                <label className={ui.label}>Ders Seç</label>
                <select value={secilenDers} onChange={(e) => setSecilenDers(e.target.value)}
                  className={`${ui.select} w-full`}>
                  <option value="">Ders seç...</option>
                  {dersler.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.ad} — {d.siniflar?.ad}
                    </option>
                  ))}
                </select>
              </div>
              <div className={ui.modalFooter}>
                <button onClick={() => setDersModalAcik(false)} className={`${ui.btnSecondary} flex-1`}>
                  İptal
                </button>
                <button onClick={dersAta} disabled={kaydediyor || !secilenDers} className="glass-btn-primary flex-1">
                  {kaydediyor ? 'Atanıyor...' : 'Ata'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
// ===== YOKLAMA =====
function YoklamaSekmesi({ hedef, programId, supabase, kullanici }: { hedef: YoklamaHedefi | null, programId: string, supabase: any, kullanici: any, tema: string }) {
  const [siniflar, setSiniflar] = useState<any[]>([])
  const [dersler, setDersler] = useState<any[]>([])
  const [ogrenciler, setOgrenciler] = useState<any[]>([])
  const [secilenSinif, setSecilenSinif] = useState<any>(null)
  const [secilenDers, setSecilenDers] = useState<any>(null)
  const [tarih, setTarih] = useState(hedef?.ders_tarihi ?? istanbulDateKey(new Date()))
  const [yoklamalar, setYoklamalar] = useState<Record<string, string>>({})
  const [mevcutYoklamalar, setMevcutYoklamalar] = useState<any[]>([])
  const [yukleniyor, setYukleniyor] = useState(true)
  const [kaydediyor, setKaydediyor] = useState(false)

  async function siniflarıYukle() {
    if (!programId) return
    const { data } = await supabase
      .from('siniflar')
      .select('*')
      .eq('program_id', programId)
      .or('arsivlendi.eq.false,arsivlendi.is.null')
      .order('ad')
    setSiniflar(data || [])
    const sinif = hedef ? data?.find((s: any) => s.id === hedef.dersler.sinif_id) : data?.[0]
    setSecilenSinif(sinif ?? null)
    if (hedef && !sinif) toast.error('Uyarıdaki sınıf bulunamadı.')
    setYukleniyor(false)
  }

  async function dersleriYukle(sinifId: string) {
    const { data } = await supabase
      .from('dersler')
      .select('*')
      .eq('sinif_id', sinifId)
      .eq('aktif', true)
      .order('gun')
    setDersler(data || [])
    const hedefSinif = hedef?.dersler.sinif_id === sinifId
    const ders = hedefSinif ? data?.find((d: any) => d.id === hedef?.ders_id) : data?.[0]
    setSecilenDers(ders ?? null)
    if (hedefSinif && !ders) toast.error('Uyarıdaki ders bulunamadı.')
  }

  async function ogrencileriYukle(sinifId: string) {
    const { data } = await supabase
      .from('ogrenciler')
      .select('id, numara, kullanicilar (ad, soyad)')
      .eq('sinif_id', sinifId)
      .eq('aktif', true)
      .order('numara')
    setOgrenciler(data || [])
  }

  async function mevcutYoklamalariYukle(dersId: string, tarih: string) {
    const { data } = await supabase
      .from('yoklamalar')
      .select('*')
      .eq('ders_id', dersId)
      .eq('tarih', tarih)
    setMevcutYoklamalar(data || [])

    const map: Record<string, string> = {}
    ;(data || []).forEach((y: any) => {
      map[y.ogrenci_id] = y.durum
    })
    setYoklamalar(map)
  }

  useEffect(() => { siniflarıYukle() }, [programId])
  useEffect(() => {
    if (secilenSinif) {
      dersleriYukle(secilenSinif.id)
      ogrencileriYukle(secilenSinif.id)
    }
  }, [secilenSinif])
  useEffect(() => {
    if (secilenDers && tarih) mevcutYoklamalariYukle(secilenDers.id, tarih)
  }, [secilenDers, tarih])

  function durumSec(ogrenciId: string, durum: string) {
    setYoklamalar(prev => ({ ...prev, [ogrenciId]: durum }))
  }

  async function kaydet() {
    if (!secilenDers) return
    if (secilenDers.bitis_tarihi && tarih > secilenDers.bitis_tarihi.slice(0, 10)) {
      toast.error('Bu dersin bitiş tarihinden sonrası için yoklama kaydedilemez.')
      return
    }
    setKaydediyor(true)

    const isAdmin = ['super_admin', 'program_admin'].includes(kullanici?.rol)

    for (const ogrenci of ogrenciler) {
      const durum = yoklamalar[ogrenci.id]
      if (!durum) continue

      const mevcutVar = mevcutYoklamalar.find(y => y.ogrenci_id === ogrenci.id)

      if (mevcutVar && !isAdmin) {
        toast(`${ogrenci.kullanicilar?.ad} için yoklama zaten girilmiş. Sadece admin değiştirebilir.`)
        continue
      }

      if (mevcutVar) {
        await supabase.from('yoklamalar')
          .update({ durum })
          .eq('id', mevcutVar.id)
      } else {
        await supabase.from('yoklamalar').insert({
          ogrenci_id: ogrenci.id,
          ders_id: secilenDers.id,
          tarih,
          durum
        })
      }
    }

    await mevcutYoklamalariYukle(secilenDers.id, tarih)
    setKaydediyor(false)
    toast('Yoklama kaydedildi!')
  }

  const durumlar = [
    { value: 'katildi', label: 'Katıldı', renk: 'bg-green-100 text-green-700 border-green-300' },
    { value: 'katilmadi', label: 'Katılmadı', renk: 'bg-red-100 text-red-700 border-red-300' },
    { value: 'gec', label: 'Geç', renk: 'bg-yellow-100 text-yellow-700 border-yellow-300' },
    { value: 'izinli', label: 'İzinli', renk: 'bg-blue-100 text-blue-700 border-blue-300' },
  ]

  if (yukleniyor) return <p className="text-muted-foreground">Yükleniyor...</p>

  return (
    <div className="space-y-4">
      <div className={`${ui.card} p-4 flex flex-wrap gap-4`}>
        <div>
          <label className="block text-xs text-muted-foreground mb-1">Sınıf</label>
          <select
            value={secilenSinif?.id || ''}
            onChange={(e) => {
              const s = siniflar.find(s => s.id === e.target.value)
              setSecilenDers(null)
              setSecilenSinif(s)
            }}
            className={ui.select}
          >
            {siniflar.map(s => <option key={s.id} value={s.id}>{s.ad}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-muted-foreground mb-1">Ders</label>
          <select
            value={secilenDers?.id || ''}
            onChange={(e) => {
              const d = dersler.find(d => d.id === e.target.value)
              setSecilenDers(d)
            }}
            className={ui.select}
          >
            {dersler.map(d => <option key={d.id} value={d.id}>{d.ad}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-muted-foreground mb-1">Tarih</label>
          <input
            type="date"
            value={tarih}
            onChange={(e) => setTarih(e.target.value)}
            className={ui.select}
          />
        </div>
      </div>

      <div className={ui.card}>
        <div className={ui.cardHeader}>
          <p className={ui.cardTitle}>
            {secilenDers?.ad || 'Ders seç'} — {tarih}
          </p>
          <button
            onClick={kaydet}
            disabled={kaydediyor || ogrenciler.length === 0 || Boolean(secilenDers?.bitis_tarihi && tarih > secilenDers.bitis_tarihi.slice(0, 10))}
            className="glass-btn-primary"
          >
            {kaydediyor ? 'Kaydediliyor...' : 'Kaydet'}
          </button>
        </div>

        {secilenDers?.bitis_tarihi && tarih > secilenDers.bitis_tarihi.slice(0, 10) && (
          <div className="px-4 pb-3 text-sm text-muted-foreground">Bu ders {secilenDers.bitis_tarihi.slice(0, 10)} tarihinde sona erdi.</div>
        )}

        {ogrenciler.length === 0 ? (
          <div className={ui.cardEmpty}>Bu sınıfta öğrenci yok</div>
        ) : (
          <div className="divide-y divide-border">
            {ogrenciler.map((o) => (
              <div key={o.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <span className="text-sm font-medium text-foreground">
                    {o.kullanicilar?.ad} {o.kullanicilar?.soyad}
                  </span>
                  {mevcutYoklamalar.find(y => y.ogrenci_id === o.id) && (
                    <span className="ml-2 text-xs text-muted-foreground">kaydedildi</span>
                  )}
                </div>
                <div className="flex gap-1 flex-wrap">
                  {durumlar.map((d) => (
                    <button
                      key={d.value}
                      onClick={() => durumSec(o.id, d.value)}
                      className={`text-xs px-2 py-1 rounded-lg border transition ${
                        yoklamalar[o.id] === d.value
                          ? d.renk + ' font-medium'
                          : 'border-border text-muted-foreground hover:bg-muted'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ===== NOTLAR =====
function NotlarSekmesi({ programId, supabase }: { programId: string, supabase: any }) {
  const [siniflar, setSiniflar] = useState<any[]>([])
  const [dersler, setDersler] = useState<any[]>([])
  const [ogrenciler, setOgrenciler] = useState<any[]>([])
  const [sinavlar, setSinavlar] = useState<any[]>([])
  const [secilenSinif, setSecilenSinif] = useState<any>(null)
  const [secilenDers, setSecilenDers] = useState<any>(null)
  const [secilenSinav, setSecilenSinav] = useState<any>(null)
  const [notlar, setNotlar] = useState<Record<string, string>>({})
  const [gecmisNotlar, setGecmisNotlar] = useState<any[]>([])
  const [yukleniyor, setYukleniyor] = useState(true)
  const [kaydediyor, setKaydediyor] = useState(false)
  const [sekme, setSekme] = useState<'sinavlar' | 'not_giris' | 'gecmis'>('sinavlar')
  const [sinavModalAcik, setSinavModalAcik] = useState(false)
  const [sinavForm, setSinavForm] = useState({ baslik: '', tarih: '', saat: '', konum: '', aciklama: '' })
  const [kullaniciId, setKullaniciId] = useState<string>('')

  async function siniflarıYukle() {
    if (!programId) return
    const { data } = await supabase.from('siniflar').select('*').eq('program_id', programId).or('arsivlendi.eq.false,arsivlendi.is.null').order('ad')
    setSiniflar(data || [])
    if (data && data.length > 0) setSecilenSinif(data[0])

    const { data: { user } } = await supabase.auth.getUser()
    if (user) setKullaniciId(user.id)

    setYukleniyor(false)
  }

  async function dersleriYukle(sinifId: string) {
    const { data } = await supabase.from('dersler').select('*').eq('sinif_id', sinifId).order('ad')
    setDersler(data || [])
    setSecilenDers(null)
  }

  async function ogrencileriYukle(sinifId: string) {
    const { data } = await supabase
      .from('ogrenciler')
      .select('id, numara, kullanici_id')
      .eq('sinif_id', sinifId)
      .eq('aktif', true)
      .order('numara')

    if (data && data.length > 0) {
      const ids = data.map((o: any) => o.kullanici_id)
      const { data: kull } = await supabase.from('kullanicilar').select('id, ad, soyad').in('id', ids)
      setOgrenciler(data.map((o: any) => ({
        ...o,
        kullanicilar: kull?.find((k: any) => k.id === o.kullanici_id)
      })))
    } else {
      setOgrenciler([])
    }
    setNotlar({})
  }

  async function sinavlariYukle(dersId: string) {
    const { data } = await supabase
      .from('sinavlar')
      .select('*')
      .eq('ders_id', dersId)
      .order('tarih', { ascending: false })
    setSinavlar(data || [])
  }

  async function gecmisNotlariYukle(dersId: string) {
    const { data } = await supabase
      .from('notlar')
      .select('*, sinavlar (baslik, tarih)')
      .eq('ders_id', dersId)
      .order('olusturulma_tarihi', { ascending: false })

    if (data && data.length > 0) {
      const ogrenciIds = [...new Set(data.map((n: any) => n.ogrenci_id).filter(Boolean))]
      const { data: ogr } = await supabase.from('ogrenciler').select('id, numara, kullanici_id').in('id', ogrenciIds)

      const kullaniciIds = [...new Set((ogr || []).map((o: any) => o.kullanici_id).filter(Boolean))]
      const { data: kull } = await supabase.from('kullanicilar').select('id, ad, soyad').in('id', kullaniciIds)

      setGecmisNotlar(data.map((n: any) => {
        const ogrenci = ogr?.find((o: any) => o.id === n.ogrenci_id)
        const kullanici = kull?.find((k: any) => k.id === ogrenci?.kullanici_id)
        return {
          ...n,
          ogrenciler: { numara: ogrenci?.numara, kullanicilar: kullanici }
        }
      }))
    } else {
      setGecmisNotlar([])
    }
  }

  useEffect(() => { siniflarıYukle() }, [programId])
  useEffect(() => {
    if (secilenSinif) { dersleriYukle(secilenSinif.id); ogrencileriYukle(secilenSinif.id) }
  }, [secilenSinif])
  useEffect(() => {
    if (secilenDers) { sinavlariYukle(secilenDers.id); gecmisNotlariYukle(secilenDers.id) }
  }, [secilenDers])

  async function sinavEkle() {
    if (kaydediyor || !secilenDers || secilenDers.sinif_id !== secilenSinif?.id) return
    const conflict = conflictingLesson(sinavForm.baslik, secilenDers.ad, dersler)
    if (conflict) {
      toast.error('Başlık başka bir dersle eşleşiyor. Ders seçimini kontrol edin: ' + conflict)
      return
    }
    if (!sinavForm.baslik.trim() || !sinavForm.tarih) { toast('Başlık ve tarih zorunlu!'); return }
    setKaydediyor(true)

    const { error: examError } = await supabase.from('sinavlar').insert({
      ders_id: secilenDers.id,
      baslik: sinavForm.baslik,
      tarih: sinavForm.tarih,
      saat: sinavForm.saat || null,
      konum: sinavForm.konum || null,
      aciklama: sinavForm.aciklama || null,
      olusturan_id: kullaniciId
    })

    if (examError) {
      setKaydediyor(false)
      toast.error('Sınav kaydedilemedi. Duyuru gönderilmedi.')
      return
    }

    const duyuruIcerik = `${secilenDers.ad.trim()} dersi için sınav duyurusu:\n\nBaşlık: ${sinavForm.baslik}\nTarih: ${new Date(sinavForm.tarih).toLocaleDateString('tr-TR')}${sinavForm.saat ? '\nSaat: ' + sinavForm.saat : ''}${sinavForm.konum ? '\nKonum: ' + sinavForm.konum : ''}${sinavForm.aciklama ? '\n\nAçıklama: ' + sinavForm.aciklama : ''}`

    const { error: announcementError } = await supabase.from('duyurular').insert({
      program_id: programId,
      baslik: `Sınav Duyurusu: ${sinavForm.baslik}`,
      icerik: duyuruIcerik,
      yayinlayan_id: kullaniciId
    })

    setSinavForm({ baslik: '', tarih: '', saat: '', konum: '', aciklama: '' })
    setSinavModalAcik(false)
    setKaydediyor(false)
    sinavlariYukle(secilenDers.id)
    if (announcementError) toast.error('Sınav kaydedildi ancak duyuru gönderilemedi.')
    else toast('Sınav eklendi ve duyuru yapıldı!')
  }

  async function notKaydet() {
    if (!secilenSinav || kaydediyor || secilenSinav.ders_id !== secilenDers?.id) return
    setKaydediyor(true)
    try {
      const values = Object.fromEntries(ogrenciler.map((o: { id: string }) => [o.id, notlar[o.id] || '']))
      await saveExamGrades(supabase, secilenDers.id, secilenSinav, values)
      setNotlar({})
      await gecmisNotlariYukle(secilenDers.id)
      toast.success('Notlar kaydedildi!')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Notlar kaydedilemedi.')
    } finally {
      setKaydediyor(false)
    }
  }

  if (yukleniyor) return <p className="text-muted-foreground">Yükleniyor...</p>

  return (
    <div className="space-y-4">
      <div className={`${ui.card} p-4 flex flex-wrap gap-4`}>
        <div>
          <label className="block text-xs text-muted-foreground mb-1">Sınıf</label>
          <select value={secilenSinif?.id || ''} onChange={(e) => {
            setSecilenSinif(siniflar.find(s => s.id === e.target.value))
            setDersler([])
            setSecilenDers(null)
            setSecilenSinav(null)
            setSinavlar([])
            setGecmisNotlar([])
          }}
            className={ui.select}>
            {siniflar.map(s => <option key={s.id} value={s.id}>{s.ad}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-muted-foreground mb-1">Ders</label>
          <select value={secilenDers?.id || ''} onChange={(e) => { setSecilenDers(dersler.find(d => d.id === e.target.value)); setSecilenSinav(null); setSinavlar([]); setGecmisNotlar([]); setNotlar({}) }}
            className={ui.select}>
            <option value="" disabled>Ders seçin</option>
            {dersler.map(d => <option key={d.id} value={d.id}>{d.ad}</option>)}
          </select>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        {[
          { id: 'sinavlar', ad: 'Sınavlar' },
          { id: 'not_giris', ad: 'Not Girişi' },
          { id: 'gecmis', ad: 'Geçmiş Notlar' },
        ].map(s => (
          <button key={s.id} onClick={() => setSekme(s.id as any)}
            className={sekme === s.id ? 'glass-btn-primary' : 'glass-btn-secondary'}>
            {s.ad}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={sekme}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.16 }}
        >
          {sekme === 'sinavlar' && (
            <div className={ui.card}>
              <div className={ui.cardHeader}>
                <p className={ui.cardTitle}>Sınavlar</p>
                <button disabled={!secilenDers} onClick={() => setSinavModalAcik(true)} className="glass-btn-primary">
                  + Sınav Ekle
                </button>
              </div>
              {sinavlar.length === 0 ? (
                <div className={ui.cardEmpty}>Henüz sınav eklenmemiş</div>
              ) : (
                <div className="divide-y divide-border">
                  {sinavlar.map((s) => (
                    <div key={s.id} className="p-4">
                      <div className="flex items-center justify-between">
                        <p className="font-medium text-foreground">{s.baslik}</p>
                        <span className="text-xs text-muted-foreground">{new Date(s.tarih).toLocaleDateString('tr-TR')}</span>
                      </div>
                      {s.saat && <p className="text-sm text-muted-foreground mt-1">Saat: {s.saat}</p>}
                      {s.konum && <p className="text-sm text-muted-foreground">Konum: {s.konum}</p>}
                      {s.aciklama && <p className="text-sm text-muted-foreground mt-1">{s.aciklama}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {sekme === 'not_giris' && (
            <div className={ui.card}>
              <div className="p-4 border-b border-border">
                <p className={`${ui.cardTitle} mb-3`}>Not Girişi</p>
                <div className="flex items-center gap-3">
                  <div className="flex-1">
                    <label className={ui.label}>Sınav Seç</label>
                    <select value={secilenSinav?.id || ''} onChange={(e) => setSecilenSinav(sinavlar.find(s => s.id === e.target.value))}
                      className={`${ui.select} w-full`}>
                      <option value="">Sınav seç...</option>
                      {sinavlar.map(s => <option key={s.id} value={s.id}>{s.baslik} — {new Date(s.tarih).toLocaleDateString('tr-TR')}</option>)}
                    </select>
                  </div>
                  <button onClick={notKaydet} disabled={kaydediyor || !secilenSinav} className="glass-btn-primary mt-4">
                    {kaydediyor ? 'Kaydediliyor...' : 'Kaydet'}
                  </button>
                </div>
              </div>
              {ogrenciler.length === 0 ? (
                <div className={ui.cardEmpty}>Bu sınıfta öğrenci yok</div>
              ) : (
                <div className="divide-y divide-border">
                  {ogrenciler.map((o) => (
                    <div key={o.id} className="px-4 py-3 flex items-center justify-between">
                      <span className="text-sm font-medium text-foreground">
                        {o.kullanicilar?.ad} {o.kullanicilar?.soyad}
                      </span>
                      <input type="number" min="0" max="100"
                        value={notlar[o.id] || ''}
                        onChange={(e) => setNotlar(prev => ({ ...prev, [o.id]: e.target.value }))}
                        className={`${ui.select} w-20 text-center`}
                        placeholder="—" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {sekme === 'gecmis' && (
            gecmisNotlar.length === 0 ? (
              <div className={ui.card}>
                <div className={ui.cardEmpty}>Henüz not girilmemiş</div>
              </div>
            ) : (
              <div className="space-y-3">
                {(() => {
                  const gruplu = gecmisNotlar.reduce((acc: any, n: any) => {
                    const key = n.sinav_id || n.baslik
                    if (!acc[key]) acc[key] = { baslik: n.baslik, tarih: n.tarih, notlar: [] }
                    acc[key].notlar.push(n)
                    return acc
                  }, {})
                  return Object.values(gruplu).map((grup: any) => (
                    <div key={grup.baslik + grup.tarih} className={ui.card}>
                      <div className={ui.cardHeader}>
                        <p className={ui.cardTitle}>{grup.baslik}</p>
                        <span className="text-xs text-muted-foreground">{grup.tarih}</span>
                      </div>
                      <div className="divide-y divide-border">
                        {grup.notlar.map((n: any) => (
                          <div key={n.id} className="px-4 py-3 flex items-center justify-between">
                            <span className="text-sm text-foreground">
                             {n.ogrenciler?.kullanicilar?.ad} {n.ogrenciler?.kullanicilar?.soyad}
                            </span>
                            <span className="text-sm font-medium text-foreground">{n.puan}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                })()}
              </div>
            )
          )}
        </motion.div>
      </AnimatePresence>

      <AnimatePresence>
        {sinavModalAcik && (
          <motion.div key="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className={`${ui.modalOverlay} p-4`}>
            <motion.div
              key="card"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
              className={ui.modalCard}
            >
              <div className={ui.modalHeader}>
                <p className={ui.modalTitle}>Sınav Ekle · {secilenSinif?.ad} / {secilenDers?.ad}</p>
              </div>
              <div className={`${ui.modalBody} space-y-3`}>
                <div>
                  <label className={ui.label}>Başlık</label>
                  <input value={sinavForm.baslik} onChange={(e) => setSinavForm({...sinavForm, baslik: e.target.value})}
                    className={`${ui.select} w-full`}
                    placeholder="örn: 1. Dönem Sınavı" />
                </div>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <label className={ui.label}>Tarih</label>
                    <input type="date" value={sinavForm.tarih} onChange={(e) => setSinavForm({...sinavForm, tarih: e.target.value})}
                      className={`${ui.select} w-full`} />
                  </div>
                  <div className="flex-1">
                    <label className={ui.label}>Saat</label>
                    <input type="time" value={sinavForm.saat} onChange={(e) => setSinavForm({...sinavForm, saat: e.target.value})}
                      className={`${ui.select} w-full`} />
                  </div>
                </div>
                <div>
                  <label className={ui.label}>Konum</label>
                  <input value={sinavForm.konum} onChange={(e) => setSinavForm({...sinavForm, konum: e.target.value})}
                    className={`${ui.select} w-full`}
                    placeholder="örn: Dershane, Online..." />
                </div>
                <div>
                  <label className={ui.label}>Açıklama (isteğe bağlı)</label>
                  <textarea value={sinavForm.aciklama} onChange={(e) => setSinavForm({...sinavForm, aciklama: e.target.value})}
                    rows={3}
                    className={`${ui.select} w-full resize-none`}
                    placeholder="Sınav hakkında ek bilgi..." />
                </div>
              </div>
              <div className={ui.modalFooter}>
                <button onClick={() => setSinavModalAcik(false)} className={`${ui.btnSecondary} flex-1`}>
                  İptal
                </button>
                <button onClick={sinavEkle} disabled={kaydediyor} className="glass-btn-primary flex-1">
                  {kaydediyor ? 'Ekleniyor...' : secilenDers?.ad.trim() + ' için ekle ve duyur'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ===== ÖDEVLER =====
function OdevlerSekmesi({ programId, supabase }: { programId: string, supabase: any }) {
  const [siniflar, setSiniflar] = useState<any[]>([])
  const [dersler, setDersler] = useState<any[]>([])
  const [odevler, setOdevler] = useState<any[]>([])
  const [secilenSinif, setSecilenSinif] = useState<any>(null)
  const [secilenDers, setSecilenDers] = useState<any>(null)
  const [yukleniyor, setYukleniyor] = useState(true)
  const [kaydediyor, setKaydediyor] = useState(false)
  const [odevModalAcik, setOdevModalAcik] = useState(false)
  const [teslimModalAcik, setTeslimModalAcik] = useState(false)
  const [aktifOdev, setAktifOdev] = useState<any>(null)
  const [teslimler, setTeslimler] = useState<any[]>([])
  const [teslimYukleniyor, setTeslimYukleniyor] = useState(false)
  const [puanlar, setPuanlar] = useState<Record<string, string>>({})
  const [odevForm, setOdevForm] = useState({ baslik: '', tur: 'kitap_muzakeresi', donem: '', son_teslim_tarihi: '', aciklama: '' })
  const [kullaniciId, setKullaniciId] = useState<string>('')

  async function siniflarıYukle() {
    if (!programId) return
    const { data } = await supabase.from('siniflar').select('*').eq('program_id', programId).or('arsivlendi.eq.false,arsivlendi.is.null').order('ad')
    setSiniflar(data || [])
    if (data && data.length > 0) setSecilenSinif(data[0])

    const { data: { user } } = await supabase.auth.getUser()
    if (user) setKullaniciId(user.id)

    setYukleniyor(false)
  }

  async function dersleriYukle(sinifId: string) {
    const { data } = await supabase.from('dersler').select('*').eq('sinif_id', sinifId).order('ad')
    setDersler(data || [])
    setSecilenDers(data?.[0] || null)
  }

  async function odevleriYukle(dersId: string) {
    const { data } = await supabase
      .from('odevler')
      .select('*')
      .eq('ders_id', dersId)
      .order('son_teslim_tarihi', { ascending: false })
    setOdevler(data || [])
  }

  useEffect(() => { siniflarıYukle() }, [programId])
  useEffect(() => {
    if (secilenSinif) { dersleriYukle(secilenSinif.id) }
  }, [secilenSinif])
  useEffect(() => {
    if (secilenDers) { odevleriYukle(secilenDers.id) }
  }, [secilenDers])

  async function odevEkle() {
    if (!odevForm.baslik || !odevForm.donem) { toast('Başlık ve dönem zorunlu!'); return }
    if (!secilenDers) { toast('Önce bir ders seç!'); return }
    setKaydediyor(true)

    const { error } = await supabase.from('odevler').insert({
      program_id: programId,
      ders_id: secilenDers.id,
      baslik: odevForm.baslik,
      tur: odevForm.tur,
      donem: odevForm.donem,
      son_teslim_tarihi: odevForm.son_teslim_tarihi || null,
      aciklama: odevForm.aciklama || null,
      olusturan_id: kullaniciId
    })

    if (error) {
      toast.error('Ödev eklenemedi: ' + error.message)
      setKaydediyor(false)
      return
    }

    const turAdi = odevForm.tur === 'kitap_muzakeresi' ? 'Kitap Müzakeresi' : odevForm.tur === 'makale' ? 'Makale' : 'Ödev'
    const duyuruIcerik = `${secilenDers.ad} dersi için ${turAdi.toLowerCase()} duyurusu:\n\nBaşlık: ${odevForm.baslik}\nDönem: ${odevForm.donem}${odevForm.son_teslim_tarihi ? '\nSon Teslim: ' + new Date(odevForm.son_teslim_tarihi).toLocaleDateString('tr-TR') : ''}${odevForm.aciklama ? '\n\nAçıklama: ' + odevForm.aciklama : ''}`

    await supabase.from('duyurular').insert({
      program_id: programId,
      baslik: `${turAdi} Duyurusu: ${odevForm.baslik}`,
      icerik: duyuruIcerik,
      yayinlayan_id: kullaniciId
    })

    setOdevForm({ baslik: '', tur: 'kitap_muzakeresi', donem: '', son_teslim_tarihi: '', aciklama: '' })
    setOdevModalAcik(false)
    setKaydediyor(false)
    odevleriYukle(secilenDers.id)
    toast.success('Ödev eklendi ve duyuru yapıldı!')
  }

  async function teslimleriAc(odev: any) {
    setAktifOdev(odev)
    setTeslimModalAcik(true)
    setTeslimYukleniyor(true)

    const { data: teslimData } = await supabase
      .from('odev_teslimleri')
      .select('*')
      .eq('odev_id', odev.id)
      .order('teslim_tarihi', { ascending: false })

    if (teslimData && teslimData.length > 0) {
      const ogrenciIds = [...new Set(teslimData.map((t: any) => t.ogrenci_id))]
      const { data: ogr } = await supabase.from('ogrenciler').select('id, numara, kullanici_id').in('id', ogrenciIds)
      const kullaniciIds = [...new Set((ogr || []).map((o: any) => o.kullanici_id))]
      const { data: kull } = await supabase.from('kullanicilar').select('id, ad, soyad').in('id', kullaniciIds)

      const { data: notData } = await supabase
        .from('notlar')
        .select('*')
        .eq('odev_id', odev.id)

      const zenginTeslim = teslimData.map((t: any) => {
        const ogrenci = ogr?.find((o: any) => o.id === t.ogrenci_id)
        const kullanici = kull?.find((k: any) => k.id === ogrenci?.kullanici_id)
        const mevcutNot = notData?.find((n: any) => n.ogrenci_id === t.ogrenci_id)
        return {
          ...t,
          ogrenciAdi: `${kullanici?.ad || ''} ${kullanici?.soyad || ''}`,
          ogrenciNo: ogrenci?.numara,
          mevcutPuan: mevcutNot?.puan
        }
      })
      setTeslimler(zenginTeslim)

      const baslangicPuanlar: Record<string, string> = {}
      zenginTeslim.forEach((t: any) => {
        if (t.mevcutPuan !== undefined) baslangicPuanlar[t.ogrenci_id] = String(t.mevcutPuan)
      })
      setPuanlar(baslangicPuanlar)
    } else {
      setTeslimler([])
    }
    setTeslimYukleniyor(false)
  }

  async function notuKaydet(ogrenciId: string, dersId: string) {
    const puan = puanlar[ogrenciId]
    if (!puan) { toast('Önce bir puan gir!'); return }

    const { data: mevcut } = await supabase
      .from('notlar')
      .select('id')
      .eq('ogrenci_id', ogrenciId)
      .eq('odev_id', aktifOdev.id)
      .maybeSingle()

    if (mevcut) {
      await supabase.from('notlar').update({ puan: parseFloat(puan) }).eq('id', mevcut.id)
    } else {
      await supabase.from('notlar').insert({
        ogrenci_id: ogrenciId,
        ders_id: dersId,
        odev_id: aktifOdev.id,
        baslik: aktifOdev.baslik,
        puan: parseFloat(puan),
        tarih: aktifOdev.son_teslim_tarihi || new Date().toISOString().slice(0, 10)
      })
    }
    toast.success('Not kaydedildi!')
  }

  function odevSil(id: string) {
    toast('Bu ödev silinecek', {
      description: 'Bu işlem geri alınamaz.',
      action: {
        label: 'Sil',
        onClick: async () => {
          const { error } = await supabase.from('odevler').delete().eq('id', id)
          if (error) { toast.error('Silinemedi: ' + error.message); return }
          toast.success('Ödev silindi')
          odevleriYukle(secilenDers.id)
        },
      },
      cancel: { label: 'Vazgeç', onClick: () => {} },
    })
  }

  if (yukleniyor) return <p className="text-muted-foreground">Yükleniyor...</p>

  return (
    <div className="space-y-4">
      <div className={`${ui.card} p-4 flex flex-wrap gap-4`}>
        <div>
          <label className="block text-xs text-muted-foreground mb-1">Sınıf</label>
          <select value={secilenSinif?.id || ''} onChange={(e) => setSecilenSinif(siniflar.find(s => s.id === e.target.value))}
            className={ui.select}>
            {siniflar.map(s => <option key={s.id} value={s.id}>{s.ad}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-muted-foreground mb-1">Ders</label>
          <select value={secilenDers?.id || ''} onChange={(e) => setSecilenDers(dersler.find(d => d.id === e.target.value))}
            className={ui.select}>
            {dersler.map(d => <option key={d.id} value={d.id}>{d.ad}</option>)}
          </select>
        </div>
      </div>

      <div className={ui.card}>
        <div className={ui.cardHeader}>
          <p className={ui.cardTitle}>Ödevler {secilenDers ? `— ${secilenDers.ad}` : ''}</p>
          <button onClick={() => setOdevModalAcik(true)} disabled={!secilenDers} className="glass-btn-primary disabled:opacity-50">
            + Ödev Ekle
          </button>
        </div>
        {!secilenDers ? (
          <div className={ui.cardEmpty}>Önce bir ders seç</div>
        ) : odevler.length === 0 ? (
          <div className={ui.cardEmpty}>Henüz ödev eklenmemiş</div>
        ) : (
          <div className="divide-y divide-border">
            {odevler.map((o) => (
              <div key={o.id} className="p-4 flex items-start justify-between gap-3">
                <div className="flex-1">
                  <p className="font-medium text-foreground">{o.baslik}</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {o.tur === 'kitap_muzakeresi' ? 'Kitap Müzakeresi' : o.tur === 'makale' ? 'Makale' : 'Diğer'} · {o.donem}
                  </p>
                  {o.son_teslim_tarihi && (
                    <p className={`text-xs mt-1 ${new Date(o.son_teslim_tarihi) < new Date() ? 'text-red-500 font-medium' : 'text-muted-foreground'}`}>
                      {new Date(o.son_teslim_tarihi) < new Date() ? '⚠ Süresi geçti — ' : ''}
                      Son teslim: {new Date(o.son_teslim_tarihi).toLocaleDateString('tr-TR')}
                    </p>
                  )}
                  {o.aciklama && <p className="text-sm text-muted-foreground mt-1">{o.aciklama}</p>}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button onClick={() => teslimleriAc(o)} className={ui.btnGhost}>
                    Teslimler
                  </button>
                  <button onClick={() => odevSil(o.id)} className={ui.btnDanger}>
                    Sil
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <AnimatePresence>
        {odevModalAcik && (
          <motion.div key="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className={`${ui.modalOverlay} p-4`}>
            <motion.div
              key="card"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
              className={ui.modalCard}
            >
              <div className={ui.modalHeader}>
                <p className={ui.modalTitle}>Ödev Ekle</p>
                <p className="text-xs text-muted-foreground mt-0.5">{secilenDers?.ad}</p>
              </div>
              <div className={`${ui.modalBody} space-y-3`}>
                <div>
                  <label className={ui.label}>Başlık</label>
                  <input value={odevForm.baslik} onChange={(e) => setOdevForm({...odevForm, baslik: e.target.value})}
                    className={`${ui.select} w-full`}
                    placeholder="örn: Siyer Kitabı Müzakeresi" />
                </div>
                <div className="flex gap-2">
                  <div className="flex-1">
                    <label className={ui.label}>Tür</label>
                    <select value={odevForm.tur} onChange={(e) => setOdevForm({...odevForm, tur: e.target.value})}
                      className={`${ui.select} w-full`}>
                      <option value="kitap_muzakeresi">Kitap Müzakeresi</option>
                      <option value="makale">Makale</option>
                      <option value="diger">Diğer</option>
                    </select>
                  </div>
                  <div className="flex-1">
                    <label className={ui.label}>Dönem</label>
                    <input value={odevForm.donem} onChange={(e) => setOdevForm({...odevForm, donem: e.target.value})}
                      className={`${ui.select} w-full`}
                      placeholder="örn: 2025-2026 Güz" />
                  </div>
                </div>
                <div>
                  <label className={ui.label}>Son Teslim Tarihi (isteğe bağlı)</label>
                  <input type="date" value={odevForm.son_teslim_tarihi} onChange={(e) => setOdevForm({...odevForm, son_teslim_tarihi: e.target.value})}
                    className={`${ui.select} w-full`} />
                </div>
                <div>
                  <label className={ui.label}>Açıklama (isteğe bağlı)</label>
                  <textarea value={odevForm.aciklama} onChange={(e) => setOdevForm({...odevForm, aciklama: e.target.value})}
                    rows={3}
                    className={`${ui.select} w-full resize-none`}
                    placeholder="Ödev hakkında ek bilgi..." />
                </div>
              </div>
              <div className={ui.modalFooter}>
                <button onClick={() => setOdevModalAcik(false)} className={`${ui.btnSecondary} flex-1`}>
                  İptal
                </button>
                <button onClick={odevEkle} disabled={kaydediyor} className="glass-btn-primary flex-1">
                  {kaydediyor ? 'Ekleniyor...' : 'Ekle ve Duyur'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {teslimModalAcik && (
          <motion.div key="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className={`${ui.modalOverlay} p-4`}>
            <motion.div
              key="card"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
              className={`${ui.modalCard} max-w-2xl max-h-[85vh] overflow-y-auto`}
            >
              <div className={ui.modalHeader}>
                <div className="flex items-center justify-between">
                  <p className={ui.modalTitle}>{aktifOdev?.baslik} — Teslimler</p>
                  <button onClick={() => setTeslimModalAcik(false)} className="text-muted-foreground hover:text-muted-foreground">✕</button>
                </div>
              </div>

              <div className={ui.modalBody}>
                {teslimYukleniyor ? (
                  <p className="text-muted-foreground">Yükleniyor...</p>
                ) : teslimler.length === 0 ? (
                  <p className="text-muted-foreground">Henüz teslim yok.</p>
                ) : (
                  <div className="space-y-4">
                    {teslimler.map((t) => (
                      <div key={t.ogrenci_id} className="border border-border rounded-xl p-4">
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <p className="font-medium">{t.ogrenciAdi}</p>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {new Date(t.teslim_tarihi).toLocaleDateString('tr-TR')}
                          </p>
                        </div>

                        <details className="mb-3">
                          <summary className="cursor-pointer text-sm text-primary">Metni görüntüle</summary>
                          <iframe
                            title="Ödev teslim metni"
                            sandbox=""
                            referrerPolicy="no-referrer"
                            className="w-full h-80 mt-2 border-t bg-card"
                            srcDoc={'<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; form-action \'none\';">' + (t.icerik_html || '')}
                          />
                        </details>

                        <a
                          href={`/api/odev-export-docx?id=${t.id}`}
                          className={`${ui.btnGhost} mb-3 inline-block`}
                        >
                          Dosyayı indir (.docx)
                        </a>

                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            className={`${ui.select} w-24`}
                            placeholder="Puan"
                            value={puanlar[t.ogrenci_id] || ''}
                            onChange={(e) =>
                              setPuanlar((prev) => ({ ...prev, [t.ogrenci_id]: e.target.value }))
                            }
                          />
                          <button
                            onClick={() => notuKaydet(t.ogrenci_id, t.ders_id)}
                            className="glass-btn-primary"
                          >
                            Kaydet
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ===== DUYURULAR =====
function DuyurularSekmesi({ yoklamaAc, programId, supabase, kullanici }: { yoklamaAc: (hedef: YoklamaHedefi) => void, programId: string, supabase: any, kullanici: any }) {
  const [duyurular, setDuyurular] = useState<any[]>([])
  const [acikOkunmaDetayi, setAcikOkunmaDetayi] = useState<string | null>(null)
  const [yukleniyor, setYukleniyor] = useState(true)
  const [modalAcik, setModalAcik] = useState(false)
  const [kaydediyor, setKaydediyor] = useState(false)
  const [siniflar, setSiniflar] = useState<any[]>([])
  const [ogrenciler, setOgrenciler] = useState<any[]>([])
  const [form, setForm] = useState({ baslik: '', icerik: '', hedefTipi: 'tumu', hedefSinifId: '', hedefKullaniciId: '' })

  async function yukle() {
    if (!programId) return
    const { data } = await supabase
      .from('duyurular')
      .select('id, yoklama_uyarilari(ders_id, ders_tarihi, dersler(sinif_id)), program_id, baslik, icerik, olusturulma_tarihi, hedef_tipi, hedef_sinif_id, hedef_kullanici_id, hedef_kullanici:kullanicilar!duyurular_hedef_kullanici_id_fkey (ad, soyad), duyuru_okumalari (kullanici_id, okundu_tarihi, kullanicilar!duyuru_okumalari_kullanici_id_fkey (ad, soyad))')
      .eq('program_id', programId)
      .order('olusturulma_tarihi', { ascending: false })
    setDuyurular(data || [])
    setYukleniyor(false)
  }

  async function secenekleriYukle() {
  const { data: sinifData } = await supabase
    .from('siniflar')
    .select('id, ad')
    .eq('program_id', programId)
    .or('arsivlendi.eq.false,arsivlendi.is.null')
  setSiniflar(sinifData || [])

  const sinifIdleri = (sinifData || []).map((s: any) => s.id)

  const { data: ogrenciData } = sinifIdleri.length > 0
    ? await supabase
        .from('ogrenciler')
        .select('id, kullanici_id, sinif_id, kullanicilar(ad, soyad)')
        .in('sinif_id', sinifIdleri)
        .eq('aktif', true)
    : { data: [] }
  setOgrenciler(ogrenciData || [])
}

  useEffect(() => { yukle() }, [programId])
  useEffect(() => { secenekleriYukle() }, [programId])
  useEffect(() => {
    if (!programId) return
    const kanal = supabase
      .channel(`admin-duyuru-okumalari-${programId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'duyuru_okumalari' }, () => { void yukle() })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'duyurular', filter: `program_id=eq.${programId}` }, () => { void yukle() })
      .subscribe()
    const odaklaninca = () => { if (document.visibilityState === 'visible') void yukle() }
    window.addEventListener('focus', odaklaninca)
    return () => {
      window.removeEventListener('focus', odaklaninca)
      void supabase.removeChannel(kanal)
    }
  }, [programId, supabase])

  function duyuruHedefi(d: any) {
    if (d.hedef_tipi === 'sinif') return siniflar.find((s: any) => s.id === d.hedef_sinif_id)?.ad || 'Sınıf'
    if (d.hedef_tipi === 'ogrenci') {
      const hedef = d.hedef_kullanici || ogrenciler.find((o: any) => o.kullanici_id === d.hedef_kullanici_id)?.kullanicilar
      return `${hedef?.ad || ''} ${hedef?.soyad || ''}`.trim() || 'Belirli kullanıcı'
    }
    return 'Programdaki tüm aktif öğrenciler'
  }

  function duyuruAlicilari(d: any) {
    if (d.hedef_tipi === 'sinif') return ogrenciler.filter((o: any) => o.sinif_id === d.hedef_sinif_id)
    if (d.hedef_tipi === 'ogrenci') {
      const ogrenciHedef = ogrenciler.find((o: any) => o.kullanici_id === d.hedef_kullanici_id)
      return ogrenciHedef ? [ogrenciHedef] : [{ kullanici_id: d.hedef_kullanici_id, kullanicilar: d.hedef_kullanici }]
    }
    return ogrenciler
  }
  

  async function duyuruEkle() {
    if (!form.baslik.trim() || !form.icerik.trim()) {
      toast('Başlık ve içerik zorunlu!')
      return
    }
    setKaydediyor(true)
    const { error: duyuruHata } = await supabase.from('duyurular').insert({
      program_id: programId,
      baslik: form.baslik.trim(),
      icerik: form.icerik.trim(),
      yayinlayan_id: kullanici.id,
      hedef_tipi: form.hedefTipi,
      hedef_sinif_id: form.hedefTipi === 'sinif' ? form.hedefSinifId : null,
      hedef_kullanici_id: form.hedefTipi === 'ogrenci' ? form.hedefKullaniciId : null,
    })

    if (duyuruHata) {
      toast.error('Duyuru kaydedilemedi: ' + duyuruHata.message)
      setKaydediyor(false)
      return
    }

    toast.success('Duyuru yayınlandı')

    fetch('/api/duyuru-mail-gonder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        baslik: form.baslik.trim(),
        icerik: form.icerik.trim(),
        hedefTipi: form.hedefTipi,
        hedefSinifId: form.hedefSinifId,
        hedefKullaniciId: form.hedefKullaniciId,
        programId,
      }),
    }).catch((err) => console.error('Mail gönderme isteği başarısız:', err))

    setForm({ baslik: '', icerik: '', hedefTipi: 'tumu', hedefSinifId: '', hedefKullaniciId: '' })
    setModalAcik(false)
    setKaydediyor(false)
    yukle()
  }

  function duyuruSil(id: string) {
    toast('Bu duyuru silinecek', {
      description: 'Bu işlem geri alınamaz.',
      action: {
        label: 'Sil',
        onClick: async () => {
          await supabase.from('duyurular').delete().eq('id', id)
          toast.success('Duyuru silindi')
          yukle()
        },
      },
      cancel: { label: 'Vazgeç', onClick: () => {} },
    })
  }

  if (yukleniyor) return <p className="text-muted-foreground">Yükleniyor...</p>

  return (
    <div>
      <div className={ui.card}>
        <div className={ui.cardHeader}>
          <p className={ui.cardTitle}>Duyurular</p>
          <button
            onClick={() => setModalAcik(true)}
            className="glass-btn-primary"
          >
            + Duyuru Ekle
          </button>
        </div>

        {duyurular.length === 0 ? (
          <div className={ui.cardEmpty}>Henüz duyuru eklenmemiş</div>
        ) : (
          <div className="divide-y divide-border">
            {duyurular.map((d) => (
              <div key={d.id} className="p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <h3 className="font-medium text-foreground mb-1">{d.baslik}</h3>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">{d.icerik}</p>
                    <p className="text-xs text-muted-foreground mt-2">
                      {d.yoklama_uyarilari?.length ? 'Bildirim tarihi: ' : ''}
                      {new Date(d.olusturulma_tarihi).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' })}
                    </p>
                    {d.yoklama_uyarilari?.map((uyari: YoklamaHedefi) => (
                      <button key={uyari.ders_id + uyari.ders_tarihi} type="button"
                        disabled={!uyari.dersler?.sinif_id}
                        className="mt-3 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
                        onClick={() => yoklamaAc(uyari)}>
                        Yoklama gir · {uyari.ders_tarihi.split('-').reverse().join('.')}
                      </button>
                    ))}
                    {(() => {
                      const alicilar = duyuruAlicilari(d)
                      const okuyanIdleri = new Set((d.duyuru_okumalari || []).map((okuma: any) => okuma.kullanici_id))
                      const okunmayanlar = alicilar.filter((alici: any) => !okuyanIdleri.has(alici.kullanici_id))
                      const detayAcik = acikOkunmaDetayi === d.id
                      return (
                        <div className="mt-3 rounded-xl border border-border bg-muted p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-medium text-foreground">Gönderilen: {duyuruHedefi(d)}</p>
                              <p className="mt-1 text-xs text-muted-foreground">Okundu: {d.duyuru_okumalari?.length || 0}/{alicilar.length}</p>
                            </div>
                            <button type="button" onClick={() => setAcikOkunmaDetayi(detayAcik ? null : d.id)} className={ui.btnGhost}>{detayAcik ? 'Detayı Kapat' : 'Okunma Detayı'}</button>
                          </div>
                          {detayAcik && (
                            <div className="mt-3 grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
                              <div>
                                <p className="text-xs font-semibold text-green-700">Okuyanlar</p>
                                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                                  {(d.duyuru_okumalari || []).map((okuma: any) => `${okuma.kullanicilar?.ad || ''} ${okuma.kullanicilar?.soyad || ''}`.trim()).filter(Boolean).join(', ') || 'Henüz okuyan yok'}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs font-semibold text-amber-700">Okumayanlar</p>
                                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                                  {okunmayanlar.map((alici: any) => `${alici.kullanicilar?.ad || ''} ${alici.kullanicilar?.soyad || ''}`.trim()).filter(Boolean).join(', ') || 'Herkes okudu'}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })()}
                  </div>
                  <button
                    onClick={() => duyuruSil(d.id)}
                    className={`${ui.btnDanger} shrink-0`}
                  >
                    Sil
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <AnimatePresence>
        {modalAcik && (
          <motion.div key="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className={`${ui.modalOverlay} p-4`}>
            <motion.div
              key="card"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
              className={ui.modalCard}
            >
              <div className={ui.modalHeader}>
                <p className={ui.modalTitle}>Yeni Duyuru</p>
              </div>
              <div className={`${ui.modalBody} space-y-3`}>
                <div>
                  <label className={ui.label}>Başlık</label>
                  <input
                    value={form.baslik}
                    onChange={(e) => setForm({...form, baslik: e.target.value})}
                    className={`${ui.select} w-full`}
                    placeholder="Duyuru başlığı..."
                  />
                </div>
                <div>
                  <label className={ui.label}>İçerik</label>
                  <textarea
                    value={form.icerik}
                    onChange={(e) => setForm({...form, icerik: e.target.value})}
                    rows={5}
                    className={`${ui.select} w-full resize-none`}
                    placeholder="Duyuru içeriği..."
                  />
                </div>
                <div>
                  <label className={ui.label}>Kime Gönderilsin?</label>
                  <select
                    value={form.hedefTipi}
                    onChange={(e) => setForm({...form, hedefTipi: e.target.value, hedefSinifId: '', hedefKullaniciId: ''})}
                    className={`${ui.select} w-full`}
                  >
                    <option value="tumu">Herkese</option>
                    <option value="sinif">Belirli Sınıf</option>
                    <option value="ogrenci">Belirli Öğrenci</option>
                  </select>
                </div>
                {form.hedefTipi === 'sinif' && (
                  <div>
                    <label className={ui.label}>Sınıf Seç</label>
                    <select
                      value={form.hedefSinifId}
                      onChange={(e) => setForm({...form, hedefSinifId: e.target.value})}
                      className={`${ui.select} w-full`}
                    >
                      <option value="">Seçiniz...</option>
                      {siniflar.map((s) => (
                        <option key={s.id} value={s.id}>{s.ad}</option>
                      ))}
                    </select>
                  </div>
                )}
                {form.hedefTipi === 'ogrenci' && (
                  <div>
                    <label className={ui.label}>Öğrenci Seç</label>
                    <select
                      value={form.hedefKullaniciId}
                      onChange={(e) => setForm({...form, hedefKullaniciId: e.target.value})}
                      className={`${ui.select} w-full`}
                    >
                      <option value="">Seçiniz...</option>
                      {ogrenciler.map((o) => (
                        <option key={o.id} value={o.kullanici_id}>{o.kullanicilar?.ad} {o.kullanicilar?.soyad}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div className={ui.modalFooter}>
                <button
                  onClick={() => setModalAcik(false)}
                  className={`${ui.btnSecondary} flex-1`}
                >
                  İptal
                </button>
                <button
                  onClick={duyuruEkle}
                  disabled={kaydediyor}
                  className="glass-btn-primary flex-1"
                >
                  {kaydediyor ? 'Yayınlanıyor...' : 'Yayınla'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
// ===== GENEL BAKIŞ =====
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LabelList } from 'recharts'

function GenelBakisSekmesi({ programId, supabase, tema }: { programId: string, supabase: any, tema: string }) {
  const [siniflar, setSiniflar] = useState<any[]>([])
  const [dersler, setDersler] = useState<any[]>([])
  const [ogrenciler, setOgrenciler] = useState<any[]>([])
  const [yoklamalar, setYoklamalar] = useState<any[]>([])
  const [yukleniyor, setYukleniyor] = useState(true)

  const [gruplama, setGruplama] = useState<'sinif' | 'ogrenci' | 'ders'>('sinif')
  const [gorunum, setGorunum] = useState<'ozet' | 'detay'>('ozet')
  const [secilenOgrenciId, setSecilenOgrenciId] = useState('')
  const [secilenDersId, setSecilenDersId] = useState('')
  const [detayDersId, setDetayDersId] = useState('')

  useEffect(() => {
    async function yukle() {
      if (!programId) return
      setYukleniyor(true)

      const { data: s } = await supabase.from('siniflar').select('id, ad').eq('program_id', programId).or('arsivlendi.eq.false,arsivlendi.is.null')
      setSiniflar(s || [])
      const sinifIdleri = (s || []).map((x: any) => x.id)
      if (sinifIdleri.length === 0) { setDersler([]); setOgrenciler([]); setYoklamalar([]); setYukleniyor(false); return }

      const { data: d } = await supabase.from('dersler').select('id, ad, sinif_id').in('sinif_id', sinifIdleri)
      setDersler(d || [])

      const { data: o } = await supabase
        .from('ogrenciler')
        .select('id, sinif_id, kullanicilar (ad, soyad)')
        .in('sinif_id', sinifIdleri)
        .eq('aktif', true)
      setOgrenciler(o || [])

      const dersIdleri = (d || []).map((x: any) => x.id)
      if (dersIdleri.length === 0) { setYoklamalar([]); setYukleniyor(false); return }

      const { data: y } = await supabase
        .from('yoklamalar')
        .select('ogrenci_id, durum, ders_id, tarih')
        .in('ders_id', dersIdleri)
        .order('tarih')
      setYoklamalar(y || [])
      setYukleniyor(false)
    }
    yukle()
    setGruplama('sinif'); setGorunum('ozet'); setSecilenOgrenciId(''); setSecilenDersId('')
  }, [programId])

  const detayRenkleri = { Katıldı: '#16a34a', Katılmadı: '#dc2626', Geç: '#ca8a04', İzinli: '#2563eb' }
  const cokluRenkler = ['#344e41', '#a53860', '#2563eb', '#ca8a04', '#7c3aed', '#0891b2', '#db2777', '#059669']
  const barRenk = tema === 'esma' ? '#a53860' : '#344e41'
  const tarihFormat = (t: any) => new Date(t).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' })

  function durumOranlariHesapla(kayitlar: any[], tarihler: string[]) {
    return tarihler.map((tarih) => {
      const buGun = kayitlar.filter((y: any) => y.tarih === tarih)
      const toplam = buGun.length
      const oran = (durum: string) => toplam > 0 ? Math.round((buGun.filter((y: any) => y.durum === durum).length / toplam) * 100) : 0
      return { tarih, Katıldı: oran('katildi'), Katılmadı: oran('katilmadi'), Geç: oran('gec'), İzinli: oran('izinli') }
    })
  }

  const yoklamaSinifli = yoklamalar.map((y: any) => {
    const ders = dersler.find((d: any) => d.id === y.ders_id)
    const sinif = siniflar.find((s: any) => s.id === ders?.sinif_id)
    return { ...y, sinifAd: sinif?.ad || 'Bilinmiyor' }
  })
  const sinifTarihleri = [...new Set(yoklamaSinifli.map((y: any) => y.tarih))].sort()

  const sinifOzetVeri = sinifTarihleri.map((tarih) => {
    const gun: any = { tarih }
    siniflar.forEach((sinif: any) => {
      const buGun = yoklamaSinifli.filter((y: any) => y.tarih === tarih && y.sinifAd === sinif.ad)
      const toplam = buGun.length
      const katilan = buGun.filter((y: any) => y.durum === 'katildi' || y.durum === 'gec').length
      if (toplam > 0) gun[sinif.ad] = Math.round((katilan / toplam) * 100)
    })
    return gun
  })
  const sinifDetayVeri = dersler.map((ders: any) => {
    const kayitlar = yoklamalar.filter((y: any) => y.ders_id === ders.id)
    const toplam = kayitlar.length
    const sinif = siniflar.find((s: any) => s.id === ders.sinif_id)
    const oran = (durum: string) => toplam > 0
      ? Math.round((kayitlar.filter((y: any) => y.durum === durum).length / toplam) * 1000) / 10
      : 0

    return {
      ders: `${ders.ad}${sinif ? ` — ${sinif.ad}` : ''}`,
      Katıldı: oran('katildi'),
      'Geç Katıldı': oran('gec'),
      İzinli: oran('izinli'),
      Katılmadı: oran('katilmadi'),
      toplam,
    }
  }).filter((ders: any) => ders.toplam > 0)

  const secilenOgrenci = ogrenciler.find((o: any) => o.id === secilenOgrenciId)
  const ogrenciDersleri = secilenOgrenci ? dersler.filter((d: any) => d.sinif_id === secilenOgrenci.sinif_id) : []
  const ogrenciKayitlari = yoklamalar.filter((y: any) => y.ogrenci_id === secilenOgrenciId)

  const ogrenciDersVeri = ogrenciDersleri.map((d: any) => {
    const buDers = ogrenciKayitlari.filter((y: any) => y.ders_id === d.id)
    const devam = buDers.filter((y: any) => y.durum === 'katildi').length
    const gec = buDers.filter((y: any) => y.durum === 'gec').length
    const katilan = devam + gec
    const toplam = buDers.length
    const katilimYuzdesi = toplam > 0 ? Math.round((katilan / toplam) * 1000) / 10 : 0
    return {
      id: d.id,
      ad: d.ad,
      Devam: devam,
      'Geç Katıldı': gec,
      Mazeret: buDers.filter((y: any) => y.durum === 'izinli').length,
      Katılmadı: buDers.filter((y: any) => y.durum === 'katilmadi').length,
      Katılım: katilimYuzdesi,
      katilan,
      toplam,
      katilimEtiketi: `${katilan}/${toplam} · %${katilimYuzdesi}`,
    }
  }).filter((d: any) => d.toplam > 0)

  const ogrenciToplam = ogrenciKayitlari.length
  const ogrenciOzetYuzde = (durum: string) => ogrenciToplam > 0 ? Math.round((ogrenciKayitlari.filter((y: any) => y.durum === durum).length / ogrenciToplam) * 1000) / 10 : 0

  const dersKayitlari = yoklamalar.filter((y: any) => y.ders_id === secilenDersId)
  const dersTarihleri = [...new Set(dersKayitlari.map((y: any) => y.tarih))].sort()
  const dersOzetVeri = dersTarihleri.map((tarih) => {
    const buGun = dersKayitlari.filter((y: any) => y.tarih === tarih)
    const toplam = buGun.length
    const katilan = buGun.filter((y: any) => y.durum === 'katildi' || y.durum === 'gec').length
    return { tarih, oran: toplam > 0 ? Math.round((katilan / toplam) * 100) : 0 }
  })
  const dersOgrenciIdleri = [...new Set(dersKayitlari.map((y: any) => y.ogrenci_id))]
  const dersOgrenciListesi = ogrenciler.filter((o: any) => dersOgrenciIdleri.includes(o.id))
  const dersOgrenciVeri = dersTarihleri.map((tarih) => {
    const gun: any = { tarih }
    dersOgrenciListesi.forEach((o: any) => {
      const kayit = dersKayitlari.find((y: any) => y.tarih === tarih && y.ogrenci_id === o.id)
      if (kayit) {
        const puanlar: Record<string, number> = { katildi: 100, gec: 75, izinli: 50, katilmadi: 0 }
        gun[`${o.kullanicilar?.ad} ${o.kullanicilar?.soyad}`] = puanlar[kayit.durum]
      }
    })
    return gun
  })

  if (yukleniyor) return <p className="text-muted-foreground">Yükleniyor...</p>

  return (
    <div className={`${ui.card} p-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <p className={ui.cardTitle}>Devam Trendi</p>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 bg-muted rounded-lg p-1">
            {[{ id: 'sinif', ad: 'Sınıf' }, { id: 'ogrenci', ad: 'Öğrenci' }, { id: 'ders', ad: 'Ders' }].map((g) => (
              <button key={g.id} onClick={() => { setGruplama(g.id as any); setGorunum('ozet') }}
                className={`px-3 py-1 rounded-md text-xs font-medium transition ${gruplama === g.id ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground'}`}>
                {g.ad}
              </button>
            ))}
          </div>
          {gruplama !== 'ogrenci' && (
            <div className="flex gap-1 bg-muted rounded-lg p-1">
              <button onClick={() => setGorunum('ozet')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition ${gorunum === 'ozet' ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground'}`}>
                Özet
              </button>
              <button onClick={() => setGorunum('detay')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition ${gorunum === 'detay' ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground'}`}>
                Detaylı
              </button>
            </div>
          )}
        </div>
      </div>

      {gruplama === 'ogrenci' && (
        <select value={secilenOgrenciId} onChange={(e) => { setSecilenOgrenciId(e.target.value); setDetayDersId('') }}
          className={`${ui.select} mb-4`}>
          <option value="">Öğrenci seç...</option>
          {ogrenciler.map((o: any) => <option key={o.id} value={o.id}>{o.kullanicilar?.ad} {o.kullanicilar?.soyad}</option>)}
        </select>
      )}

      {gruplama === 'ders' && (
        <select value={secilenDersId} onChange={(e) => setSecilenDersId(e.target.value)}
          className={`${ui.select} mb-4`}>
          <option value="">Ders seç...</option>
          {dersler.map((d: any) => {
            const sinif = siniflar.find((s: any) => s.id === d.sinif_id)
            return <option key={d.id} value={d.id}>{d.ad} — {sinif?.ad}</option>
          })}
        </select>
      )}

      {gruplama === 'sinif' && (
        sinifTarihleri.length === 0 ? <div className={ui.cardEmpty}>Henüz veri yok</div> : (
          gorunum === 'ozet' ? (
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={sinifOzetVeri}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="tarih" tickFormatter={tarihFormat} fontSize={12} />
                <YAxis domain={[0, 100]} fontSize={12} />
                <Tooltip labelFormatter={tarihFormat} formatter={(v: any) => `%${v}`} />
                <Legend />
                {siniflar.map((sinif: any, i: number) => (
                  <Line key={sinif.id} type="monotone" dataKey={sinif.ad} stroke={cokluRenkler[i % cokluRenkler.length]} strokeWidth={2} dot={{ r: 3 }} connectNulls />
                ))}
              </LineChart>
            </ResponsiveContainer>
          ) : sinifDetayVeri.length === 0 ? (
            <div className={ui.cardEmpty}>Ders bazında yoklama verisi yok</div>
          ) : (
            <>
              <p className="mb-3 text-xs text-muted-foreground">Her sütunun üzerindeki sayı, o dersteki durumun yüzdesidir.</p>
              <div className="overflow-x-auto pb-2">
                <div style={{ minWidth: Math.max(760, sinifDetayVeri.length * 150) }}>
                  <ResponsiveContainer width="100%" height={380}>
                    <BarChart data={sinifDetayVeri} margin={{ top: 24, right: 16, left: 0, bottom: 56 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="ders" fontSize={11} angle={-25} textAnchor="end" interval={0} height={78} />
                      <YAxis domain={[0, 100]} fontSize={12} tickFormatter={(v: any) => `%${v}`} />
                      <Tooltip formatter={(v: any, ad: any) => [`%${v}`, ad]} labelFormatter={(etiket: any, satirlar: any) => `${etiket} · ${satirlar?.[0]?.payload?.toplam ?? 0} kayıt`} />
                      <Legend />
                      <Bar dataKey="Katıldı" fill={detayRenkleri.Katıldı} radius={[3, 3, 0, 0]}>
                        <LabelList dataKey="Katıldı" position="top" formatter={(v: any) => v > 0 ? `%${v}` : ''} fontSize={10} fill="#166534" />
                      </Bar>
                      <Bar dataKey="Geç Katıldı" fill={detayRenkleri.Geç} radius={[3, 3, 0, 0]}>
                        <LabelList dataKey="Geç Katıldı" position="top" formatter={(v: any) => v > 0 ? `%${v}` : ''} fontSize={10} fill="#92400e" />
                      </Bar>
                      <Bar dataKey="İzinli" fill={detayRenkleri.İzinli} radius={[3, 3, 0, 0]}>
                        <LabelList dataKey="İzinli" position="top" formatter={(v: any) => v > 0 ? `%${v}` : ''} fontSize={10} fill="#1d4ed8" />
                      </Bar>
                      <Bar dataKey="Katılmadı" fill={detayRenkleri.Katılmadı} radius={[3, 3, 0, 0]}>
                        <LabelList dataKey="Katılmadı" position="top" formatter={(v: any) => v > 0 ? `%${v}` : ''} fontSize={10} fill="#b91c1c" />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )
        )
      )}

      {gruplama === 'ogrenci' && (
        !secilenOgrenciId ? <div className={ui.cardEmpty}>Bir öğrenci seç</div> :
        ogrenciDersVeri.length === 0 ? <div className={ui.cardEmpty}>Bu öğrenci için veri yok</div> : (
          <>
            <p className="text-xs text-muted-foreground mb-3">
              Toplam Ders Sayısı: {ogrenciToplam} — %{ogrenciOzetYuzde('katildi')} Devam, %{ogrenciOzetYuzde('gec')} Geç Katıldı, %{ogrenciOzetYuzde('izinli')} Mazeret, %{ogrenciOzetYuzde('katilmadi')} Katılmadı
            </p>
            <p className="text-xs text-muted-foreground mb-2">Katılım: devam + geç katılma. Tarih detayı için bir sütuna tıkla.</p>
            <div className="overflow-x-auto pb-2">
              <div style={{ minWidth: Math.max(640, ogrenciDersVeri.length * 130) }}>
                <ResponsiveContainer width="100%" height={330}>
                  <BarChart data={ogrenciDersVeri} margin={{ top: 32, right: 16, left: 0, bottom: 36 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="ad" fontSize={12} angle={-18} textAnchor="end" interval={0} height={58} />
                    <YAxis domain={[0, 100]} fontSize={12} tickFormatter={(v: any) => `%${v}`} />
                    <Tooltip
                      formatter={(v: any) => [`%${v}`, 'Katılım oranı']}
                      labelFormatter={(etiket: any, satirlar: any) => {
                        const veri = satirlar?.[0]?.payload
                        return `${etiket} · ${veri?.katilan ?? 0}/${veri?.toplam ?? 0} derse katıldı`
                      }}
                    />
                    <Bar dataKey="Katılım" name="Katılım oranı" fill={barRenk} radius={[5, 5, 0, 0]} cursor="pointer"
                      onClick={(data: any) => setDetayDersId(data.id || '')}>
                      <LabelList dataKey="katilimEtiketi" position="top" fontSize={11} fill="#374151" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <p className="mt-5 mb-2 text-xs font-medium text-muted-foreground">Ders bazında durum sayıları</p>
            <div className="overflow-x-auto pb-2">
              <div style={{ minWidth: Math.max(640, ogrenciDersVeri.length * 150) }}>
                <ResponsiveContainer width="100%" height={340}>
                  <BarChart data={ogrenciDersVeri} margin={{ top: 24, right: 16, left: 0, bottom: 36 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="ad" fontSize={12} angle={-18} textAnchor="end" interval={0} height={58} />
                    <YAxis fontSize={12} allowDecimals={false} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="Devam" fill="#16a34a" radius={[3, 3, 0, 0]} cursor="pointer" onClick={(data: any) => setDetayDersId(data.id || '')}>
                      <LabelList dataKey="Devam" position="top" fontSize={11} fill="#166534" />
                    </Bar>
                    <Bar dataKey="Geç Katıldı" fill="#ca8a04" radius={[3, 3, 0, 0]} cursor="pointer" onClick={(data: any) => setDetayDersId(data.id || '')}>
                      <LabelList dataKey="Geç Katıldı" position="top" fontSize={11} fill="#92400e" />
                    </Bar>
                    <Bar dataKey="Mazeret" fill="#2563eb" radius={[3, 3, 0, 0]} cursor="pointer" onClick={(data: any) => setDetayDersId(data.id || '')}>
                      <LabelList dataKey="Mazeret" position="top" fontSize={11} fill="#1d4ed8" />
                    </Bar>
                    <Bar dataKey="Katılmadı" fill="#dc2626" radius={[3, 3, 0, 0]} cursor="pointer" onClick={(data: any) => setDetayDersId(data.id || '')}>
                      <LabelList dataKey="Katılmadı" position="top" fontSize={11} fill="#b91c1c" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {detayDersId && (() => {
              const dersAdi = ogrenciDersleri.find((d: any) => d.id === detayDersId)?.ad
              const kayitlar = ogrenciKayitlari
                .filter((y: any) => y.ders_id === detayDersId)
                .sort((a: any, b: any) => a.tarih.localeCompare(b.tarih))
              const durumEtiket: Record<string, { ad: string, renk: string }> = {
                katildi: { ad: 'Devam', renk: 'text-green-600' },
                gec: { ad: 'Geç Katıldı', renk: 'text-amber-600' },
                izinli: { ad: 'Mazeret', renk: 'text-blue-600' },
                katilmadi: { ad: 'Katılmadı', renk: 'text-red-600' },
              }
              return (
                <div className="mt-4 border border-border rounded-lg overflow-hidden">
                  <div className="px-4 py-2 bg-muted flex items-center justify-between">
                    <p className="text-sm font-medium text-foreground">{dersAdi} — Tarih Detayı</p>
                    <button onClick={() => setDetayDersId('')} className="text-xs text-muted-foreground hover:text-muted-foreground">Kapat</button>
                  </div>
                  {kayitlar.length === 0 ? (
                    <p className="p-4 text-sm text-muted-foreground">Bu derse ait kayıt yok</p>
                  ) : (
                    <div className="divide-y divide-border">
                      {kayitlar.map((k: any, i: number) => (
                        <div key={i} className="px-4 py-2 flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">{new Date(k.tarih).toLocaleDateString('tr-TR')}</span>
                          <span className={`font-medium ${durumEtiket[k.durum]?.renk}`}>{durumEtiket[k.durum]?.ad}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })()}
          </>
        )
      )}

      {gruplama === 'ders' && (
        !secilenDersId ? <div className={ui.cardEmpty}>Bir ders seç</div> :
        dersTarihleri.length === 0 ? <div className={ui.cardEmpty}>Bu ders için veri yok</div> : (
          <ResponsiveContainer width="100%" height={320}>
            <LineChart data={gorunum === 'ozet' ? dersOzetVeri : dersOgrenciVeri}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="tarih" tickFormatter={tarihFormat} fontSize={12} />
              <YAxis domain={[0, 100]} fontSize={12} />
              <Tooltip labelFormatter={tarihFormat} formatter={(v: any) => `%${v}`} />
              <Legend />
              {gorunum === 'ozet'
                ? <Line type="monotone" dataKey="oran" name="Devam Oranı (%)" stroke={barRenk} strokeWidth={2} dot={{ r: 3 }} />
                : dersOgrenciListesi.map((o: any, i: number) => (
                    <Line key={o.id} type="monotone" dataKey={`${o.kullanicilar?.ad} ${o.kullanicilar?.soyad}`} stroke={cokluRenkler[i % cokluRenkler.length]} strokeWidth={2} dot={{ r: 3 }} connectNulls />
                  ))
              }
            </LineChart>
          </ResponsiveContainer>
        )
      )}
    </div>
  )
}
