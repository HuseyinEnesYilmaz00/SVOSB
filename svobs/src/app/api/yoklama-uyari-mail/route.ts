import { NextResponse } from 'next/server'
import { Resend } from 'resend'
import { epostaGondericisi } from '@/lib/email'
import admin from '@/lib/supabase/admin'

const failure = (status: number, code: string) => NextResponse.json({ ok: false, code }, { status })
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

// Each job has its own short-lived credential. Never pass a Supabase admin key
// between services, or accept caller-supplied recipients or message content.
export async function POST(request: Request) {
  const token = request.headers.get('x-attendance-token') || ''
  const body = await request.json().catch(() => null)
  const id = body?.id
  if (typeof id !== 'string' || !uuid.test(id) || !uuid.test(token)) return failure(401, 'unauthorized')

  const { data: job, error } = await admin.from('yoklama_mail_isleri')
    .select('token,bitis,resend_id').eq('uyari_id', id).maybeSingle()
  if (error) return failure(503, 'job_lookup')
  if (!job || job.token !== token || Date.parse(job.bitis) <= Date.now()) return failure(403, 'invalid_job')
  if (job.resend_id) return NextResponse.json({ ok: true, id: job.resend_id })

  const { data: alert, error: alertError } = await admin.from('yoklama_uyarilari')
    .select('ders_id,ders_tarihi,email_gonderildi').eq('id', id).single()
  if (alertError || !alert) return failure(503, 'alert_lookup')
  if (alert.email_gonderildi) return failure(409, 'already_sent')
  const { data: lesson, error: lessonError } = await admin.from('dersler')
    .select('ad,sinif_id').eq('id', alert.ders_id).eq('aktif', true).single()
  if (lessonError || !lesson) return failure(503, 'lesson_lookup')
  const [classroom, students, attendance, cancellations] = await Promise.all([
    admin.from('siniflar').select('ad').eq('id', lesson.sinif_id).single(),
    admin.from('ogrenciler').select('id').eq('sinif_id', lesson.sinif_id).eq('aktif', true),
    admin.from('yoklamalar').select('ogrenci_id').eq('ders_id', alert.ders_id).eq('tarih', alert.ders_tarihi),
    admin.from('ders_oturumlari').select('durum').eq('ders_id', alert.ders_id).eq('tarih', alert.ders_tarihi).eq('durum', 'iptal'),
  ])
  if (!classroom.data || !students.data || !attendance.data || !cancellations.data) return failure(503, 'attendance_lookup')
  const marked = new Set(attendance.data.map(row => row.ogrenci_id))
  if (cancellations.data.length || students.data.every(s => marked.has(s.id))) return failure(409, 'not_required')

  const key = process.env.RESEND_API_KEY?.trim()
  if (!key) return failure(503, 'missing_mail_key')
  const to = process.env.ATTENDANCE_ALERT_EMAIL?.trim() || 'siyeregitimbirim@gmail.com'
  const date = alert.ders_tarihi.split('-').reverse().join('.')
  try {
    const { data, error: emailError } = await new Resend(key).emails.send({
      from: epostaGondericisi,
      to,
      subject: 'Siyer OBS · Eksik yoklama · ' + lesson.ad + ' · ' + date,
      text: classroom.data.ad + ' sınıfının ' + date + ' tarihli ' + lesson.ad +
        ' dersi için yoklama 24 saat içinde tamamlanmadı.\n\nYoklamayı kontrol etmek için https://siyerobs.com/admin',
    }, { idempotencyKey: 'attendance-' + id })
    if (emailError || !data?.id) return failure(502, emailError?.name || 'missing_provider_id')
    return NextResponse.json({ ok: true, id: data.id })
  } catch {
    return failure(502, 'mail_network')
  }
}
