import type { createClient } from './supabase'

type Destination = { path: '/admin' | '/ogrenci'; error?: never; invalid?: never } | { path?: never; error: string; invalid?: boolean }
export async function loginDestination(client: ReturnType<typeof createClient>, userId: string): Promise<Destination> {
  const profile = await client.from('kullanicilar').select('rol').eq('id', userId).single()
  if (profile.error || !profile.data) return { error: 'Hesap bilgileri kontrol edilemedi. Lütfen tekrar dene.' }
  if (profile.data.rol === 'super_admin' || profile.data.rol === 'program_admin') return { path: '/admin' }
  if (profile.data.rol !== 'ogrenci') return { error: 'Hesap rolü geçersiz. Yöneticinizle iletişime geçin.', invalid: true }
  const student = await client.from('ogrenciler').select('aktif').eq('kullanici_id', userId).single()
  if (student.error || !student.data) return { error: 'Öğrenci kaydı kontrol edilemedi. Lütfen program yöneticinizle iletişime geçin.' }
  if (student.data.aktif === false) return { error: 'Hesabınız pasife alınmış. Lütfen program yöneticinizle iletişime geçin.', invalid: true }
  return { path: '/ogrenci' }
}
