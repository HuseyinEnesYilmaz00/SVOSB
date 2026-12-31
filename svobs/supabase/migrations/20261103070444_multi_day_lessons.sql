-- One logical lesson can meet on several weekdays, at different times.
alter table public.dersler add column program jsonb not null default '[]'::jsonb;
alter table public.dersler add constraint lesson_program_array check (jsonb_typeof(program) = 'array' and jsonb_array_length(program) <= 7);

create or replace function private.responsible_attendance_window_open(lesson_id uuid, attendance_date date)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.dersler d
    join public.ders_sorumlulari ds on ds.ders_id=d.id
    join public.ogrenciler o on o.id=ds.ogrenci_id
    cross join lateral (
      select slot->>'saat' as saat
      from jsonb_array_elements(case when jsonb_array_length(d.program)>0 then d.program else jsonb_build_array(jsonb_build_object('gun',d.gun,'saat',d.saat)) end) slot
      where slot->>'gun' = (array['Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi','Pazar'])[extract(isodow from attendance_date)::integer]
        and (d.baslangic_tarihi is null or attendance_date>=d.baslangic_tarihi)
        and (d.baslangic_tarihi is null or mod(((attendance_date-date_trunc('week',d.baslangic_tarihi::timestamp)::date)/7)::integer,case d.periyot when '2haftada1' then 2 when '3haftada1' then 3 when 'ayda1' then 4 else 1 end)=0)
        and not exists(select 1 from public.ders_oturumlari x where x.ders_id=d.id and x.tarih=attendance_date and x.durum='ek_ders')
      union all
      select x.gerceklesen_saat from public.ders_oturumlari x where x.ders_id=d.id and x.tarih=attendance_date and x.durum='ek_ders'
    ) scheduled
    where d.id=lesson_id and o.kullanici_id=(select auth.uid()) and o.aktif and d.aktif
      and not exists(select 1 from public.ders_oturumlari x where x.ders_id=d.id and x.tarih=attendance_date and x.durum='iptal')
      and now() >= ((attendance_date::text || ' ' || coalesce(nullif(scheduled.saat,''),'23:59'))::timestamp at time zone 'Europe/Istanbul')
      and now() <= ((attendance_date::text || ' ' || coalesce(nullif(scheduled.saat,''),'23:59'))::timestamp at time zone 'Europe/Istanbul') + interval '24 hours'
  );
$$;
revoke all on function private.responsible_attendance_window_open(uuid,date) from public,anon;
grant execute on function private.responsible_attendance_window_open(uuid,date) to authenticated;
-- Existing scoped_insert/update policies on ders_oturumlari already include assigned responsible students.
