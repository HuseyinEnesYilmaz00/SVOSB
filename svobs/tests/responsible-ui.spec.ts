import { test, expect } from '@playwright/test'
import { build } from 'esbuild'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { THEME_INIT_SCRIPT } from '../src/lib/theme'
let script: string, css: string

test.beforeAll(async () => {
  const result = await build({ entryPoints: ['tests/fixtures/responsible-preview.tsx'], bundle: true, write: false, jsx: 'automatic', tsconfig: 'tsconfig.json', define: { 'process.env.NODE_ENV': '"test"' }, plugins: [{ name: 'offline-client', setup(builder) {
    builder.onResolve({ filter: /^@\/lib\/supabase$/ }, () => ({ path: path.resolve('tests/fixtures/fake-client.ts') }))
    builder.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: 'router', namespace: 'fixture' }))
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'const router={replace(path){window.testNavigation.push(path)},push(path){window.testNavigation.push(path)}};export function useRouter(){return router}', loader: 'js' }))
  } }] })
  script = result.outputFiles[0].text
  css = readdirSync('.next/static/css').filter(file => file.endsWith('.css')).map(file => readFileSync(path.join('.next/static/css', file), 'utf8')).join('\n')
})
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.install({ time: new Date('2026-11-06T19:45:00+03:00') })
  await page.route('http://svobs.test/**', route => route.fulfill({ contentType: 'text/html', body: '<html lang="tr"><head><meta name="theme-color" content="#fff"></head><body><div id="root"></div></body></html>' }))
})
async function open(page: import('@playwright/test').Page, query = '') {
  await page.goto(`http://svobs.test/${query}`)
  await page.addStyleTag({ content: css })
  await page.addScriptTag({ content: THEME_INIT_SCRIPT })
  await page.addScriptTag({ content: script })
}

