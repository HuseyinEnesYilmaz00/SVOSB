import { cookies } from 'next/headers'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import admin from '@/lib/supabase/admin'

export async function GET() {
  const db = createServerSupabaseClient(await cookies())
  const { data: { user } } = await db.auth.getUser()
  if (!user) return new Response(null, { status: 401 })
  const { data: student } = await db.from('ogrenciler').select('sinif_id')
    .eq('kullanici_id', user.id).eq('aktif', true).single()
  if (!student?.sinif_id) return new Response(null, { status: 403 })

  // Keep reminder details private. Only return dates for the authenticated student's class.
  const { data, error } = await admin.from('yoklama_uyarilari')
    .select('ders_id,ders_tarihi,dersler!inner(sinif_id)')
    .eq('dersler.sinif_id', student.sinif_id).eq('dersler.aktif', true)
  if (error) return new Response(null, { status: 503 })
  return Response.json(data.map(({ ders_id, ders_tarihi }) => ({ ders_id, tarih: ders_tarihi })),
    { headers: { 'Cache-Control': 'private, no-store' } })
}
