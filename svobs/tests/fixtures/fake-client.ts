const scenario = new URLSearchParams(location.search).get('auth') || 'none'
type Row = Record<string, unknown>
const sessions: Row[] = [{ ders_id: 'suffa', tarih: '2026-11-08', durum: 'ek_ders', gerceklesen_saat: '11:00' }, { ders_id: 'suffa', tarih: '2026-11-20', durum: 'iptal', iptal_gerekce: 'Program değişikliği' }]
const attendance: Row[] = [{ id: 'existing', ders_id: 'suffa', tarih: '2026-11-06', ogrenci_id: 'one', durum: 'katildi' }]
const readings: Row[] = [{ ders_id: 'suffa', tarih: '2026-11-06', icerik: '15. cüz' }]
const writes: Row[] = []
Object.assign(window, { testWrites: writes, testNavigation: [] })
export const client = {
  auth: {
    async getUser() { await new Promise(resolve => setTimeout(resolve, 400)); if (scenario === 'network') throw new Error('offline'); return { data: { user: ['student', 'admin', 'inactive'].includes(scenario) ? { id: scenario } : null }, error: scenario === 'expired' ? { name: 'AuthApiError' } : { name: 'AuthSessionMissingError' } } },
    async signInWithPassword() { writes.push({ operation: 'login' }); return { data: { user: { id: 'student' } }, error: null } },
    async signOut() { writes.push({ operation: 'logout' }); return { error: null } },
  },
  from(table: string) {
    let operation = 'read', single = false
    let payload: Row | Row[] = {}
    const filters: Row = {}
    const query = {
      select() { return query }, eq(key: string, value: unknown) { filters[key] = value; return query }, in() { return query }, order() { return query },
      single() { single = true; return query }, maybeSingle() { single = true; return query },
      insert(value: Row | Row[]) { operation = 'insert'; payload = value; return query },
      upsert(value: Row) { operation = 'upsert'; payload = value; return query },
      delete() { operation = 'delete'; return query },
      then(resolve: (result: unknown) => unknown) {
        return Promise.resolve().then(() => {
          let rows: Row[] = []
          if (table === 'dersler') rows = [{ sinif_id: 'class' }]
          if (table === 'ogrenciler') rows = single ? [{ aktif: scenario !== 'inactive' }] : [{ id: 'one', numara: 1, kullanici_id: 'user1' }, { id: 'two', numara: 2, kullanici_id: 'user2' }]
          if (table === 'kullanicilar') rows = single ? [{ rol: scenario === 'admin' ? 'program_admin' : 'ogrenci' }] : [{ id: 'user1', ad: 'Ahmet', soyad: 'Yılmaz' }, { id: 'user2', ad: 'Mehmet', soyad: 'Kaya' }]
          const target = table === 'ders_oturumlari' ? sessions : table === 'yoklamalar' ? attendance : table === 'ders_okumalari' ? readings : null
          if (target) {
            const matches = (row: Row) => Object.entries(filters).every(([key, value]) => row[key] === value)
            if (operation !== 'read') {
              const values = Array.isArray(payload) ? payload : [payload]
              if (operation === 'upsert') { const index = target.findIndex(row => row.ders_id === values[0].ders_id && row.tarih === values[0].tarih); if (index >= 0) target.splice(index, 1) }
              if (operation === 'delete') { for (let i = target.length - 1; i >= 0; i--) if (matches(target[i])) target.splice(i, 1) }
              else for (const value of values) target.push({ id: `new-${writes.length}`, ...value })
              writes.push({ table, operation, payload })
              rows = values
            } else rows = target.filter(matches)
          }
          return resolve({ data: single ? rows[0] || null : rows, error: null })
        })
      },
    }
    return query
  },
}
export function createClient() { return client }
