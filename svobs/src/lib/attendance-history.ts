import type { ScheduleCancellation, ScheduleLesson } from '../components/student/weekly-schedule'
import { istanbulDateKey } from './responsible-schedule'

type Entry = { id: string; tarih: string; durum: string }

export function attendanceHistory(lesson: ScheduleLesson, records: Entry[], sessions: ScheduleCancellation[], alerts: { ders_id: string; tarih: string }[], now: Date) {
  const today = istanbulDateKey(now)
  const relevant = sessions.filter(s => s.ders_id === lesson.id)
  const cancelled = new Set(relevant.filter(s => s.durum === 'iptal').map(s => s.tarih))
  const rows = records.filter(r => r.tarih <= today && !cancelled.has(r.tarih))
  const recorded = new Set(rows.map(r => r.tarih))
  // Today's timetable cannot establish which sessions happened in earlier weeks.
  const dates = new Set(alerts.filter(a => a.ders_id === lesson.id).map(a => a.tarih))
  for (const tarih of dates) {
    if (recorded.has(tarih) || cancelled.has(tarih) || tarih > today) continue
    rows.push({ id: lesson.id + ':' + tarih, tarih, durum: 'girilmedi' })
  }
  return rows.sort((a, b) => b.tarih.localeCompare(a.tarih))
}
