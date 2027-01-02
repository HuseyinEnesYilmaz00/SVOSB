'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { toast } from 'sonner'
import { examMatches, resultLabel } from '@/lib/exam-lesson'
import { istanbulDateKey } from '@/lib/responsible-schedule'
import { saveExamGrades } from '@/lib/save-grades'
import { ui } from '@/lib/ui'

type Item = { id: string; ad: string }
type Props = { programId: string; supabase: SupabaseClient }
const blank = { baslik: '', tarih: '', saat: '', konum: '', aciklama: '' }
type Exam = typeof blank & { id: string; ders_id: string }
type Grade = { id: string; sinav_id: string; ogrenci_id: string; puan: number | null }
type Data = { students: Item[]; lessons: Item[]; exams: Exam[]; grades: Grade[] }
const tabs = ['Sınavlar', 'Not Girişi', 'Geçmiş Notlar']
const date = (value: string) => value.split('-').reverse().join('.')

export function NotlarSekmesi({ programId, supabase }: Props) {
  const [classes, setClasses] = useState<Item[]>([])
  const [id, setId] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    supabase.from('siniflar').select('id,ad').eq('program_id', programId)
      .or('arsivlendi.eq.false,arsivlendi.is.null').order('ad').then(({ data, error }) => {
        if (!active) return
        if (error) toast.error('Sınıflar yüklenemedi.')
        setClasses(data || [])
        setId(data?.[0]?.id || '')
      })
    return () => { active = false }
  }, [programId, supabase])
  return <div className="min-w-0 space-y-4">
    <label className="block text-sm">Sınıf
      <select className={ui.select + ' mt-1 block'} value={id} disabled={busy} onChange={e => setId(e.target.value)}>
        {classes.map(c => <option key={c.id} value={c.id}>{c.ad}</option>)}
      </select>
    </label>
    {id && <ClassExams key={id} {...{ id, supabase, programId, busy, setBusy }} />}
  </div>
}

