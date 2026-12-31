// Isolated browser checks. Creates disposable records, sends no mail, and removes its own records.
import { chromium, expect } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'

try { process.loadEnvFile('.env.local') } catch { /* CI can provide the environment. */ }
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
const base = process.env.SVOBS_URL || 'http://localhost:3001'
const run = `release-${Date.now()}`
const password = randomBytes(24).toString('base64url')
const users = []
let program, classroom, browser
const checks = []
const errors = []
let publisherPayloadLeaked = false
const must = (condition, message) => { if (!condition) throw new Error(message) }
const insert = async (table, row) => { const { data, error } = await db.from(table).insert(row).select().single(); if (error) throw new Error(`${table}: ${error.message}`); return data }
const waitVisible = locator => locator.waitFor({ state: 'visible', timeout: 30000 })
const count = async (table, filters) => { let q = db.from(table).select('*', { count: 'exact', head: true }); for (const [key,value] of Object.entries(filters)) q=q.eq(key,value); const r=await q; if(r.error) throw r.error; return r.count }
async function account(role, suffix) {
  const email=`${run}-${suffix}@example.invalid`
  const result=await db.auth.admin.createUser({ email, password, email_confirm:true })
  if(result.error) throw result.error
  const user=result.data.user;users.push(user.id)
  const profile=await db.from('kullanicilar').upsert({id:user.id,ad:'QA',soyad:suffix,email,rol:role})
  if(profile.error) throw profile.error
  if(role==='program_admin') await insert('kullanici_programlar',{kullanici_id:user.id,program_id:program.id})
  return {...user,email}
}
async function login(context, user, destination) {
  const page=await context.newPage()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',async response=>{
    if(response.request().method()!=='GET'||!response.url().includes('/rest/v1/duyurular?')||response.status()!==200)return
    try{const rows=await response.json();if(Array.isArray(rows)&&rows.some(row=>'yayinlayan_id' in row||'kullanicilar' in row))publisherPayloadLeaked=true}catch{errors.push('Announcement response could not be checked')}
  })
  await page.goto(`${base}/giris`)
  await waitVisible(page.getByLabel('E-posta',{exact:true}))
  must(await page.getByRole('combobox',{name:'Görünüm'}).count()===0,'Theme selector visible before login')
  await page.getByLabel('E-posta',{exact:true}).fill(user.email)
  await page.getByLabel('Şifre',{exact:true}).fill(password)
  await page.getByRole('button',{name:'Giriş Yap',exact:true}).click()
  await page.waitForURL(`**/${destination}`,{timeout:45000})
  return page
}
try {
  program=await insert('programlar',{ad:`QA ${run}`})
  classroom=await insert('siniflar',{program_id:program.id,ad:'QA Yayın Kontrolü',donem:'2026-2027',yariyil:'guz',arsivlendi:false})
  const now=new Date()
  const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)
  const local=new Date(`${date}T12:00:00`)
  const days=['Pazar','Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi']
  const time=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Istanbul',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(now.getTime()-5*60000))
  const slots=[{gun:days[local.getDay()],saat:time},{gun:days[(local.getDay()+1)%7],saat:'18:00'}]
  const lesson=await insert('dersler',{sinif_id:classroom.id,ad:'QA Meal',gun:slots[0].gun,saat:time,program:slots,periyot:'haftalik',ogretmen_adi:'QA',aktif:true})
  const responsible=await account('ogrenci','responsible')
  const peer=await account('ogrenci','student')
  const admin=await account('program_admin','admin')
  const student=await insert('ogrenciler',{kullanici_id:responsible.id,sinif_id:classroom.id,numara:1,aktif:true})
  await insert('ogrenciler',{kullanici_id:peer.id,sinif_id:classroom.id,numara:2,aktif:true})
  await insert('ders_sorumlulari',{ogrenci_id:student.id,ders_id:lesson.id})
  await insert('duyurular',{program_id:program.id,baslik:'QA Gizlilik Kontrolü',icerik:'QA Gönderen bilgisi görünmemeli.',yayinlayan_id:admin.id,hedef_tipi:'tumu'})
  browser=await chromium.launch({headless:true})
  const context=await browser.newContext({viewport:{width:390,height:844}})
  const page=await login(context,responsible,'ogrenci')
  await waitVisible(page.getByRole('heading',{name:'Ders programım',exact:true}))
  await page.getByRole('button',{name:'Duyurular',exact:true}).click()
  await waitVisible(page.getByText('QA Gizlilik Kontrolü',{exact:true}))
  must(await page.getByText('QA admin',{exact:false}).count()===0,'Announcement publisher visible to student')
  checks.push('announcement publisher hidden from student')
  await page.getByRole('button',{name:'Sorumluluklarım',exact:true}).click()
  await waitVisible(page.getByRole('heading',{name:'Sorumluluklarım',exact:true}))
  await waitVisible(page.getByRole('combobox',{name:'Ders oturumu'}))
  must(await page.getByRole('combobox',{name:'Ders oturumu'}).inputValue()===date,'Current attendance not selected')
  await waitVisible(page.getByRole('button',{name:'Katıldı',exact:true}).first())
  await page.getByRole('button',{name:'Katıldı',exact:true}).first().click()
  await page.getByRole('button',{name:'Katılmadı',exact:true}).last().click()
  await page.getByRole('button',{name:'Yoklamayı kaydet',exact:true}).click()
  await page.getByText('2/2 öğrenci kaydedildi.',{exact:false}).waitFor({timeout:30000})
  must(await count('yoklamalar',{ders_id:lesson.id,tarih:date})===2,'Attendance not saved')
  checks.push('responsible attendance saved once; locked records')
  await page.getByRole('button',{name:'Okuma planı',exact:true}).click()
  await waitVisible(page.getByLabel('Ne okunacak?'))
  await page.getByLabel('Ne okunacak?').fill('15. cüz — QA kontrolü')
  await page.getByRole('button',{name:'Okuma bilgisini kaydet',exact:true}).click()
  await waitVisible(page.getByRole('button',{name:'Okuma bilgisini kaldır',exact:true}))
  must(await count('ders_okumalari',{ders_id:lesson.id,tarih:date})===1,'Reading not saved')
  checks.push('responsible reading write with actual RLS')
  await page.getByRole('button',{name:'Dersler',exact:true}).click()
  await page.getByRole('heading',{name:'Sorumluluklarım',exact:true}).waitFor({state:'hidden',timeout:30000})
  await page.getByRole('button',{name:'Program',exact:true}).click()
  await waitVisible(page.getByText('15. cüz — QA kontrolü',{exact:true}))
  checks.push('dated reading visible on student schedule')
  await page.getByRole('combobox',{name:'Görünüm'}).selectOption('dark')
  must(await page.locator('html').evaluate(el=>el.classList.contains('dark')),'Dark theme failed')
  await page.route('**/auth/v1/user', async route => { await new Promise(resolve => setTimeout(resolve, 600)); await route.continue() })
  await page.goto(`${base}/giris`)
  await expect(page.getByRole('combobox',{name:'Görünüm'})).toHaveCount(0)
  await page.waitForURL('**/ogrenci',{timeout:45000})
  must(await page.locator('html').evaluate(el=>el.classList.contains('dark')),'Theme was not retained')
  checks.push('remembered session redirects before form; dark preference retained')
  const peerContext=await browser.newContext({viewport:{width:320,height:844}})
  const peerPage=await login(peerContext,peer,'ogrenci')
  await waitVisible(peerPage.getByText('15. cüz — QA kontrolü',{exact:true}))
  must(await peerPage.getByRole('button',{name:'Sorumluluklarım',exact:true}).count()===0,'Peer sees responsible menu')
  checks.push('ordinary student reading visibility without responsible controls')
  const adminContext=await browser.newContext({viewport:{width:1440,height:900}})
  const adminPage=await login(adminContext,admin,'admin')
  await waitVisible(adminPage.getByRole('heading',{name:'Öğrenciler',exact:true}))
  await adminPage.getByRole('navigation',{name:'Yönetim bölümleri'}).getByRole('button',{name:'Dersler',exact:true}).click()
  await waitVisible(adminPage.getByRole('button',{name:'Okuma planı',exact:true}))
  await adminPage.getByRole('button',{name:'Okuma planı',exact:true}).click()
  const reading=adminPage.getByRole('region',{name:'QA Meal okuma planı'})
  await reading.getByLabel('Ders tarihi').fill(date)
  await waitVisible(reading.getByLabel('Ne okunacak?'))
  await reading.getByLabel('Ne okunacak?').fill('16. cüz — QA yönetici kontrolü')
  await reading.getByRole('button',{name:'Okuma bilgisini kaydet',exact:true}).click()
  await expect(reading.getByRole('button',{name:'Okuma bilgisini kaydet',exact:true})).toBeEnabled({timeout:30000})
  const saved=await db.from('ders_okumalari').select('icerik').eq('ders_id',lesson.id).eq('tarih',date).single()
  must(saved.data?.icerik==='16. cüz — QA yönetici kontrolü','Admin reading update failed')
  checks.push('program admin can update responsible reading')
  await adminPage.getByRole('navigation',{name:'Yönetim bölümleri'}).getByRole('button',{name:'Duyurular',exact:true}).click()
  await waitVisible(adminPage.getByRole('heading',{name:'QA Gizlilik Kontrolü',exact:true}))
  must(!(await adminPage.getByRole('heading',{name:'QA Gizlilik Kontrolü',exact:true}).locator('..').innerText()).includes('QA admin'),'Announcement publisher shown on admin card')
  checks.push('announcement publisher hidden on admin card')
  for(const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:900})
    must(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Student viewport overflow')
    await adminPage.setViewportSize({width,height:900})
    must(await adminPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Admin viewport overflow')
  }
  checks.push('student/admin responsive layout 320–1440px')
  must(!publisherPayloadLeaked,'Announcement API contains publisher fields')
  checks.push('announcement API omits publisher fields')
  must(errors.length===0,`Browser errors: ${errors.join('; ')}`)
  console.log(JSON.stringify({ok:true,base,checks}))
} finally {
  await browser?.close()
  const cleanupErrors=[]
  if(program) { const r=await db.from('duyurular').delete().eq('program_id',program.id);if(r.error)cleanupErrors.push(r.error.message) }
  if(classroom) {
    const result=await db.from('dersler').delete().eq('sinif_id',classroom.id)
    if(result.error) cleanupErrors.push(result.error.message)
    const students=await db.from('ogrenciler').delete().eq('sinif_id',classroom.id)
    if(students.error) cleanupErrors.push(students.error.message)
  }
  for(const id of users) {
    const result=await db.auth.admin.deleteUser(id)
    if(result.error) cleanupErrors.push(result.error.message)
    const profile=await db.from('kullanicilar').delete().eq('id',id)
    if(profile.error) cleanupErrors.push(profile.error.message)
  }
  if(classroom) { const r=await db.from('siniflar').delete().eq('id',classroom.id);if(r.error)cleanupErrors.push(r.error.message) }
  if(program) { const r=await db.from('programlar').delete().eq('id',program.id);if(r.error)cleanupErrors.push(r.error.message) }
  if(cleanupErrors.length) { writeFileSync(`/tmp/${run}-cleanup.json`,JSON.stringify({users,program:program?.id,classroom:classroom?.id}),{mode:0o600}); throw new Error(`Test cleanup failed: ${cleanupErrors.join('; ')}`) }
  console.log('Disposable test accounts and records removed.')
}
