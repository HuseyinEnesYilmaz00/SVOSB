import { test, expect } from '@playwright/test'
import { build } from 'esbuild'
import { createECDH } from 'node:crypto'
import { createRequire } from 'node:module'

// Execute the actual webhook with fake recipients and a local push transport.
// No real subscription or external network is used.
test('announcement push neither fetches nor discloses its publisher', async () => {
  const result = await build({ entryPoints: ['supabase/functions/send-duyuru-push/index.ts'], bundle: true, write: false, platform: 'node', format: 'cjs', plugins: [{ name: 'fake-push', setup(builder) {
    builder.onResolve({ filter: /^npm:web-push/ }, () => ({ path: 'push', namespace: 'fixture' }))
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export default {setVapidDetails(){},async sendNotification(subscription,payload){globalThis.notifications.push(JSON.parse(payload))}}', loader: 'js' }))
  } }] })
  const key = createECDH('prime256v1'); key.generateKeys()
  const env: Record<string, string> = { VAPID_PRIVATE_KEY: key.getPrivateKey().toString('base64url'), SUPABASE_URL: 'https://test.invalid', SUPABASE_SERVICE_ROLE_KEY: 'fixture-key' }
  let handler: (request: Request) => Promise<Response>
  const notifications: Record<string, unknown>[] = []
  const requests: string[] = []
  const fakeFetch = async (url: string) => {
    requests.push(url)
    if (url.includes('/ogrenciler?')) return Response.json([{ kullanici_id: 'student' }])
    if (url.includes('/push_abonelikleri?')) return Response.json([{ id: 'subscription', endpoint: 'https://test.invalid/push', p256dh: 'fixture', auth: 'fixture' }])
    throw new Error(`Unexpected request, including any publisher lookup: ${url}`)
  }
  const run = new Function('require', 'Deno', 'fetch', 'Response', 'console', 'globalThis', result.outputFiles[0].text)
  run(createRequire(`${process.cwd()}/package.json`), { env: { get: (name: string) => env[name] }, serve: (callback: typeof handler) => { handler = callback } }, fakeFetch, Response, { log() {}, error() {} }, { notifications })
  const response = await handler!(new Request('https://test.invalid/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ record: { id: 'announcement', program_id: 'program', baslik: 'Yeni okuma planı', yayinlayan_id: 'private-publisher' } }) }))
  expect(response.status).toBe(200)
  expect(notifications).toEqual([{ title: 'Yeni okuma planı', body: 'Yeni bir duyuru var. Görüntülemek için dokun.', duyuruId: 'announcement', url: '/ogrenci?sekme=duyurular&duyuru=announcement' }])
  expect(requests.every(url => !url.includes('kullanicilar'))).toBe(true)
})
