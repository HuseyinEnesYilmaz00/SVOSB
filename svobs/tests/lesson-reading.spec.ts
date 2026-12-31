import { test, expect } from '@playwright/test'
import { build } from 'esbuild'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

let script: string
let css: string

test.beforeAll(async () => {
  const result = await build({ entryPoints: ['tests/fixtures/reading-preview.tsx'], bundle: true, write: false, jsx: 'automatic', tsconfig: 'tsconfig.json', define: { 'process.env.NODE_ENV': '"test"' } })
  script = result.outputFiles[0].text
  const dir = path.resolve('.next/static/css')
  css = readdirSync(dir).filter(file => file.endsWith('.css')).map(file => readFileSync(path.join(dir, file), 'utf8')).join('\n')
})

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.setContent('<html lang="tr"><head></head><body><div id="root"></div></body></html>')
  await page.addStyleTag({ content: css })
  await page.addScriptTag({ content: script })
})

test('students see the correct preparation for each lesson and date', async ({ page }) => {
  await expect(page.locator('article').filter({ hasText: 'Meal' })).toContainText('15. cüz')
  await expect(page.locator('article').filter({ hasText: 'Siyer' })).toContainText('120–145. sayfalar')
  await expect(page.locator('article').filter({ hasText: 'Siyer' })).not.toContainText('15. cüz')
  await page.getByRole('button', { name: /^Gelecek hafta, Cuma,/ }).click()
  await expect(page.locator('article').filter({ hasText: 'Meal' })).toContainText('16. cüz')
  await expect(page.locator('article').filter({ hasText: 'Siyer' })).not.toContainText('sayfalar')
  await page.getByRole('button', { name: /^Bu hafta, Cuma,/ }).click()
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/tmp/svobs-reading-preview.png', fullPage: true })
})

test('responsible editor loads, updates, isolates dates and removes preparation', async ({ page }) => {
  const date = page.getByLabel('Ders tarihi', { exact: true })
  const text = page.getByLabel('Ne okunacak?')
  await date.fill('2026-11-06')
  await expect(text).toHaveValue('15. cüz')
  await text.fill('15. cüz, tamamı')
  await page.getByRole('button', { name: 'Okuma bilgisini kaydet' }).click()
  await expect(page.getByRole('button', { name: 'Okuma bilgisini kaydet' })).toBeEnabled()
  await date.fill('2026-11-08')
  await expect(text).toHaveValue('')
  await date.fill('2026-11-06')
  await expect(text).toHaveValue('15. cüz, tamamı')
  await page.getByRole('button', { name: 'Okuma bilgisini kaldır' }).click()
  await expect(text).toHaveValue('')
  await expect(page.getByRole('button', { name: 'Okuma bilgisini kaldır' })).toHaveCount(0)
})
