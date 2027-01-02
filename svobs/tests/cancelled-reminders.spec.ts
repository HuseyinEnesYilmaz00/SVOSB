import { test, expect } from '@playwright/test'
import { buildSync } from 'esbuild'
import { createECDH, createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'

// Run the actual scheduler with local substitutes for Deno, PostgREST and push.
const code = buildSync({
  stdin: { loader: 'ts', contents: readFileSync('supabase/functions/check-yoklama-reminders/index.ts', 'utf8')
    .replace(/^import "jsr:.*$/m, '').replace(/^import webpush .*$/m, '') },
  platform: 'node', format: 'cjs', write: false,
}).outputFiles[0].text

async function simulate(day: string, cancelAt: number) {
  const key = createECDH('prime256v1')
  key.generateKeys()
  const env: Record<string,string> = { VAPID_PRIVATE_KEY: key.getPrivateKey().toString('base64url'), SUPABASE_URL: 'https://test.invalid' }
  let handler: (r: Request) => Promise<Response>
  const sent: string[] = []
  let reads = 0
  const mockFetch = async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname.split('/').pop()
    switch (path) {
      case 'sistem_anahtarlari': return Response.json([{ deger_hash: createHash('sha256').update('test').digest('hex') }])
      case 'ders_sorumlulari': return Response.json([{ ders_id: 'lesson', ogrenci_id: 'student' }])
      case 'dersler': return Response.json([{ id: 'lesson', gun: 'Cumartesi', saat: '18:45', siniflar: {} }])
      case 'kullanicilar': case 'ogrenciler': case 'push_abonelikleri': return Response.json([{ id: 'fixture' }])
      case 'ders_oturumlari':
        return Response.json(++reads >= cancelAt ? [{ tarih: '2026-10-31', durum: 'iptal' }] : [])
      case 'yoklamalar': return Response.json([])
      case 'yoklama_push_hatirlatmalari': case 'yoklama_uyarilari':
        return Response.json(init.method === 'POST' ? [{ id: 'log' }] : [])
      case 'duyurular': sent.push('announcement'); return Response.json([{ id: 'a' }])
      case 'yoklama-uyari-mail': sent.push('mail'); return Response.json({})
      default: throw new Error('Unexpected request')
    }
  }
  class Clock extends Date {
    constructor(time?: string | number) { super(time ?? day + 'T18:50:00+03:00') }
  }
  const execute = new Function('require','Deno','webpush','fetch','Date',code)
  execute(createRequire(process.cwd() + '/package.json'), {
    env: { get: (k: string) => env[k] }, serve: (fn: typeof handler) => { handler = fn },
  }, { setVapidDetails() {}, sendNotification() { sent.push('push') } }, mockFetch, Clock)
  const response = await handler!(new Request('https://test.invalid', { headers: { 'x-cron-secret': 'test' } }))
  expect(response.status).toBe(200)
  return sent
}

test('cancelled classes never trigger start pushes or next-day reminders', async () => {
  for (const day of ['2026-10-31', '2026-11-01']) {
    expect(await simulate(day, 1)).toEqual([])
    expect(await simulate(day, 2)).toEqual([])
  }
  expect(await simulate('2026-11-01', 3)).toEqual([])
  expect(await simulate('2026-11-01', 4)).toEqual(['announcement'])
})

test('normal lessons keep the start push and next-day admin channels', async () => {
  expect(await simulate('2026-10-31', Infinity)).toEqual(['push'])
  expect(await simulate('2026-11-01', Infinity)).toEqual(['announcement', 'mail'])
})
