import { test, expect } from '@playwright/test'
import { buildSync } from 'esbuild'
import { readFileSync } from 'node:fs'

const code = buildSync({ stdin: {
  contents: readFileSync('src/app/api/yoklama-uyari-mail/route.ts', 'utf8').replace(/^import .*$/gm, ''),
  loader: 'ts',
}, format: 'cjs', write: false }).outputFiles[0].text

test('the mail handler checks eligibility and uses one provider key per alert', async () => {
  const id = '13131313-0000-4000-8000-111111111111'
  const token = '13131313-0000-4000-8000-222222222222'
  const rows: Record<string, unknown> = {
    yoklama_mail_isleri: { token, bitis: '2099-01-01' }, yoklama_uyarilari: { ders_tarihi: '2027-03-06' },
    dersler: { ad: 'Meal' }, siniflar: { ad: 'Test' }, ogrenciler: [{ id: 's' }], yoklamalar: [], ders_oturumlari: [],
  }
  const admin = { from(name: string) {
    return { data: rows[name], select() { return this }, eq() { return this }, single() { return this }, maybeSingle() { return this } }
  } }
  const calls: string[] = []
  class FakeResend {
    emails = { send: async (_: unknown, options: { idempotencyKey: string }) => {
      calls.push(options.idempotencyKey)
      return { data: { id: 'receipt' } }
    } }
  }
  const mod = { exports: {} as { POST: (request: Request) => Promise<Response> } }
  new Function('module', 'NextResponse', 'Resend', 'epostaGondericisi', 'admin', 'process', code)(
    mod, Response, FakeResend, 'fixture', admin, { env: { RESEND_API_KEY: 'fixture' } })
  const run = (value = token) => mod.exports.POST(new Request('https://fixture.invalid', {
    method: 'POST', headers: { 'x-attendance-token': value }, body: JSON.stringify({ id }),
  }))
  expect((await run(id)).status).toBe(403)
  rows.ders_oturumlari = [{ durum: 'iptal' }]
  expect((await run()).status).toBe(409)
  rows.ders_oturumlari = []
  rows.yoklamalar = [{ ogrenci_id: 's' }]
  expect((await run()).status).toBe(409)
  expect(calls).toEqual([])
  rows.yoklamalar = []
  expect(await (await run()).json()).toEqual({ ok: true, id: 'receipt' })
  expect(calls).toEqual(['attendance-' + id])
})