function ClassExams({ id, supabase, programId, busy, setBusy }: Props & {
  id: string; busy: boolean; setBusy: (value: boolean) => void
}) {
  const [data, setData] = useState<Data>()
  const [failed, setFailed] = useState(false)
  const [version, setVersion] = useState(0)
  const [tab, setTab] = useState(0)
  const [selected, setSelected] = useState('')
  const [changes, setChanges] = useState<Record<string,string>>({})
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState<Exam | null>(null)
  const [open, setOpen] = useState(false)
  const [manual, setManual] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      setFailed(false)
      const [subjects, roster] = await Promise.all([
        supabase.from('dersler').select('id,ad').eq('sinif_id', id).order('ad'),
        supabase.from('ogrenciler').select('id,kullanicilar(ad,soyad)').eq('sinif_id', id).eq('aktif', true).order('numara'),
      ])
      if (subjects.error || roster.error) throw new Error()
      const lessons = subjects.data
      const students = roster.data.map(o => {
        const u = Array.isArray(o.kullanicilar) ? o.kullanicilar[0] : o.kullanicilar
        return { id: o.id, ad: u ? u.ad + ' ' + u.soyad : 'İsimsiz öğrenci' }
      })
      const ids = lessons.map(l => l.id)
      const exams: Exam[] = []
      const grades: Grade[] = []
      if (ids.length) {
        const result = await supabase.from('sinavlar').select('*').in('ders_id', ids).order('tarih', { ascending: false })
        if (result.error) throw result.error
        exams.push(...result.data)
        for (let offset = 0; ; offset += 500) {
          const page = await supabase.from('notlar').select('id,sinav_id,ogrenci_id,puan')
            .in('ders_id', ids).not('sinav_id', 'is', null).order('id').range(offset, offset + 499)
          if (page.error) throw page.error
          grades.push(...page.data)
          if (page.data.length < 500) break
        }
      }
      if (active) setData({ lessons, students, exams, grades })
    }
    load().catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [id, supabase, version])

  if (failed) return <button className={ui.btnSecondary} onClick={() => setVersion(v => v + 1)}>Notlar yüklenemedi. Yeniden dene</button>
  if (!data) return <p>Yükleniyor…</p>
  const { lessons, students, exams, grades } = data
  const exam = exams.find(e => e.id === selected)
  const matches = examMatches(form.baslik, lessons)
  const options = matches.length ? matches : lessons
  const lesson = matches.length === 1 ? matches[0] : options.find(l => l.id === manual)
  const name = (e: Exam) => lessons.find(l => l.id === e.ders_id)?.ad.trim()
  const count = (e: Exam) => grades.filter(g => g.sinav_id === e.id).length
  const scores = new Map(grades.map(g => [g.sinav_id + ':' + g.ogrenci_id, g]))
  const columns = lessons.flatMap<{ l: Item; e?: Exam }>(l => {
    const list = exams.filter(e => e.ders_id === l.id)
    return list.length ? list.map(e => ({ l, e })) : [{ l, e: undefined }]
  })
  const today = istanbulDateKey(new Date())

  function choose(value: string) {
    setSelected(value)
    setChanges({})
    setTab(1)
  }

  function show(e: Exam | null) {
    setEditing(e)
    setForm(e ? { baslik: e.baslik, tarih: e.tarih, saat: e.saat || '', konum: e.konum || '', aciklama: e.aciklama || '' } : blank)
    setManual(e?.ders_id || '')
    setOpen(true)
  }

  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    try {
      await action()
      setData(undefined)
      setVersion(v => v + 1)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'İşlem tamamlanamadı. Sayfayı yenileyip tekrar deneyin.')
    } finally { setBusy(false) }
  }

  async function manage(e: Exam, remove: boolean) {
    const { error } = await supabase.rpc('manage_exam', {
      p_exam: e.id, p_from: e.ders_id, p_target: remove ? e.ders_id : lesson?.id,
      p_fields: form, p_count: count(e), p_delete: remove,
    })
    if (error) throw error
    if (remove && selected === e.id) { setSelected(''); setChanges({}) }
    setOpen(false)
    toast.success(remove ? 'Sınav silindi.' : 'Sınav güncellendi.')
  }

  async function save() {
    if (!lesson || !form.baslik.trim() || !form.tarih) throw new Error('Başlık, ders ve tarih gerekli.')
    if (editing) return manage(editing, false)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Tekrar giriş yapın.')
    const kullaniciId = user.id
    const sinavForm = { ...form, baslik: form.baslik.trim() }
    const { data: created, error } = await supabase.from('sinavlar').insert({
      ...sinavForm, ders_id: lesson.id, olusturan_id: user.id, saat: form.saat || null,
      konum: form.konum || null, aciklama: form.aciklama || null,
    }).select('id').single()
    if (error) throw error
    setOpen(false)
    choose(created.id)
    const duyuruIcerik = `${lesson.ad.trim()} dersi için sınav duyurusu:\n\nBaşlık: ${sinavForm.baslik}\nTarih: ${date(sinavForm.tarih)}${sinavForm.saat ? '\nSaat: ' + sinavForm.saat : ''}${sinavForm.konum ? '\nKonum: ' + sinavForm.konum : ''}${sinavForm.aciklama ? '\n\nAçıklama: ' + sinavForm.aciklama : ''}`

    const { error: announcementError } = await supabase.from('duyurular').insert({
      program_id: programId,
      baslik: `Sınav Duyurusu: ${sinavForm.baslik}`,
      icerik: duyuruIcerik,
      yayinlayan_id: kullaniciId
    })

    if (announcementError) toast.error('Sınav kaydedildi ancak duyuru gönderilemedi.')
    else toast.success('Sınav eklendi ve duyuruldu.')
  }

  return <fieldset disabled={busy} className="min-w-0 space-y-4">
    <div className="flex flex-wrap gap-2">
      {tabs.map((label, i) => <button key={label} className={tab === i ? 'glass-btn-primary' : 'glass-btn-secondary'}
        onClick={() => setTab(i)}>{label}</button>)}
    </div>
    <div className={ui.card + ' min-w-0 overflow-hidden'}>
      {tab === 0 && <>
        <div className={ui.cardHeader}>
          <h2 className={ui.cardTitle}>Sınavlar</h2>
          <button className="glass-btn-primary" onClick={() => show(null)}>+ Sınav Ekle</button>
        </div>
        {!exams.length && <p className={ui.cardEmpty}>Henüz sınav eklenmemiş</p>}
        <div className={ui.cardBody}>{exams.map(e => <div key={e.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="min-w-0 break-words">
            <p className="font-semibold">{e.baslik}</p>
            <p className="text-sm text-muted-foreground">{name(e)} · {date(e.tarih)} {e.saat} · {count(e)} not</p>
            {e.konum && <p className="text-sm">{e.konum}</p>}
            {e.aciklama && <p className="text-sm text-muted-foreground">{e.aciklama}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <button className={ui.btnSecondary} onClick={() => choose(e.id)}>Notları düzenle</button>
            <button onClick={() => show(e)}>Düzenle</button>
            <button className="text-destructive" onClick={() => {
              if (confirm(name(e) + ' · ' + e.baslik + ' (' + date(e.tarih) + ') sınavı ve bağlı ' + count(e) + ' not kalıcı olarak silinecek. Devam edilsin mi?')) void run(() => manage(e, true))
            }}>Sınavı sil</button>
          </div>
        </div>)}</div>
      </>}
      {tab === 1 && <>
        <div className={ui.cardHeader}>
          <select aria-label="Sınav seç" className={ui.select + ' min-w-0 max-w-full'} value={selected} onChange={e => choose(e.target.value)}>
            <option value="">Sınav seçin</option>
            {exams.map(e => <option key={e.id} value={e.id}>{name(e)} · {e.baslik} · {date(e.tarih)}</option>)}
          </select>
          <button disabled={!exam || !Object.keys(changes).length} className="glass-btn-primary" onClick={() => exam && run(async () => {
            if (Object.values(changes).some(v => v === '')) throw new Error('Boş alanları doldurun veya kayıtlı notu silmek için “Notu sil”i kullanın.')
            await saveExamGrades(supabase, exam.ders_id, exam, changes)
            setChanges({})
            toast.success('Notlar kaydedildi.')
          })}>Kaydet</button>
        </div>
        {exam && <div className={ui.cardBody}>{students.map(o => {
          const grade = scores.get(exam.id + ':' + o.id)
          return <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
            <span>{o.ad}</span>
            <div className="flex items-center gap-3">
              {grade && <button className="text-destructive" onClick={() => {
                if (confirm(o.ad + ' · ' + exam.baslik + ' (' + date(exam.tarih) + ') için ' + grade.puan + ' puan silinsin mi?')) void run(async () => {
                  const { error } = await supabase.from('notlar').delete().eq('id', grade.id).eq('sinav_id', exam.id)
                    .eq('ogrenci_id', o.id).select('id').single()
                  if (error) throw error
                  setChanges(prev => { const next = { ...prev }; delete next[o.id]; return next })
                  toast.success('Not silindi.')
                })
              }}>Notu sil</button>}
              <input type="number" aria-label={o.ad} min="0" max="100" placeholder="—" className={ui.select + ' w-20 text-center'}
                value={changes[o.id] ?? grade?.puan ?? ''} onChange={e => {
                  const value = e.target.value
                  setChanges(prev => {
                    const next = { ...prev }
                    if (value === String(grade?.puan ?? '')) delete next[o.id]
                    else next[o.id] = value
                    return next
                  })
                }} />
            </div>
          </div>
        })}</div>}
      </>}
      {tab === 2 && <>
        <div className={ui.cardHeader}><h2 className={ui.cardTitle}>Geçmiş Notlar</h2>
          <span className="text-xs text-muted-foreground">{students.length} öğrenci · {lessons.length} ders</span>
        </div>
        <div className="max-h-[65vh] overflow-auto">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead className="sticky top-0 z-20"><tr>
              <th className="sticky left-0 z-10 min-w-32 border-b border-r bg-card p-3 text-left">Öğrenci</th>
              {columns.map(({ l, e }) => <th key={e?.id || l.id} className="min-w-36 border-b bg-muted p-3 text-center">
                {l.ad}
                {e && <span className="block text-xs font-normal text-muted-foreground">
                  {e.baslik !== l.ad.trim() && <span className="block">{e.baslik}</span>}{date(e.tarih)}
                </span>}
              </th>)}
            </tr></thead>
            <tbody>{students.map(o => <tr key={o.id} className="hover:bg-muted/40">
              <th scope="row" className="sticky left-0 border-b border-r bg-card p-3 text-left font-medium">{o.ad}</th>
              {columns.map(({ l, e }) => {
                const score = e && scores.get(e.id + ':' + o.id)?.puan
                return <td key={e?.id || l.id} className="border-b p-3 text-center">
                  <span className={score != null ? 'font-semibold tabular-nums text-primary' : 'text-xs text-muted-foreground'}>
                    {resultLabel(score, e?.tarih, today)}
                  </span>
                </td>
              })}
            </tr>)}</tbody>
          </table>
        </div>
      </>}
    </div>
    {open && <div className={ui.modalOverlay}>
      <div role="dialog" aria-modal="true" aria-label="Sınav" className={ui.modalCard + ' max-h-[90dvh] overflow-y-auto'}>
        <div className={ui.modalHeader}><h2 className={ui.modalTitle}>{editing ? 'Sınavı düzenle' : 'Sınav Ekle'}</h2></div>
        <div className={ui.modalBody}>
          <label className="block text-sm">Başlık
            <input className={ui.select + ' w-full'} placeholder="Örn. Meal 1. sınav" value={form.baslik}
              onChange={e => setForm({ ...form, baslik: e.target.value })} />
          </label>
          {matches.length === 1 ? <p className="rounded-lg bg-muted p-3 text-sm">Ders · <strong>{lesson?.ad}</strong></p> :
            <label className="block text-sm">Ders
              <select className={ui.select + ' w-full'} value={lesson?.id || ''} onChange={e => setManual(e.target.value)}>
                <option value="">Ders seçin</option>
                {options.map(l => <option key={l.id} value={l.id}>{l.ad}</option>)}
              </select>
            </label>}
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm">Tarih<input type="date" className={ui.select + ' w-full'} value={form.tarih} onChange={e => setForm({ ...form, tarih: e.target.value })} /></label>
            <label className="text-sm">Saat<input type="time" className={ui.select + ' w-full'} value={form.saat} onChange={e => setForm({ ...form, saat: e.target.value })} /></label>
          </div>
          <label className="block text-sm">Konum<input className={ui.select + ' w-full'} value={form.konum} onChange={e => setForm({ ...form, konum: e.target.value })} /></label>
          <label className="block text-sm">Açıklama<textarea className={ui.select + ' w-full'} value={form.aciklama} onChange={e => setForm({ ...form, aciklama: e.target.value })} /></label>
          {editing && <p className="text-sm text-muted-foreground">Önceki duyuru değişmez. Yeni duyuru gönderilmez.</p>}
          {editing && lesson && editing.ders_id !== lesson.id && <p className="text-sm font-semibold">{count(editing)} not {lesson.ad} dersine taşınacak.</p>}
        </div>
        <div className={ui.modalFooter}>
          <button className={ui.btnSecondary} onClick={() => setOpen(false)}>İptal</button>
          <button className="glass-btn-primary flex-1" disabled={!lesson || !form.baslik.trim() || !form.tarih}
            onClick={() => run(save)}>{busy ? 'Kaydediliyor…' : editing ? 'Değişiklikleri kaydet' : 'Ekle ve Duyur'}</button>
        </div>
      </div>
    </div>}
  </fieldset>
}
