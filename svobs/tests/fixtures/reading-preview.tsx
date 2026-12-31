import { createRoot } from 'react-dom/client'
import { LessonReadingEditor } from '../../src/components/student/lesson-reading-editor'
import { WeeklySchedule } from '../../src/components/student/weekly-schedule'

const lesson = { id: 'meal', ad: 'Meal', gun: 'Cuma', saat: '19:30' }
const rows = new Map([['meal:2026-11-06', '15. cüz'], ['siyer:2026-11-06', '120–145. sayfalar']])
const supabase = {
  from() {
    let action = 'read'
    const filters: Record<string, string> = {}
    let payload: { ders_id: string; tarih: string; icerik: string }
    const query = {
      select() { return query },
      eq(key: string, value: string) { filters[key] = value; return query },
      upsert(value: typeof payload) { action = 'save'; payload = value; return query },
      delete() { action = 'delete'; return query },
      maybeSingle() { return query },
      then(resolve: (value: unknown) => unknown) {
        const key = `${filters.ders_id}:${filters.tarih}`
        const run = () => {
          if (action === 'save') rows.set(`${payload.ders_id}:${payload.tarih}`, payload.icerik)
          if (action === 'delete') rows.delete(key)
          const data = action === 'read' ? rows.has(key) ? { icerik: rows.get(key) } : null : [{ ders_id: payload?.ders_id || filters.ders_id }]
          return resolve({ data, error: null })
        }
        return new Promise(done => setTimeout(() => done(run()), filters.tarih === '2026-11-07' ? 180 : 5))
      },
    }
    return query
  },
}
createRoot(document.getElementById('root')!).render(<main className="mx-auto max-w-2xl space-y-5 p-3">
  <WeeklySchedule lessons={[lesson, { ...lesson, id: 'siyer', ad: 'Siyer', saat: '20:30' }]} cancellations={[]} today={new Date(2026, 10, 6)} readings={[
    { ders_id: 'meal', tarih: '2026-11-06', icerik: '15. cüz' },
    { ders_id: 'siyer', tarih: '2026-11-06', icerik: '120–145. sayfalar' },
    { ders_id: 'meal', tarih: '2026-11-13', icerik: '16. cüz' },
  ]} />
  <LessonReadingEditor lesson={lesson} supabase={supabase as never} />
</main>)
