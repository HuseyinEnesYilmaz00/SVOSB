-- One-off production repair. Abort rather than lose any related record.
begin;
lock table public.dersler in share row exclusive mode;
do $$
declare
  keep_id uuid := '20d6d004-eefc-4e41-a985-500cb8340c13';
  old_id uuid := '4a7b7dca-f735-4eba-baba-60ef1618f3c8';
  before_attendance jsonb;
  after_attendance jsonb;
  ref record;
begin
  if not exists(select 1 from public.dersler where id=old_id) then
    raise exception 'Source lesson missing; merge was already applied or data changed';
  end if;
  if not exists(select 1 from public.dersler a join public.dersler b on a.sinif_id=b.sinif_id and a.ad=b.ad and a.periyot=b.periyot where a.id=keep_id and b.id=old_id and a.ad='Suffa' and date_trunc('week',a.baslangic_tarihi::timestamp)=date_trunc('week',b.baslangic_tarihi::timestamp)) then
    raise exception 'Lesson identities or recurrence changed';
  end if;
  for ref in select distinct conrelid::regclass as tbl from pg_constraint where contype='f' and confrelid='public.dersler'::regclass order by 1 loop
    execute format('lock table %s in share row exclusive mode',ref.tbl);
  end loop;
  select jsonb_agg(to_jsonb(y)-'ders_id' order by id) into before_attendance from public.yoklamalar y where ders_id in (keep_id,old_id);
  update public.dersler set program=(select jsonb_agg(jsonb_build_object('gun',gun,'saat',saat) order by baslangic_tarihi) from public.dersler where id in (keep_id,old_id)) where id=keep_id;
  -- A single student assigned to both copies retains one responsibility.
  delete from public.ders_sorumlulari a using public.ders_sorumlulari b where a.ders_id=old_id and b.ders_id=keep_id and a.ogrenci_id=b.ogrenci_id;
  for ref in select distinct conrelid::regclass as tbl from pg_constraint where contype='f' and confrelid='public.dersler'::regclass loop
    execute format('update %s set ders_id=$1 where ders_id=$2',ref.tbl) using keep_id,old_id;
  end loop;
  select jsonb_agg(to_jsonb(y)-'ders_id' order by id) into after_attendance from public.yoklamalar y where ders_id=keep_id;
  if before_attendance is distinct from after_attendance then raise exception 'Attendance preservation failed'; end if;
  delete from public.dersler where id=old_id;
end $$;
commit;
