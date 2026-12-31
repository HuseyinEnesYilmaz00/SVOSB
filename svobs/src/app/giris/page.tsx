'use client'

import { loginDestination } from '@/lib/login-destination'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export default function GirisPage() {
  const [oturumDurumu, setOturumDurumu] = useState<'checking' | 'form' | 'redirecting'>('checking')
  const [email, setEmail] = useState('')
  const [sifre, setSifre] = useState('')
  const [hata, setHata] = useState('')
  const [yukleniyor, setYukleniyor] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    let aktif = true
    async function mevcutOturumuAc() {
      try {
        const { data: { user }, error } = await supabase.auth.getUser()
        if (!aktif) return
        if (!user) {
          if (error && error.name !== 'AuthSessionMissingError') setHata('Kayıtlı oturum doğrulanamadı. Yeniden giriş yapabilirsin.')
          setOturumDurumu('form')
          return
        }
        const destination = await loginDestination(supabase, user.id)
        if (!aktif) return
        if (destination.path) {
          setOturumDurumu('redirecting')
          router.replace(destination.path)
          return
        }
        if (destination.invalid) await supabase.auth.signOut({ scope: 'local' })
        if (aktif) { setHata(destination.error); setOturumDurumu('form') }
      } catch {
        if (aktif) { setHata('Oturum kontrol edilemedi. Yeniden giriş yapabilirsin.'); setOturumDurumu('form') }
      }
    }
    void mevcutOturumuAc()
    return () => { aktif = false }
  }, [router, supabase])

  async function girisYap() {
    if (yukleniyor || oturumDurumu !== 'form') return
    setYukleniyor(true)
    setHata('')
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: sifre })
      if (error || !data.user) { setHata('Email veya şifre hatalı.'); return }
      const destination = await loginDestination(supabase, data.user.id)
      if (!destination.path) {
        if (destination.invalid) await supabase.auth.signOut({ scope: 'local' })
        setHata(destination.error)
        return
      }
      setOturumDurumu('redirecting')
      router.replace(destination.path)
    } catch { setHata('Giriş sırasında bağlantı hatası oluştu. Lütfen tekrar deneyin.') }
    finally { setYukleniyor(false) }
  }

  if (oturumDurumu !== 'form') return <main className="flex min-h-svh flex-col items-center justify-center gap-4 bg-background px-4 text-foreground">
    <div role="status" aria-live="polite" className="flex items-center gap-3 text-sm text-muted-foreground"><span className="size-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />{oturumDurumu === 'checking' ? 'Oturum kontrol ediliyor…' : 'Hesabın açılıyor…'}</div>
  </main>

  return (
    <main className="min-h-svh bg-background flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center gap-2 mb-8 text-center">
          <div className="w-32 h-32 flex items-center justify-center">
            <img
              src="/sv-logo.png"
              alt="Siyer Vakfı"
              className="w-full h-full object-contain brightness-0 dark:invert transform scale-[1.1] translate-y-1"
            />
          </div>
          <div className="-translate-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Öğrenci Bilgilendirme Sistemi
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Hesabınıza giriş yaparak devam ve sınav notlarınızı görüntüleyin.
            </p>
          </div>
        </div>

        <Card className="p-6">
          <form onSubmit={e => { e.preventDefault(); void girisYap() }} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">E-posta</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ornek@eposta.com"
                autoComplete="email"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="password">Şifre</Label>
              <Input
                id="password"
                type="password"
                value={sifre}
                onChange={(e) => setSifre(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
              />
            </div>

            {hata && (
              <p role="alert" className="text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg">
                {hata}
              </p>
            )}

            <Button
              type="submit"
              disabled={yukleniyor}
              className="w-full"
            >
              {yukleniyor ? 'Giriş yapılıyor...' : 'Giriş Yap'}
            </Button>

            <button
             type="button"
             onClick={() => router.push('/sifremi-unuttum')}
             className="text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
              Şifremi unuttum
            </button>
          </form>
        </Card>

        <p className="text-xs text-muted-foreground text-center mt-6">
          Giriş bilgileriniz program yönetimi tarafından oluşturulur.
          Sorun yaşıyorsanız program yöneticinizle iletişime geçin.
        </p>
      </div>
    </main>
  )
}
