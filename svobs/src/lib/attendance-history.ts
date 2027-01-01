import { dateKey, lessonsForDate, type ScheduleCancellation, type ScheduleLesson } from '../components/student/weekly-schedule'
import { istanbulDateKey } from './responsible-schedule'

type Entry = { id: string; tarih: string; durum: string }

export function attendanceHistory(lesson: ScheduleLesson, records: Entry[], sessions: ScheduleCancellation[], fallbackStart: string | undefined, now: Date) {
  const today = istanbulDateKey(now)
  const relevant = sessions.filter(s => s.ders_id === lesson.id)
  const cancelled = new Set(relevant.filter(s => s.durum === 'iptal').map(s => s.tarih))
  const rows = records.filter(r => r.tarih <= today && !cancelled.has(r.tarih))
  const recorded = new Set(rows.map(r => r.tarih))
  const start = lesson.baslangic_tarihi || fallbackStart
  const dates = new Set(relevant.filter(s => s.durum === 'ek_ders').map(s => s.tarih))
  if (start) {
    const end = lesson.bitis_tarihi && lesson.bitis_tarihi < today ? lesson.bitis_tarihi : today
    for (const day = new Date(start.slice(0, 10) + 'T12:00:00'); dateKey(day) <= end; day.setDate(day.getDate() + 1)) {
      dates.add(dateKey(day))
    }
  }
  for (const tarih of dates) {
    if (recorded.has(tarih) || cancelled.has(tarih) || tarih > today) continue
    const [slot] = lessonsForDate([lesson], new Date(tarih + 'T12:00:00'), relevant)
    if (!slot || (tarih === today && !(Date.parse(tarih + 'T' + (slot.saat || '23:59').slice(0, 5) + ':00+03:00') <= now.getTime()))) continue
    rows.push({ id: lesson.id + ':' + tarih, tarih, durum: 'girilmedi' })
  }
  return rows.sort((a, b) => b.tarih.localeCompare(a.tarih))
}
