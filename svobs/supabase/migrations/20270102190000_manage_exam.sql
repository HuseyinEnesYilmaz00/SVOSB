-- Keep exam and grade metadata consistent in one transaction under existing RLS.
create or replace function public.manage_exam(
  p_exam uuid, p_from uuid, p_target uuid, p_fields jsonb, p_count integer, p_delete boolean
) returns void language plpgsql security invoker set search_path = '' as $$
declare
  affected integer;
begin
  perform 1 from public.sinavlar where id=p_exam and ders_id=p_from for update;
  if not found then raise exception 'Sınav bulunamadı veya değişti.'; end if;

  if p_delete then
    delete from public.notlar where sinav_id=p_exam and ders_id=p_from;
    get diagnostics affected = row_count;
    if affected is distinct from p_count or exists(select 1 from public.notlar where sinav_id=p_exam)
      then raise exception 'Notlar değişti. Sayfayı yenileyin.'; end if;
    delete from public.sinavlar where id=p_exam and ders_id=p_from;
    if not found then raise exception 'Sınav silinemedi.'; end if;
  else
    if not exists(select 1 from public.dersler a join public.dersler b using(sinif_id)
      where a.id=p_from and b.id=p_target) or coalesce(trim(p_fields->>'baslik'),'')=''
      or nullif(p_fields->>'tarih','') is null then raise exception 'Ders, başlık veya tarih geçersiz.'; end if;
    update public.sinavlar set ders_id=p_target, baslik=trim(p_fields->>'baslik'),
      tarih=(p_fields->>'tarih')::date, saat=nullif(p_fields->>'saat',''),
      konum=nullif(p_fields->>'konum',''), aciklama=nullif(p_fields->>'aciklama','')
      where id=p_exam and ders_id=p_from;
    if not found then raise exception 'Sınav güncellenemedi.'; end if;
    update public.notlar set ders_id=p_target, baslik=trim(p_fields->>'baslik'),
      tarih=(p_fields->>'tarih')::date where sinav_id=p_exam and ders_id=p_from;
    get diagnostics affected = row_count;
    if affected is distinct from p_count then raise exception 'Notlar değişti. Sayfayı yenileyin.'; end if;
  end if;
end $$;
revoke all on function public.manage_exam(uuid,uuid,uuid,jsonb,integer,boolean) from public,anon;
grant execute on function public.manage_exam(uuid,uuid,uuid,jsonb,integer,boolean) to authenticated;
