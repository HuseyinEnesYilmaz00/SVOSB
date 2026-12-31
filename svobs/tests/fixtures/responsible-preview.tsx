import { createRoot } from 'react-dom/client'
import { SorumlulukPaneli } from '../../src/app/ogrenci/sorumluluk'
import GirisPage from '../../src/app/giris/page'
import { ThemeControl, ThemeManager } from '../../src/components/theme-control'
import { client } from './fake-client'
const screen = new URLSearchParams(location.search).get('screen')
const lesson = { ad: 'Suffa', gun: 'Cuma', saat: '19:30', program: [{ gun: 'Cuma', saat: '19:30' }, { gun: 'Cumartesi', saat: '15:00' }], periyot: '2haftada1', baslangic_tarihi: '2026-10-23' }
createRoot(document.getElementById('root')!).render(<><ThemeManager />{screen === 'login' ? <GirisPage /> : <main className="tema-musab mx-auto max-w-2xl space-y-4 p-3"><div className="flex justify-end"><ThemeControl /></div><SorumlulukPaneli dersler={[{ ders_id: 'suffa', dersler: lesson }, { ders_id: 'siyer', dersler: { ad: 'Siyer', gun: 'Salı', saat: '19:00' } }]} supabase={client as never} /></main>}</>)
