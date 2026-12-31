-- Execute after the reading-plan migration, in a transaction that is rolled back.
select set_config('test.lesson',ds.ders_id::text,true),set_config('test.responsible',o.kullanici_id::text,true),set_config('test.class',o.sinif_id::text,true)
from public.ders_sorumlulari ds join public.ogrenciler o on o.id=ds.ogrenci_id where o.aktif limit 1;
select set_config('test.other_lesson',id::text,true) from public.dersler where sinif_id<>current_setting('test.class')::uuid limit 1;
select set_config('test.student',o.kullanici_id::text,true) from public.ogrenciler o where o.aktif and o.sinif_id=current_setting('test.class')::uuid and not exists(select 1 from public.ders_sorumlulari ds where ds.ogrenci_id=o.id) limit 1;
select set_config('test.admin',id::text,true) from public.kullanicilar where rol='super_admin' limit 1;
select set_config('request.jwt.claim.sub',current_setting('test.responsible'),true);
set local role authenticated;
do $$
begin
  insert into public.ders_okumalari(ders_id,tarih,icerik) values(current_setting('test.lesson')::uuid,'2099-01-01','15. cüz');
  insert into public.ders_okumalari(ders_id,tarih,icerik) values(current_setting('test.lesson')::uuid,'2099-01-01','16. cüz') on conflict(ders_id,tarih) do update set icerik=excluded.icerik;
  if not exists(select 1 from public.ders_okumalari where ders_id=current_setting('test.lesson')::uuid and icerik='16. cüz') then raise exception 'Responsible upsert failed'; end if;
  begin
    insert into public.ders_okumalari(ders_id,tarih,icerik) values(current_setting('test.other_lesson')::uuid,'2099-01-01','Forbidden');
    raise exception 'Unrelated lesson write allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.ders_okumalari set ders_id=current_setting('test.other_lesson')::uuid where ders_id=current_setting('test.lesson')::uuid;
    raise exception 'Moving a reading to another lesson allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.student'),true);
do $$
begin
  if not exists(select 1 from public.ders_okumalari where ders_id=current_setting('test.lesson')::uuid) then raise exception 'Classmate cannot read preparation'; end if;
  update public.ders_okumalari set icerik='Forbidden' where ders_id=current_setting('test.lesson')::uuid;
  if found then raise exception 'Student can update preparation'; end if;
  delete from public.ders_okumalari where ders_id=current_setting('test.lesson')::uuid;
  if found then raise exception 'Student can delete preparation'; end if;
  begin
    insert into public.ders_okumalari(ders_id,tarih,icerik) values(current_setting('test.lesson')::uuid,'2099-01-02','Forbidden');
    raise exception 'Student can insert preparation';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.admin'),true);
do $$
begin
  insert into public.ders_okumalari(ders_id,tarih,icerik) values(current_setting('test.other_lesson')::uuid,'2099-01-01','Admin plan');
  update public.ders_okumalari set icerik='Admin update' where ders_id=current_setting('test.lesson')::uuid;
  if not found then raise exception 'Admin update denied'; end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.student'),true);
do $$ begin
  if exists(select 1 from public.ders_okumalari where ders_id=current_setting('test.other_lesson')::uuid) then raise exception 'Other class data leaked'; end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('test.responsible'),true);
delete from public.ders_okumalari where ders_id=current_setting('test.lesson')::uuid;
do $$ begin
  if exists(select 1 from public.ders_okumalari where ders_id=current_setting('test.lesson')::uuid) then raise exception 'Responsible delete failed'; end if;
end $$;
reset role;
set local role anon;
do $$ begin
  begin
    perform 1 from public.ders_okumalari;
    raise exception 'Anonymous access allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
