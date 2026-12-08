-- 0013: Datele pentru Dashboard (Admini).
-- Se rulează o singură dată, în Supabase > SQL Editor, după 0012, ÎNAINTE de codul care o folosește.
--
-- Dashboard-ul folosește listele deja existente (lista_coruri, lista_dirijori). Lipsea doar
-- repartiția coriștilor pe vârste, pentru graficul „Coriști pe vârste”.
-- Funcția întoarce DOAR numere (câți coriști de o anumită vârstă are fiecare cor), fără nume sau
-- date de naștere, și doar pentru Admini (Admin General și reprezentanți), la fel ca lista corurilor.
-- Coriștii scoși din cor nu se numără; ciornele nu apar.

drop function if exists public.statistici_coristi();
create or replace function public.statistici_coristi()
returns table (cor_id uuid, varsta int, nr int, noi_30_zile int)
language plpgsql stable security definer set search_path = public as
$$
begin
  if coalesce(public.rol_curent(), '') not in ('admin_general','reprezentant_zonal') then
    raise exception 'Doar Adminii văd statisticile';
  end if;
  return query
  select k.cor_id,
         extract(year from age(k.data_nasterii))::int,
         count(*)::int,
         count(*) filter (where k.adaugat_la >= now() - interval '30 days')::int
  from public.coristi k
  join public.coruri c on c.id = k.cor_id and c.status <> 'ciorna'
  where k.stare <> 'scos' and k.data_nasterii is not null
  group by k.cor_id, 2;
end;
$$;

revoke all on function public.statistici_coristi() from public, anon;
grant execute on function public.statistici_coristi() to authenticated;
