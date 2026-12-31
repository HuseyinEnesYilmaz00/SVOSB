// Sends only a recorded, approved announcement after its deployment is verified.
// Default is a dry run. Journal + provider idempotency prevent duplicate sends.
import { createClient } from '@supabase/supabase-js'
import { Resend } from 'resend'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

try { process.loadEnvFile('.env.local') } catch { /* CI can provide the environment. */ }
const file = process.env.SVOBS_ANNOUNCEMENT_PLAN || '/tmp/svobs-release-20261103/announcement-plan.json'
const plan = JSON.parse(readFileSync(file, 'utf8'))
const save = () => writeFileSync(file, JSON.stringify(plan, null, 2), { mode: 0o600 })
const contentHash = createHash('sha256').update(plan.subject + '\n' + plan.body).digest('hex')
if (!plan.approved || plan.approvedContentHash !== contentHash) throw new Error('Exact announcement text has not been approved')
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
const result = await db.from('kullanicilar').select('email')
if (result.error) throw result.error
const recipients = [...new Set(result.data.map(row => row.email?.trim().toLowerCase()).filter(Boolean))].sort()
if (recipients.some(email => email.includes('qa-') || email.endsWith('@example.invalid'))) throw new Error('Temporary test recipients remain')
if (JSON.stringify(recipients) !== JSON.stringify(plan.recipients)) throw new Error('Recipient list differs from the reviewed release plan')
if (!process.argv.includes('--send')) {
  console.log(JSON.stringify({ dryRun: true, approved: plan.approved, recipientCount: recipients.length, programCount: plan.programs.length, alreadySent: plan.sent }))
  process.exit(0)
}
if (!plan.followup?.deploymentVerified) throw new Error('Updated deployment must be verified first')
if (plan.sent) { console.log(JSON.stringify({ alreadySent: true, emailCount: plan.emailIds?.length, announcements: plan.announcements?.length })); process.exit(0) }
const publisher = await db.from('kullanicilar').select('rol').eq('id', plan.publisherId).single()
if (publisher.error || publisher.data?.rol !== 'super_admin') throw new Error('Release publisher could not be verified')
plan.announcements ||= []
for (const program of plan.programs) {
  if (plan.announcements.some(row => row.programId === program.id)) continue
  const existing = await db.from('duyurular').select('id,icerik').eq('program_id', program.id).eq('baslik', plan.subject).eq('yayinlayan_id', plan.publisherId)
  if (existing.error) throw existing.error
  const matching = existing.data.filter(row => row.icerik === plan.body)
  if (matching.length > 1) throw new Error('Duplicate announcements already exist')
  let id = matching[0]?.id
  if (!id) {
    const created = await db.from('duyurular').insert({ program_id: program.id, baslik: plan.subject, icerik: plan.body, yayinlayan_id: plan.publisherId, hedef_tipi: 'tumu' }).select('id').single()
    if (created.error) throw created.error
    id = created.data.id
  }
  plan.announcements.push({ programId: program.id, id })
  save()
}
const escape = value => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
const html = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#20332b"><h2>${escape(plan.subject)}</h2><div style="white-space:pre-wrap;line-height:1.65">${escape(plan.body).replace('https://siyerobs.com', '<a href="https://siyerobs.com">https://siyerobs.com</a>')}</div></div>`
const resend = new Resend(process.env.RESEND_API_KEY)
const from = `Siyer Vakfı Öğrenci Bilgi Sistemi <${process.env.RESEND_FROM_EMAIL || 'bildirim@mail.siyerobs.com'}>`
const batchHash = createHash('sha256').update(JSON.stringify({ from, recipients, contentHash })).digest('hex').slice(0, 40)
plan.emailIdempotencyKey ||= `svobs-release-20261103-${batchHash}`
plan.emailAttemptAt = new Date().toISOString()
save()
const sent = await resend.batch.send(recipients.map(email => ({ from, to: email, subject: plan.subject, text: plan.body, html })), { idempotencyKey: plan.emailIdempotencyKey, batchValidation: 'strict' })
if (sent.error) { plan.emailError = sent.error; save(); throw new Error(`Email provider rejected the batch: ${sent.error.message}`) }
plan.emailIds = sent.data?.data?.map(row => row.id) || []
if (plan.emailIds.length !== recipients.length) { save(); throw new Error('Email provider returned an unexpected message count; inspect the journal before retrying') }
plan.sent = true
plan.sentAt = new Date().toISOString()
delete plan.emailError
save()
console.log(JSON.stringify({ sent: true, emailCount: plan.emailIds.length, announcementCount: plan.announcements.length }))
// Delivery status is best effort; an unavailable status lookup must never resend a batch.
plan.delivery = []
for (const id of plan.emailIds) {
  await new Promise(resolve => setTimeout(resolve, 650))
  try {
    const status = await resend.emails.get(id)
    plan.delivery.push({ id, status: status.data?.last_event || 'accepted', lookupError: status.error?.name || null })
  } catch { plan.delivery.push({ id, status: 'accepted', lookupError: 'unavailable' }) }
}
save()
console.log(JSON.stringify({ deliverySummary: plan.delivery.reduce((summary, row) => ({ ...summary, [row.status]: (summary[row.status] || 0) + 1 }), {}) }))
