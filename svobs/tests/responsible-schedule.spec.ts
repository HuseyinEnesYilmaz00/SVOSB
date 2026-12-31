import { test, expect } from '@playwright/test'
import { defaultResponsibleDate, responsibleDates } from '../src/lib/responsible-schedule'
const lesson = { id: 'suffa', ad: 'Suffa', gun: 'Cuma', saat: '19:30', program: [{ gun: 'Cuma', saat: '19:30' }, { gun: 'Cumartesi', saat: '15:00' }], periyot: '2haftada1', baslangic_tarihi: '2026-10-23' }
test('responsible dates contain actual recurrence days and makeup sessions only', () => {
  const now = new Date('2026-11-06T20:00:00+03:00')
  const sessions = [{ ders_id: lesson.id, tarih: '2026-11-08', durum: 'ek_ders', gerceklesen_saat: '11:00' }, { ders_id: lesson.id, tarih: '2026-11-20', durum: 'iptal' }]
  const dates = responsibleDates(lesson, sessions, now)
  expect(dates.map(row => row.tarih)).toEqual(expect.arrayContaining(['2026-11-06', '2026-11-07', '2026-11-08', '2026-11-20']))
  expect(dates.map(row => row.tarih)).not.toContain('2026-11-13')
  expect(dates.map(row => row.tarih)).not.toContain('2026-11-09')
  expect(dates.find(row => row.tarih === '2026-11-07')?.saat).toBe('15:00')
  expect(dates.find(row => row.tarih === '2026-11-08')?.makeup).toBe(true)
  expect(dates.find(row => row.tarih === '2026-11-20')?.cancelled).toBe(true)
  expect(defaultResponsibleDate(dates, now)?.tarih).toBe('2026-11-06')
})
test('attendance window uses Istanbul time and lasts 24 hours, including yesterday', () => {
  const now = new Date('2026-11-07T18:00:00+03:00')
  const dates = responsibleDates(lesson, [], now)
  expect(dates.find(row => row.tarih === '2026-11-06')?.attendanceOpen).toBe(true)
  expect(dates.find(row => row.tarih === '2026-11-07')?.attendanceOpen).toBe(true)
  const later = responsibleDates(lesson, [], new Date('2026-11-07T20:00:00+03:00'))
  expect(later.find(row => row.tarih === '2026-11-06')?.attendanceOpen).toBe(false)
  expect(defaultResponsibleDate(later, new Date('2026-11-07T20:00:00+03:00'))?.tarih).toBe('2026-11-07')
  const cancelled = responsibleDates(lesson, [{ ders_id: lesson.id, tarih: '2026-11-06', durum: 'iptal' }], new Date('2026-11-06T20:00:00+03:00'))
  expect(cancelled.find(row => row.tarih === '2026-11-06')?.attendanceOpen).toBe(false)
})

test('explicit later makeup remains selectable and a cancellation keeps its time', () => {
  const sessions = [
    { ders_id: lesson.id, tarih: '2027-03-03', durum: 'iptal' },
    { ders_id: lesson.id, tarih: '2027-03-03', durum: 'ek_ders', gerceklesen_saat: '10:00' },
    { ders_id: 'another', tarih: '2027-03-04', durum: 'ek_ders', gerceklesen_saat: '11:00' },
  ]
  const dates = responsibleDates(lesson, sessions, new Date('2026-11-06T20:00:00+03:00'))
  expect(dates.find(row => row.tarih === '2027-03-03')).toMatchObject({ cancelled: true, makeup: true, saat: '10:00', attendanceOpen: false })
  expect(dates.find(row => row.tarih === '2027-03-04')).toBeUndefined()
})
