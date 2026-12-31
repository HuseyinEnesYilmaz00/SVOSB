-- Run against the SVOBS data set; all test writes are rolled back.
begin;
select set_config('test.lesson', '20d6d004-eefc-4e41-a985-500cb8340c13', true);
select set_config('request.jwt.claim.sub', o.kullanici_id::text, true) from public.ders_sorumlulari ds join public.ogrenciler o on o.id=ds.ogrenci_id where ds.ders_id=current_setting('test.lesson')::uuid limit 1;
update public.dersler set periyot='haftalik',baslangic_tarihi=null,program=jsonb_build_array(jsonb_build_object('gun','test-other-day','saat','23:59'),jsonb_build_object('gun',(array['Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi','Pazar'])[extract(isodow from now() at time zone 'Europe/Istanbul')::integer],'saat','00:00')) where id=current_setting('test.lesson')::uuid;
set local role authenticated;
do $$
declare lesson uuid:=current_setting('test.lesson')::uuid; today date:=(now() at time zone 'Europe/Istanbul')::date; other uuid;
begin
  if not private.responsible_attendance_window_open(lesson,today) then raise exception 'Second weekday slot should allow attendance'; end if;
  insert into public.ders_oturumlari(ders_id,tarih,durum,iptal_gerekce) values(lesson,today,'iptal','Rollback test');
  if private.responsible_attendance_window_open(lesson,today) then raise exception 'Cancelled lesson allowed attendance'; end if;
  delete from public.ders_oturumlari where ders_id=lesson and tarih=today;
  insert into public.ders_oturumlari(ders_id,tarih,durum,gerceklesen_saat) values(lesson,today,'ek_ders','00:00');
  if not private.responsible_attendance_window_open(lesson,today) then raise exception 'Makeup attendance should be open'; end if;
  select id into other from public.dersler where id not in (select private.lesson_ids(true,true)) limit 1;
  if other is null then raise exception 'Missing unrelated lesson fixture'; end if;
  begin
    insert into public.ders_oturumlari(ders_id,tarih,durum,gerceklesen_saat) values(other,today,'ek_ders','00:00');
    raise exception 'Unrelated lesson write was incorrectly allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
-- No normal weekday matches now: makeup alone must still open its own window.
update public.dersler set program='[{"gun":"Cuma","saat":"23:59"}]'::jsonb where id=current_setting('test.lesson')::uuid;
set local role authenticated;
do $$ begin
  if not private.responsible_attendance_window_open(current_setting('test.lesson')::uuid,(now() at time zone 'Europe/Istanbul')::date) then raise exception 'Off-schedule makeup did not open attendance'; end if;
end $$;
rollback;