test('only scheduled dates are shown; attendance is scoped and saved rows stay locked', async ({ page }) => {
  await open(page)
  await expect(page.getByRole('heading', { name: 'Sorumluluklarım' })).toBeVisible()
  const date = page.getByRole('combobox', { name: 'Ders oturumu' })
  await expect(date).toHaveValue('2026-11-06')
  expect(await date.locator('option').evaluateAll(rows => rows.map(row => (row as HTMLOptionElement).value))).not.toContain('2026-11-13')
  await expect(page.locator('input[type=date]')).toHaveCount(0)
  const roster = page.getByRole('region', { name: 'Ders yoklaması' })
  await expect(roster.getByRole('button', { name: 'Katıldı', exact: true }).first()).toBeDisabled()
  await roster.getByRole('button', { name: 'Katılmadı', exact: true }).last().click()
  await roster.getByRole('button', { name: 'Yoklamayı kaydet' }).click()
  await expect(roster).toContainText('2/2 öğrenci kaydedildi')
  expect(await page.evaluate(() => (window as unknown as { testWrites: unknown[] }).testWrites)).toEqual([{ table: 'yoklamalar', operation: 'insert', payload: [{ ogrenci_id: 'two', ders_id: 'suffa', tarih: '2026-11-06', durum: 'katilmadi' }] }])
  await date.selectOption('2026-11-07')
  await expect(page.getByLabel('Ne okunacak?')).toBeVisible()
  await expect(page.locator('input[type=date]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Yoklama', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Yoklamayı kaydet' })).toBeDisabled()
  for (const width of [320, 390, 768]) { await page.setViewportSize({ width, height: 844 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true) }
})

test('reading uses selected lesson date and cancellation and makeup stay in the same workspace', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Okuma planı', exact: true }).click()
  await expect(page.getByLabel('Ne okunacak?')).toHaveValue('15. cüz')
  await page.screenshot({ path: '/tmp/svobs-responsible-light.png', fullPage: true })
  await page.getByRole('button', { name: 'Ders iptali', exact: true }).click()
  await page.getByLabel('İptal gerekçesi').fill('Hoca müsait değil')
  await page.getByRole('button', { name: 'İptali kaydet' }).click()
  await expect(page.getByRole('heading', { name: 'Bu ders iptal edildi' })).toBeVisible()
  await page.getByRole('button', { name: 'Yoklama', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Yoklamayı kaydet' })).toBeDisabled()
  await page.getByRole('button', { name: 'Telafi ekle', exact: true }).click()
  await page.getByLabel('Telafi tarihi').fill('2026-11-09')
  await page.getByLabel('Telafi saati').fill('18:00')
  await page.getByRole('button', { name: 'Telafi dersini ekle' }).click()
  await expect(page.getByRole('combobox', { name: 'Ders oturumu' })).toHaveValue('2026-11-09')
  await page.getByRole('button', { name: 'Siyer', exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Ders oturumu' })).not.toHaveValue('2026-11-09')
})

test('theme follows the system, persists explicit choice and switches back', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await open(page)
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.getByRole('combobox', { name: 'Görünüm' }).selectOption('light')
  await expect(page.locator('html')).not.toHaveClass(/dark/)
  await page.reload(); await page.addStyleTag({ content: css }); await page.addScriptTag({ content: THEME_INIT_SCRIPT }); await page.addScriptTag({ content: script })
  await expect(page.getByRole('combobox', { name: 'Görünüm' })).toHaveValue('light')
  await expect(page.locator('html')).not.toHaveClass(/dark/)
  await page.getByRole('combobox', { name: 'Görünüm' }).selectOption('dark')
  await page.getByRole('button', { name: 'Okuma planı', exact: true }).click()
  await expect(page.getByLabel('Ne okunacak?')).toBeVisible()
  await page.screenshot({ path: '/tmp/svobs-responsible-dark.png', fullPage: true })
  await page.getByRole('combobox', { name: 'Görünüm' }).selectOption('system')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(page.locator('html')).not.toHaveClass(/dark/)
})

for (const auth of ['student', 'admin', 'none', 'inactive', 'expired', 'network']) {
  test(`login checks the saved session before showing the form: ${auth}`, async ({ page }) => {
    await open(page, `?screen=login&auth=${auth}`)
    await expect(page.getByRole('status')).toContainText('Oturum kontrol ediliyor')
    await expect(page.getByRole('combobox', { name: 'Görünüm' })).toHaveCount(0)
    await expect(page.getByLabel('E-posta', { exact: true })).toHaveCount(0)
    await page.clock.runFor(600)
    await expect(page.getByRole('combobox', { name: 'Görünüm' })).toHaveCount(0)
    if (auth === 'student' || auth === 'admin') {
      await expect(page.getByRole('status')).toContainText('Hesabın açılıyor')
      await expect(page.getByLabel('E-posta', { exact: true })).toHaveCount(0)
      expect(await page.evaluate(() => (window as unknown as { testNavigation: string[] }).testNavigation)).toEqual([auth === 'admin' ? '/admin' : '/ogrenci'])
    } else {
      await expect(page.getByLabel('E-posta', { exact: true })).toBeVisible()
      await page.getByLabel('E-posta', { exact: true }).fill('student@example.com')
      await page.clock.runFor(1000)
      expect(await page.evaluate(() => (window as unknown as { testNavigation: string[] }).testNavigation)).toEqual([])
      if (auth === 'none') { await page.getByLabel('Şifre', { exact: true }).fill('test-password'); await page.getByRole('button', { name: 'Giriş Yap', exact: true }).click(); await expect(page.getByRole('status')).toContainText('Hesabın açılıyor') }
    }
  })
}

for (const auth of ['student', 'none']) {
  test(`saved dark theme applies before login without showing a theme selector: ${auth}`, async ({ page }) => {
    await page.goto(`http://svobs.test/?screen=login&auth=${auth}`)
    await page.evaluate(() => localStorage.setItem('svobs-theme', 'dark'))
    await page.addStyleTag({ content: css })
    await page.addScriptTag({ content: THEME_INIT_SCRIPT })
    await expect(page.locator('html')).toHaveClass(/dark/)
    await page.addScriptTag({ content: script })
    await expect(page.getByRole('combobox', { name: 'Görünüm' })).toHaveCount(0)
    await page.clock.runFor(600)
    if (auth === 'none') await expect(page.getByLabel('E-posta', { exact: true })).toBeVisible()
    else await expect(page.getByRole('status')).toContainText('Hesabın açılıyor')
    await expect(page.locator('html')).toHaveClass(/dark/)
    await expect(page.getByRole('combobox', { name: 'Görünüm' })).toHaveCount(0)
  })
}
