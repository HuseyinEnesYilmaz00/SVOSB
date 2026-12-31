'use client'

import { useEffect, useId, useState } from 'react'
import { BookOpen } from 'lucide-react'
import { toast } from 'sonner'
import type { createClient } from '@/lib/supabase'
import { dateKey, lessonsForDate, type ScheduleLesson } from './weekly-schedule'

export type LessonReading = { ders_id: string; tarih: string; icerik: string }

type Props = { lesson: ScheduleLesson; supabase: ReturnType<typeof createClient>; sessionDate?: string }

function nextLessonDate(lesson: ScheduleLesson) {
  const today = new Date()
  for (let offset = 0; offset < 60; offset++) {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset)
    if (lessonsForDate([lesson], date).length) return dateKey(date)
  }
  return dateKey(today)
}

// Mount with key={lesson.id} so changing lessons cannot reuse another lesson's draft.
export function LessonReadingEditor({ lesson, supabase, sessionDate }: Props) {
  const id = useId()
  const [chosenDate, setDate] = useState(() => nextLessonDate(lesson))
  const date = sessionDate || chosenDate
  const [text, setText] = useState('')
  const [saved, setSaved] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const result = await supabase.from('ders_okumalari').select('icerik').eq('ders_id', lesson.id).eq('tarih', date).maybeSingle()
        if (!active) return
        if (result.error) throw result.error
        setText(result.data?.icerik || '')
        setSaved(!!result.data)
      } catch { if (active) setError(true) }
      finally { if (active) setLoading(false) }
    }
    void load()
    return () => { active = false }
  }, [lesson.id, date, supabase, attempt])

  async function save(remove = false) {
    if (busy || loading || error || !date) return
    const content = text.trim()
    if (!remove && !content) { toast.error('Okunacak cüzü, sayfaları veya kitabı yaz.'); return }
    setBusy(true)
    try {
      const result = remove
        ? await supabase.from('ders_okumalari').delete().eq('ders_id', lesson.id).eq('tarih', date).select('ders_id')
        : await supabase.from('ders_okumalari').upsert({ ders_id: lesson.id, tarih: date, icerik: content }, { onConflict: 'ders_id,tarih' }).select('ders_id')
      if (result.error || !result.data?.length) throw result.error || new Error('Kayıt değişmedi')
      setSaved(!remove)
      setText(remove ? '' : content)
      toast.success(remove ? 'Okuma bilgisi kaldırıldı.' : 'Okuma bilgisi kaydedildi.')
    } catch { toast.error('Okuma bilgisi kaydedilemedi. Lütfen tekrar dene.') }
    finally { setBusy(false) }
  }

  return <section aria-label={`${lesson.ad} okuma planı`} className="space-y-3 rounded-2xl border border-primary/15 bg-primary/[0.025] p-4 sm:p-5">
    <div className="flex items-center gap-2 text-sm font-semibold"><BookOpen className="size-4 text-primary" />Derse hazırlık — {lesson.ad}</div>
    <p className="text-xs leading-relaxed text-muted-foreground">Bu tarihteki dersten önce okunacak cüzü, sayfaları veya kitabı yaz. Öğrenciler ders programında görecek.</p>
    {!sessionDate && <div className="space-y-1">
      <label htmlFor={`${id}-date`} className="text-xs font-medium">Ders tarihi</label>
      <input id={`${id}-date`} type="date" value={date} disabled={busy} onChange={e => { if (e.target.value) { setDate(e.target.value); setLoading(true); setText(''); setSaved(false); setError(false) } }} className="block min-h-11 max-w-full rounded-xl border border-input bg-background px-3 text-sm" />
    </div>}
    {loading ? <p role="status" className="text-xs text-muted-foreground">Okuma bilgisi yükleniyor…</p> : error ? <div role="alert" className="text-sm"><p>Okuma bilgisi yüklenemedi.</p><button type="button" onClick={() => { setLoading(true); setError(false); setAttempt(value => value + 1) }} className="min-h-11 text-primary">Tekrar dene</button></div> : <>
      <div className="space-y-1">
        <label htmlFor={`${id}-text`} className="text-xs font-medium">Ne okunacak?</label>
        <textarea id={`${id}-text`} value={text} maxLength={2000} rows={3} disabled={busy} onChange={e => setText(e.target.value)} placeholder="Örn. 15. cüz / Siyer kitabı, 120–145. sayfalar / Bu ayın kitabı: …" className="block w-full resize-y rounded-xl border border-input bg-background p-3 text-sm" />
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void save()} disabled={busy || !text.trim()} className="min-h-11 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50">{busy ? 'Kaydediliyor…' : 'Okuma bilgisini kaydet'}</button>
        {saved && <button type="button" onClick={() => void save(true)} disabled={busy} className="min-h-11 rounded-xl border border-border px-4 text-sm text-destructive disabled:opacity-50">Okuma bilgisini kaldır</button>}
      </div>
    </>}
  </section>
}
