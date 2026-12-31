import { dateKey, lessonsForDate, type ScheduleCancellation, type ScheduleLesson } from '../components/student/weekly-schedule'

export type ResponsibleSession = ScheduleCancellation & { iptal_gerekce?: string | null }
export type ResponsibleDate = { tarih: string; saat: string | null; cancelled: boolean; makeup: boolean; attendanceOpen: boolean; startsAt: number }

export function istanbulDateKey(now: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

export function responsibleDates(lesson: ScheduleLesson, sessions: ResponsibleSession[], now: Date) {
  const todayKey = istanbulDateKey(now)
  const today = new Date(`${todayKey}T12:00:00`)
  const dates: ResponsibleDate[] = []
  // Yesterday can still have an open attendance window; the next eight weeks
  // include even monthly lessons, without offering unrelated calendar days.
  const candidates = new Set<string>()
  for (let offset = -1; offset <= 56; offset++) {
    candidates.add(dateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset)))
  }
  const yesterday = dateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1))
  for (const session of sessions) {
    if (session.ders_id === lesson.id && session.tarih >= yesterday) candidates.add(session.tarih)
  }
  for (const tarih of [...candidates].sort()) {
    const day = new Date(`${tarih}T12:00:00`)
    const ownSessions = sessions.filter(row => row.ders_id === lesson.id && row.tarih === tarih)
    const occurrence = lessonsForDate([lesson], day, ownSessions)[0]
    const cancellation = ownSessions.find(row => row.durum === 'iptal')
    if (!occurrence && !cancellation) continue
    const saat = ownSessions.find(row => row.durum === 'ek_ders')?.gerceklesen_saat || occurrence?.saat || lesson.saat
    const startsAt = saat ? new Date(`${tarih}T${saat.slice(0, 5)}:00+03:00`).getTime() : NaN
    dates.push({ tarih, saat, startsAt, cancelled: !!cancellation, makeup: ownSessions.some(row => row.durum === 'ek_ders'), attendanceOpen: !cancellation && now.getTime() >= startsAt && now.getTime() <= startsAt + 86400000 })
  }
  return dates
}

export function defaultResponsibleDate(dates: ResponsibleDate[], now: Date) {
  return dates.find(row => row.attendanceOpen) || dates.find(row => !row.cancelled && row.startsAt >= now.getTime()) || dates.find(row => !row.cancelled) || dates[0]
}

export function responsibleDateLabel(date: Pick<ResponsibleDate, 'tarih' | 'saat'>) {
  return `${new Date(`${date.tarih}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' })}${date.saat ? ` · ${date.saat.slice(0, 5)}` : ''}`
}
