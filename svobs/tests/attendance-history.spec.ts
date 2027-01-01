import { test, expect } from '@playwright/test'
import { attendanceHistory } from '../src/lib/attendance-history'
import { conflictingLesson } from '../src/lib/exam-lesson'

const lesson = { id: 's', ad: 'Siyer', gun: 'Cumartesi', saat: '15:45', bitis_tarihi: '2026-12-26' }
const now = new Date('2027-01-01T12:00:00Z')
test('missing dates are display-only and replaced by real attendance', () => {
  const records = [{ id: '1', tarih: '2026-12-12', durum: 'katilmadi' }]
  const sessions = [{ ders_id: 's', tarih: '2026-12-26', durum: 'iptal' },
    { ders_id: 's', tarih: '2026-12-23', durum: 'ek_ders' }]
  const alerts = ['2026-12-19', '2026-12-23', '2026-12-26', '2027-01-02'].map(tarih => ({ ders_id: lesson.id, tarih }))
  const history = () => attendanceHistory(lesson, records, sessions, alerts, now)
  expect(history().map(r => [r.tarih, r.durum])).toEqual([
    ['2026-12-23', 'girilmedi'], ['2026-12-19', 'girilmedi'], ['2026-12-12', 'katilmadi'],
  ])
  expect(records).toHaveLength(1)
  records.push({ id: '2', tarih: '2026-12-19', durum: 'katildi' })
  expect(history().map(r => r.durum)).toEqual(['girilmedi', 'katildi', 'katilmadi'])
})
for (const ad of ['Bilinç', 'Suffa']) {
  test(ad + ' does not invent missing dates from a shifted fortnightly timetable', () => {
    const course = { ...lesson, ad, id: ad, gun: 'Cuma', baslangic_tarihi: '2026-10-23', periyot: '2haftada1' }
    const records = [{ id: '1', tarih: '2026-11-06', durum: 'katildi' }]
    const alerts = [{ ders_id: 'other', tarih: '2026-11-20' }, { ders_id: ad, tarih: '2026-11-06' }]
    expect(attendanceHistory(course, records, [], alerts, now)).toEqual(records)
    expect(attendanceHistory(course, [], [], [], now)).toEqual([])
  })
}
test('exam title naming another subject is flagged across spelling variants', () => {
  const lessons = [{ ad: 'Bilinç ' }, { ad: "Kur'ân-ı Kerîm" }]
  expect(conflictingLesson("Kur'an-ı Kerim", 'Bilinç ', lessons)).toBe(lessons[1].ad)
  expect(conflictingLesson("Kur'an-ı Kerim", lessons[1].ad, lessons)).toBeUndefined()
  expect(conflictingLesson('1. Yazılı', 'Bilinç ', lessons)).toBeUndefined()
})
