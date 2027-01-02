-- Existing alerts are intentionally not backfilled. No browser access to delivery tokens.
create table public.yoklama_mail_isleri (
  uyari_id uuid primary key references public.yoklama_uyarilari(id) on delete cascade,
  token uuid not null default gen_random_uuid(),
  deneme integer not null default 0,
  son_hata text,
  resend_id text,
  sonraki_deneme timestamptz not null default now(),
  bitis timestamptz not null default now() + interval '20 hours'
);
alter table public.yoklama_mail_isleri enable row level security;
revoke all on public.yoklama_mail_isleri from public, anon, authenticated;
grant select, insert, update on public.yoklama_mail_isleri to service_role;

create function public.yoklama_mail_sirala() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if not new.email_gonderildi and new.ders_tarihi >= date '2027-01-02' then
    insert into public.yoklama_mail_isleri(uyari_id) values (new.id);
  end if;
  return new;
end $$;
revoke all on function public.yoklama_mail_sirala() from public,anon,authenticated;
grant execute on function public.yoklama_mail_sirala() to service_role;
create trigger yoklama_mail_sirala after insert on public.yoklama_uyarilari
  for each row execute function public.yoklama_mail_sirala();
