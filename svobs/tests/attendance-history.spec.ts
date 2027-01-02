import { test, expect } from '@playwright/test'
import { attendanceHistory } from '../src/lib/attendance-history'
import { examMatches, resultLabel } from '../src/lib/exam-lesson'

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
test('titles select the right subject without silently picking an ambiguous lesson', () => {
  const lessons = [{ ad: 'Bilinç ' }, { ad: "Kur'ân-ı Kerîm" }, { ad: 'Meal' }]
  expect(examMatches("Kur'an-ı Kerim", lessons)).toEqual([lessons[1]])
  expect(examMatches('MEAL 1. sınav', lessons)).toEqual([lessons[2]])
  expect(examMatches('Meal ve Bilinç', lessons)).toHaveLength(2)
  expect(examMatches('1. Yazılı', lessons)).toHaveLength(0)
})
test('results distinguish zero, pending grades and missing exams', () => {
  expect(resultLabel(0, '2027-01-02', '2027-01-02')).toBe('0')
  expect(resultLabel(null, '2027-01-02', '2027-01-02')).toBe('Not girilmedi')
  expect(resultLabel(null, undefined, '2027-01-02')).toBe('Henüz sınav yapılmadı')
  expect(resultLabel(null, '2027-01-03', '2027-01-02')).toBe('Henüz sınav yapılmadı')
})
