'use client'

import { useEffect, useState } from 'react'
import { CalendarCheck, ClipboardList, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { LessonReadingEditor } from '@/components/student/lesson-reading-editor'
import { type ScheduleLesson } from '@/components/student/weekly-schedule'
import { defaultResponsibleDate, istanbulDateKey, responsibleDateLabel, responsibleDates, type ResponsibleDate, type ResponsibleSession } from '@/lib/responsible-schedule'
import type { createClient } from '@/lib/supabase'

type Client = ReturnType<typeof createClient>
type Assignment = { ders_id: string; dersler: Omit<ScheduleLesson, 'id'> | null }
type Student = { id: string; numara: number; kullanici_id: string; name: string }
type Attendance = { id: string; ogrenci_id: string; durum: string }
type Action = 'yoklama' | 'okuma' | 'iptal' | 'telafi'
const panel = 'space-y-4 rounded-2xl border border-primary/15 bg-primary/[0.025] p-4 sm:p-5'
const input = 'min-h-11 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm'
const primary = 'min-h-11 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50'
const secondary = 'min-h-11 rounded-xl border border-border bg-background px-4 py-2 text-sm font-medium disabled:opacity-50'

export function SorumlulukPaneli({ dersler, supabase }: { dersler: Assignment[]; supabase: Client }) {
  const [lessonId, setLessonId] = useState(dersler[0]?.ders_id)
  const assignment = dersler.find(row => row.ders_id === lessonId) || dersler[0]
  return <div className="space-y-5">
    <header className="rounded-3xl border border-primary/10 bg-card p-5 sm:p-6">
      <p className="mb-2 flex items-center gap-2 text-xs font-semibold text-primary"><ClipboardList className="size-4" />SORUMLU ALANI</p>
      <h1 className="text-2xl font-semibold tracking-tight">Sorumluluklarım</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Dersinin yoklamasını, okuma planını ve program değişikliklerini buradan yönet.</p>
      {dersler.length > 1 && <div aria-label="Sorumlu olduğun dersler" className="mt-4 flex flex-wrap gap-2">{dersler.map(row => <button key={row.ders_id} type="button" aria-pressed={assignment?.ders_id === row.ders_id} onClick={() => setLessonId(row.ders_id)} className={`${secondary} ${assignment?.ders_id === row.ders_id ? 'border-primary bg-primary/10 text-primary' : ''}`}>{row.dersler?.ad}</button>)}</div>}
    </header>
    {assignment?.dersler ? <ResponsibleLesson key={assignment.ders_id} lesson={{ ...assignment.dersler, id: assignment.ders_id }} supabase={supabase} /> : <p className={panel}>Henüz sorumlu olduğun bir ders yok.</p>}
  </div>
}

function ResponsibleLesson({ lesson, supabase }: { lesson: ScheduleLesson; supabase: Client }) {
  const [sessions, setSessions] = useState<ResponsibleSession[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [selectedDate, setSelectedDate] = useState('')
  const [action, setAction] = useState<Action | ''>('')
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(timer) }, [])
  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [sessionResult, lessonResult] = await Promise.all([
          supabase.from('ders_oturumlari').select('ders_id,tarih,durum,gerceklesen_saat,iptal_gerekce').eq('ders_id', lesson.id),
          supabase.from('dersler').select('sinif_id').eq('id', lesson.id).single(),
        ])
        if (sessionResult.error || lessonResult.error || !lessonResult.data) throw new Error('Ders yüklenemedi')
        const studentResult = await supabase.from('ogrenciler').select('id,numara,kullanici_id').eq('sinif_id', lessonResult.data.sinif_id).eq('aktif', true).order('numara')
        if (studentResult.error) throw studentResult.error
        const students = (studentResult.data || []) as Omit<Student, 'name'>[]
        const names = students.length ? await supabase.from('kullanicilar').select('id,ad,soyad').in('id', students.map(row => row.kullanici_id)) : { data: [], error: null }
        if (names.error) throw names.error
        if (!active) return
        setSessions((sessionResult.data || []) as ResponsibleSession[])
        setStudents(students.map(student => { const user = names.data?.find((row: { id: string; ad: string; soyad: string }) => row.id === student.kullanici_id); return { ...student, name: user ? `${user.ad} ${user.soyad}` : `${student.numara || ''} numaralı öğrenci` } }))
      } catch { if (active) setError(true) }
      finally { if (active) setLoading(false) }
    }
    void load()
    return () => { active = false }
  }, [lesson.id, supabase, attempt])
  if (loading) return <p role="status" className={panel}>Ders günleri yükleniyor…</p>
  if (error) return <div role="alert" className={panel}><p>Sorumluluk bilgileri yüklenemedi.</p><button type="button" className={secondary} onClick={() => { setLoading(true); setError(false); setAttempt(value => value + 1) }}>Tekrar dene</button></div>
  const dates = responsibleDates(lesson, sessions, now)
  const selected = dates.find(row => row.tarih === selectedDate) || defaultResponsibleDate(dates, now)
  const currentAction = action || (selected?.attendanceOpen ? 'yoklama' : 'okuma')
  function sessionSaved(row: ResponsibleSession) { setSessions(rows => [...rows, row]); setSelectedDate(row.tarih); setAction(row.durum === 'iptal' ? 'iptal' : 'okuma') }
  return <div className="space-y-4">
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2 font-semibold"><CalendarCheck className="size-4 text-primary" />{lesson.ad}</h2><button type="button" onClick={() => setAction(currentAction === 'telafi' ? '' : 'telafi')} aria-expanded={currentAction === 'telafi'} className={`${secondary} inline-flex items-center gap-2`}><Plus className="size-4" />Telafi ekle</button></div>
      {selected ? <><label className="block space-y-2"><span className="text-xs font-medium">Ders oturumu</span><select aria-label="Ders oturumu" value={selected.tarih} onChange={e => { setSelectedDate(e.target.value); setAction('') }} className={input}>{dates.map(row => <option key={row.tarih} value={row.tarih}>{responsibleDateLabel(row)}{row.cancelled ? ' — İptal' : row.makeup ? ' — Telafi' : row.attendanceOpen ? ' — Yoklama açık' : ''}</option>)}</select></label>
      <p className="text-xs leading-relaxed text-muted-foreground">Yalnızca ders günleri ve telafiler listelenir. Önümüzdeki sekiz haftayı ve eklenen telafileri buradan planlayabilirsin.</p><span className={`inline-block rounded-full px-3 py-1.5 text-xs ${selected.cancelled ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'}`}>{selected.cancelled ? 'Ders iptal edildi' : selected.attendanceOpen ? 'Yoklama açık' : selected.startsAt > now.getTime() ? 'Yaklaşan ders' : 'Yoklama süresi doldu'}</span></> : <p className="text-sm text-muted-foreground">Önümüzdeki sekiz haftada planlanmış ders yok. Gerekirse telafi ekleyebilirsin.</p>}
    </section>
    {currentAction === 'telafi' ? <SessionForm key={`telafi-${lesson.id}`} lesson={lesson} supabase={supabase} onSaved={sessionSaved} /> : selected && <>
      <div aria-label="Sorumlu işlemleri" className="grid grid-cols-3 gap-1 rounded-2xl border border-border bg-card p-1">{([{ id: 'yoklama', label: 'Yoklama' }, { id: 'okuma', label: 'Okuma planı' }, { id: 'iptal', label: 'Ders iptali' }] as const).map(item => <button type="button" key={item.id} aria-pressed={currentAction === item.id} onClick={() => setAction(item.id)} className={`min-h-11 rounded-xl px-2 text-xs font-medium sm:text-sm ${currentAction === item.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>{item.label}</button>)}</div>
      {currentAction === 'yoklama' && <AttendancePanel key={`${lesson.id}-${selected.tarih}`} lesson={lesson} date={selected} students={students} supabase={supabase} />}
      {currentAction === 'okuma' && <LessonReadingEditor key={`${lesson.id}-${selected.tarih}`} lesson={lesson} sessionDate={selected.tarih} supabase={supabase} />}
      {currentAction === 'iptal' && (selected.cancelled ? <div className={panel}><h3 className="font-semibold">Bu ders iptal edildi</h3><p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{sessions.find(row => row.tarih === selected.tarih && row.durum === 'iptal')?.iptal_gerekce || 'İptal bilgisi kaydedildi.'}</p></div> : <SessionForm key={`iptal-${lesson.id}-${selected.tarih}`} lesson={lesson} selected={selected} supabase={supabase} onSaved={sessionSaved} />)}
    </>}
  </div>
}

const statuses = [
  { value: 'katildi', label: 'Katıldı', tone: 'bg-primary/12 text-primary border-primary/20' },
  { value: 'katilmadi', label: 'Katılmadı', tone: 'bg-destructive/12 text-destructive border-destructive/25' },
  { value: 'gec', label: 'Geç', tone: 'bg-accent/25 text-accent-foreground border-accent/40' },
  { value: 'izinli', label: 'İzinli', tone: 'bg-muted text-muted-foreground border-border' },
]
function AttendancePanel({ lesson, date, students, supabase }: { lesson: ScheduleLesson; date: ResponsibleDate; students: Student[]; supabase: Client }) {
  const [existing, setExisting] = useState<Attendance[]>([])
  const [values, setValues] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    async function load() { try {
      const result = await supabase.from('yoklamalar').select('id,ogrenci_id,durum').eq('ders_id', lesson.id).eq('tarih', date.tarih)
      if (result.error) throw result.error
      if (!active) return
      const rows = (result.data || []) as Attendance[]
      setExisting(rows); setValues(Object.fromEntries(rows.map(row => [row.ogrenci_id, row.durum])))
    } catch { if (active) setError(true) } finally { if (active) setLoading(false) } }
    void load(); return () => { active = false }
  }, [lesson.id, date.tarih, supabase, attempt])
  async function save() {
    if (busy || loading || error || !date.attendanceOpen) return
    setBusy(true)
    try {
      const result = await supabase.from('yoklamalar').select('id,ogrenci_id,durum').eq('ders_id', lesson.id).eq('tarih', date.tarih)
      if (result.error) throw result.error
      const saved = new Set((result.data || []).map((row: Attendance) => row.ogrenci_id))
      const rows = students.filter(row => values[row.id] && !saved.has(row.id)).map(row => ({ ogrenci_id: row.id, ders_id: lesson.id, tarih: date.tarih, durum: values[row.id] }))
      if (rows.length) { const write = await supabase.from('yoklamalar').insert(rows); if (write.error) throw write.error }
      const refreshed = await supabase.from('yoklamalar').select('id,ogrenci_id,durum').eq('ders_id', lesson.id).eq('tarih', date.tarih)
      if (refreshed.error) throw refreshed.error
      const attendance = (refreshed.data || []) as Attendance[]
      setExisting(attendance); setValues(Object.fromEntries(attendance.map(row => [row.ogrenci_id, row.durum])))
      toast.success(rows.length ? 'Yoklama kaydedildi.' : 'Mevcut kayıtlar korundu.')
    } catch { toast.error('Yoklama kaydedilemedi. Lütfen tekrar dene.') } finally { setBusy(false) }
  }
  const savedIds = new Set(existing.map(row => row.ogrenci_id))
  const pending = students.filter(row => values[row.id] && !savedIds.has(row.id)).length
  return <section aria-label="Ders yoklaması" className={panel}>
    <h3 className="flex items-center gap-2 text-sm font-semibold"><ClipboardList className="size-4 text-primary" />Yoklama — {lesson.ad}</h3><p className="text-xs text-muted-foreground">{responsibleDateLabel(date)}</p>
    {!date.attendanceOpen && <p className="rounded-xl bg-muted p-3 text-xs leading-relaxed text-muted-foreground">{date.cancelled ? 'İptal edilen ders için yoklama alınmaz.' : 'Yoklama ders saatinde açılır ve 24 saat sonra kapanır.'}</p>}
    {loading ? <p role="status" className="text-sm">Yoklama yükleniyor…</p> : error ? <div role="alert"><p className="text-sm">Yoklama yüklenemedi.</p><button type="button" className={secondary} onClick={() => { setLoading(true); setError(false); setAttempt(value => value + 1) }}>Tekrar dene</button></div> : <>
      <p className="text-xs text-muted-foreground">{existing.length}/{students.length} öğrenci kaydedildi. Kaydedilmiş yoklamaları yalnızca admin değiştirebilir.</p>
      <div className="space-y-3">{students.map(student => <div key={student.id} className="rounded-xl border border-border bg-background p-3"><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{student.name}</p>{savedIds.has(student.id) && <span className="text-[11px] text-muted-foreground">Kaydedildi</span>}</div><div aria-label={`${student.name} yoklaması`} className="grid grid-cols-2 gap-2 sm:grid-cols-4">{statuses.map(status => <button type="button" key={status.value} aria-pressed={values[student.id] === status.value} disabled={busy || !date.attendanceOpen || savedIds.has(student.id)} onClick={() => setValues(rows => ({ ...rows, [student.id]: status.value }))} className={`min-h-11 rounded-xl border px-2 text-xs disabled:cursor-default ${values[student.id] === status.value ? `${status.tone} font-semibold` : 'border-border text-muted-foreground disabled:opacity-50'}`}>{status.label}</button>)}</div></div>)}</div>
      {!students.length && <p className="text-sm text-muted-foreground">Bu sınıfta aktif öğrenci bulunmuyor.</p>}<button type="button" onClick={() => void save()} disabled={busy || !date.attendanceOpen || !pending} className={primary}>{busy ? 'Kaydediliyor…' : 'Yoklamayı kaydet'}</button>
    </>}
  </section>
}

function SessionForm({ lesson, selected, supabase, onSaved }: { lesson: ScheduleLesson; selected?: ResponsibleDate; supabase: Client; onSaved: (row: ResponsibleSession) => void }) {
  const [date, setDate] = useState(() => istanbulDateKey(new Date()))
  const [time, setTime] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const cancellation = !!selected
  async function save() {
    if (busy) return
    if (cancellation ? !reason.trim() : !date || !time) { toast.error(cancellation ? 'İptal gerekçesini yaz.' : 'Telafi gününü ve saatini seç.'); return }
    if (!cancellation && date < istanbulDateKey(new Date())) { toast.error('Telafi için bugün veya ileri bir tarih seç.'); return }
    setBusy(true)
    try {
      const tarih = selected?.tarih || date
      const result = await supabase.from('ders_oturumlari').select('durum').eq('ders_id', lesson.id).eq('tarih', tarih)
      if (result.error) throw result.error
      if ((result.data || []).some((row: { durum: string }) => cancellation ? row.durum === 'iptal' : true)) { toast.error('Bu tarihte oturum kaydı var. Değişiklik için admin ile görüş.'); return }
      const row = { ders_id: lesson.id, tarih, durum: cancellation ? 'iptal' : 'ek_ders', gerceklesen_saat: cancellation ? null : time, iptal_gerekce: cancellation ? reason.trim() : null }
      const write = await supabase.from('ders_oturumlari').insert(row)
      if (write.error) throw write.error
      onSaved(row); toast.success(cancellation ? 'Ders iptali kaydedildi.' : 'Telafi dersi eklendi.')
    } catch { toast.error('Program değişikliği kaydedilemedi. Lütfen tekrar dene.') } finally { setBusy(false) }
  }
  return <section aria-label={cancellation ? 'Ders iptali' : 'Telafi ekle'} className={panel}>
    <h3 className="text-sm font-semibold">{cancellation ? 'Dersi iptal et' : 'Yeni telafi dersi'}</h3>
    {selected ? <p className="text-sm text-muted-foreground">{responsibleDateLabel(selected)}</p> : <><p className="text-xs leading-relaxed text-muted-foreground">Telafi için yeni bir gün ve saat seç. Eklediğin ders, oturum listesinde ve öğrencilerin programında görünecek.</p><div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-xs font-medium">Telafi tarihi<input type="date" min={istanbulDateKey(new Date())} value={date} disabled={busy} onChange={e => setDate(e.target.value)} className={input} /></label><label className="space-y-1 text-xs font-medium">Telafi saati<input type="time" value={time} disabled={busy} onChange={e => setTime(e.target.value)} className={input} /></label></div></>}
    {cancellation && <label className="block space-y-1 text-xs font-medium">İptal gerekçesi<textarea value={reason} maxLength={2000} disabled={busy} onChange={e => setReason(e.target.value)} rows={3} className={input} placeholder="Ders neden iptal ediliyor?" /></label>}
    <button type="button" disabled={busy} onClick={() => void save()} className={cancellation ? `${primary} bg-destructive text-destructive-foreground` : primary}>{busy ? 'Kaydediliyor…' : cancellation ? 'İptali kaydet' : 'Telafi dersini ekle'}</button>
  </section>
}
