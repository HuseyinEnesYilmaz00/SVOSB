-- Date-specific preparation notes, independent of graded assignments.
create table public.ders_okumalari (
  ders_id uuid not null references public.dersler(id) on delete cascade,
  tarih date not null,
  icerik text not null check (char_length(btrim(icerik)) between 1 and 2000),
  primary key (ders_id, tarih)
);
alter table public.ders_okumalari enable row level security;
revoke all on public.ders_okumalari from anon, authenticated;
grant select, insert, update, delete on public.ders_okumalari to authenticated;
grant all on public.ders_okumalari to service_role;
create policy scoped_read on public.ders_okumalari for select to authenticated
  using (
    ders_id in (select private.lesson_ids(false, true))
    or ders_id in (
      select d.id from public.dersler d
      join public.ogrenciler o on o.sinif_id=d.sinif_id
      where o.kullanici_id=(select auth.uid()) and o.aktif
    )
  );
create policy scoped_insert on public.ders_okumalari for insert to authenticated
  with check (ders_id in (select private.lesson_ids(false, true)));
create policy scoped_update on public.ders_okumalari for update to authenticated
  using (ders_id in (select private.lesson_ids(false, true)))
  with check (ders_id in (select private.lesson_ids(false, true)));
create policy scoped_delete on public.ders_okumalari for delete to authenticated
  using (ders_id in (select private.lesson_ids(false, true)));
