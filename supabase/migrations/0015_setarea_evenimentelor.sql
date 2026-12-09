-- 0015: Setarea evenimentelor, înscrierile, jurizarea și clasamentul.
-- Se rulează o singură dată, în Supabase (proiectul cantus-mundi) > SQL Editor, după 0014 și după backup,
-- ÎNAINTE de codul care o folosește. Doar ADAUGĂ tabele și funcții; nu schimbă datele existente.
--
-- Pe scurt:
--  • datele venite din HUB (evenimente) rămân neatinse; tot ce adaugă Cantus stă în tabele separate,
--    legate de eveniment, pe care o nouă trimitere din HUB nu le modifică;
--  • evenimentele naționale (Forum, Symphonia, fără județ) le setează doar Adminul General; restul,
--    reprezentantul regiunii gazdă (și Adminul General). Reprezentanții celorlalte regiuni deschise
--    văd evenimentul și gestionează doar corurile din regiunea lor;
--  • moduri: înscrieri deschise / reprezentantul alege corurile / doar informativ / pentru dirijori;
--  • vizibilitate în piramidă: regiuni → județe → tip de cor → detalii (activitate, mediu, coriști, vârstă, repertoriu);
--  • etapa se mută manual sau singură, după date (deschiderea și termenul înscrierilor, plafon, ziua evenimentului);
--  • dirijorii văd evenimentul doar după publicare și doar dacă unul din corurile lor se încadrează;
--  • jurizare (opțională): juriu din reprezentanți, notă 0–10 cu zecimale, note doar interne, clasament;
--  • materialul video are de la început două surse: „link” (TEMPORAR, doar pentru teste) și „fișier”
--    (încărcat în Drive-ul organizației, într-un lot următor). Vezi docs/IGIENA-TEHNICA.md, „Înainte de lansare”.
--  • toate scrierile trec prin funcții verificate; înscrierile și notele nu se citesc direct din tabele.

-- ============ 1. Notificările pot indica un eveniment ============
alter table public.notificari add column if not exists eveniment_id uuid references public.evenimente(id) on delete cascade;

-- ============ 2. Tabele ============
create table if not exists public.evenimente_setari (
  eveniment_id uuid primary key references public.evenimente(id) on delete cascade,
  mod text not null default 'inscrieri' check (mod in ('inscrieri','asignare','informativ','dirijori')),
  descriere text check (length(descriere) <= 2000),
  criterii jsonb not null default '{}',              -- regiuni, judete, tipuri, activitate, mediu, coristi_min/max, varsta_min/max, repertoriu
  max_coruri int check (max_coruri > 0),             -- la „pentru dirijori”: numărul maxim de dirijori
  max_coristi_cor int check (max_coristi_cor > 0),
  max_coristi_total int check (max_coristi_total > 0),
  inchide_la_plafon boolean not null default true,
  inscrieri_de_la date,
  inscrieri_pana_la date,
  confirmari_pana_la date,
  jurizare boolean not null default false,
  note_pana_la date,
  etapa text not null default 'anuntat' check (etapa in
    ('anuntat','inscrieri','inscrieri_inchise','jurizare','confirmate','desfasurare','incheiat','amanat','anulat')),
  publicare_la timestamptz,                          -- null = în pregătire; în viitor = publicare programată
  data_anterioara date,                              -- data dinainte, dacă HUB-ul a schimbat-o după publicare
  deschis_de uuid references public.profile(id) on delete set null,
  deschis_la timestamptz not null default now(),
  actualizat_de uuid references public.profile(id) on delete set null,
  actualizat_la timestamptz not null default now()
);

create table if not exists public.evenimente_juriu (
  eveniment_id uuid not null references public.evenimente(id) on delete cascade,
  profil_id uuid not null references public.profile(id) on delete cascade,
  adaugat_de uuid references public.profile(id) on delete set null,
  adaugat_la timestamptz not null default now(),
  primary key (eveniment_id, profil_id)
);

-- O înscriere = un cor la un eveniment (sau un dirijor, la evenimentele „pentru dirijori”).
-- Stări: inscris (s-a înscris singur) · asignat / acceptat / refuzat (ales de reprezentant) · retras ·
--        selectat / neselectat (decizia finală a reprezentantului). Participă: selectat sau acceptat.
create table if not exists public.evenimente_inscrieri (
  id uuid primary key default gen_random_uuid(),
  eveniment_id uuid not null references public.evenimente(id) on delete cascade,
  cor_id uuid references public.coruri(id) on delete cascade,
  dirijor_id uuid references public.profile(id) on delete set null,
  stare text not null check (stare in ('inscris','asignat','acceptat','refuzat','retras','selectat','neselectat')),
  coristi uuid[] not null default '{}',
  video_sursa text check (video_sursa in ('link','fisier')),
  video_link text check (length(video_link) <= 500),
  video_fisier text,                                 -- id-ul fișierului din Drive (lotul următor); nu se arată nimănui
  program text check (length(program) <= 1000),
  motiv text check (length(motiv) <= 500),
  creat_la timestamptz not null default now(),
  actualizat_la timestamptz not null default now(),
  actualizat_de uuid references public.profile(id) on delete set null,
  check (cor_id is not null or dirijor_id is not null)
);
create unique index if not exists inscrieri_cor_unic on public.evenimente_inscrieri (eveniment_id, cor_id) where cor_id is not null;
create unique index if not exists inscrieri_dirijor_unic on public.evenimente_inscrieri (eveniment_id, dirijor_id) where cor_id is null;
create index if not exists inscrieri_eveniment on public.evenimente_inscrieri (eveniment_id);

create table if not exists public.evenimente_note (
  inscriere_id uuid not null references public.evenimente_inscrieri(id) on delete cascade,
  jurat_id uuid not null references public.profile(id) on delete cascade,
  nota numeric(4,2) not null check (nota between 0 and 10),
  comentariu text check (length(comentariu) <= 1000),
  actualizat_la timestamptz not null default now(),
  primary key (inscriere_id, jurat_id)
);

-- Reguli: setările și juriul le citesc doar Adminii (direct). Înscrierile și notele: doar prin funcții.
alter table public.evenimente_setari enable row level security;
alter table public.evenimente_juriu enable row level security;
alter table public.evenimente_inscrieri enable row level security;
alter table public.evenimente_note enable row level security;
revoke all on public.evenimente_setari, public.evenimente_juriu, public.evenimente_inscrieri, public.evenimente_note from public, anon, authenticated;
grant select on public.evenimente_setari, public.evenimente_juriu to authenticated;
grant all on public.evenimente_setari, public.evenimente_juriu, public.evenimente_inscrieri, public.evenimente_note to service_role;
drop policy if exists "setari_citire_admini" on public.evenimente_setari;
create policy "setari_citire_admini" on public.evenimente_setari for select to authenticated
  using (coalesce(public.rol_curent(), '') in ('admin_general','reprezentant_zonal'));
drop policy if exists "juriu_citire_admini" on public.evenimente_juriu;
create policy "juriu_citire_admini" on public.evenimente_juriu for select to authenticated
  using (coalesce(public.rol_curent(), '') in ('admin_general','reprezentant_zonal'));

-- ============ 3. Funcții ajutătoare ============
create or replace function public.e_admin_sau_rep() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce(public.rol_curent(), '') in ('admin_general','reprezentant_zonal') $$;

-- Regiunea gazdă (din județul evenimentului). Null = eveniment fără județ sau județ fără regiune.
create or replace function public.regiune_gazda(p_ev uuid) returns uuid
language sql stable security definer set search_path = public as
$$ select j.regiune_id from public.evenimente e join public.judete j on j.id = e.judet_id where e.id = p_ev $$;

-- Național: Forum sau Symphonia, ori fără regiune gazdă. Îl setează doar Adminul General.
create or replace function public.eveniment_national(p_ev uuid) returns boolean
language sql stable security definer set search_path = public as
$$
  select coalesce((select e.tipuri && array['Forum Cantus Mundi','Symphonia Mundi'] from public.evenimente e where e.id = p_ev), true)
      or public.regiune_gazda(p_ev) is null
$$;

-- Cine setează: Adminul General oricând; reprezentantul regiunii gazdă, la evenimentele regionale.
create or replace function public.poate_seta_eveniment(p_ev uuid) returns boolean
language sql stable security definer set search_path = public as
$$
  select public.este_admin() or (
    public.rol_curent() = 'reprezentant_zonal' and not public.eveniment_national(p_ev)
    and exists (select 1 from public.reprezentanti_regiuni rr where rr.profil_id = auth.uid() and rr.regiune_id = public.regiune_gazda(p_ev)))
$$;

create or replace function public.e_jurat(p_ev uuid) returns boolean
language sql stable security definer set search_path = public as
$$
  select public.rol_curent() = 'reprezentant_zonal'
     and exists (select 1 from public.evenimente_juriu where eveniment_id = p_ev and profil_id = auth.uid())
$$;

-- Vede notele și clasamentul: juriul, cine setează evenimentul și Adminul General.
create or replace function public.vede_notele(p_ev uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select public.poate_seta_eveniment(p_ev) or public.e_jurat(p_ev) $$;

-- Regiunea unei înscrieri: a corului sau, la „pentru dirijori”, a județului dirijorului.
create or replace function public.regiune_inscriere(p_inscriere uuid) returns uuid
language sql stable security definer set search_path = public as
$$
  select coalesce(jc.regiune_id, jd.regiune_id)
  from public.evenimente_inscrieri i
  left join public.coruri c on c.id = i.cor_id
  left join public.judete jc on jc.id = c.judet_id
  left join public.profile p on p.id = i.dirijor_id
  left join public.judete jd on jd.id = p.judet_id
  where i.id = p_inscriere
$$;

-- Gestionez o înscriere: cine setează evenimentul, sau reprezentantul regiunii corului (evenimente pe mai multe regiuni).
create or replace function public.gestioneaza_inscriere(p_inscriere uuid) returns boolean
language sql stable security definer set search_path = public as
$$
  select public.poate_seta_eveniment((select eveniment_id from public.evenimente_inscrieri where id = p_inscriere))
      or (public.rol_curent() = 'reprezentant_zonal' and exists (
            select 1 from public.reprezentanti_regiuni rr
            where rr.profil_id = auth.uid() and rr.regiune_id = public.regiune_inscriere(p_inscriere)))
$$;

-- Corurile confirmate și nivelurile piramidei pe care le trec (n1 regiune, n2 județ, n3 tip, n4 detalii).
-- O listă goală la un nivel = fără restricție. Folosită de estimare, de vizibilitate și la înscriere.
create or replace function public.coruri_dupa_criterii(p_criterii jsonb, p_cor uuid default null)
returns table (
  cor_id uuid, denumire text, judet_id int, judet text, regiune_id uuid, regiune text, tip_formatie text,
  activitate text, mediu text, nr_coristi int, media_varsta numeric,
  dirijor_id uuid, dirijor text, dirijor_activ boolean, n1 boolean, n2 boolean, n3 boolean, n4 boolean
)
language sql stable security definer set search_path = public as
$$
  with k as (
    select
      array(select x::uuid from jsonb_array_elements_text(coalesce(p_criterii->'regiuni', '[]')) x) as reg,
      array(select x::int from jsonb_array_elements_text(coalesce(p_criterii->'judete', '[]')) x) as jud,
      array(select x from jsonb_array_elements_text(coalesce(p_criterii->'tipuri', '[]')) x) as tip,
      array(select x from jsonb_array_elements_text(coalesce(p_criterii->'activitate', '[]')) x) as act,
      array(select x from jsonb_array_elements_text(coalesce(p_criterii->'mediu', '[]')) x) as med,
      array(select x from jsonb_array_elements_text(coalesce(p_criterii->'repertoriu', '[]')) x) as rep,
      (p_criterii->>'coristi_min')::int as cmin, (p_criterii->>'coristi_max')::int as cmax,
      (p_criterii->>'varsta_min')::numeric as vmin, (p_criterii->>'varsta_max')::numeric as vmax
  ), b as (
    select c.id, c.denumire, c.judet_id, j.nume as jn, j.regiune_id as rid, r.nume as rn, c.tip_formatie,
           c.activitate, c.mediu, c.repertoriu,
           (select count(*)::int from public.coristi s where s.cor_id = c.id and s.stare = 'confirmat') as nr,
           (select round(avg(extract(year from age(s.data_nasterii))), 1) from public.coristi s
             where s.cor_id = c.id and s.stare = 'confirmat' and s.data_nasterii is not null) as mv,
           d.profil_id as did, nullif(concat_ws(' ', p.prenume, p.nume), '') as dn, coalesce(p.status = 'aprobat', false) as da
    from public.coruri c
    left join public.judete j on j.id = c.judet_id
    left join public.regiuni r on r.id = j.regiune_id
    left join public.coruri_dirijori d on d.cor_id = c.id and d.principal
    left join public.profile p on p.id = d.profil_id
    where c.status = 'confirmat' and (p_cor is null or c.id = p_cor)
  ), n as (
    select b.*,
      (cardinality(k.reg) = 0 or b.rid = any (k.reg)) as t1,
      (cardinality(k.jud) = 0 or b.judet_id = any (k.jud)) as t2,
      (cardinality(k.tip) = 0 or b.tip_formatie = any (k.tip)) as t3,
      ((cardinality(k.act) = 0 or b.activitate = any (k.act))
        and (cardinality(k.med) = 0 or b.mediu = any (k.med))
        and (k.cmin is null or b.nr >= k.cmin) and (k.cmax is null or b.nr <= k.cmax)
        and (k.vmin is null or coalesce(b.mv >= k.vmin, false)) and (k.vmax is null or coalesce(b.mv <= k.vmax, false))
        and (cardinality(k.rep) = 0 or b.repertoriu && k.rep)) as t4
    from b, k
  )
  select id, denumire, judet_id, jn, rid, rn, tip_formatie, activitate, mediu, nr, mv, did, dn, da,
         t1, t1 and t2, t1 and t2 and t3, t1 and t2 and t3 and t4
  from n
$$;

-- Estimarea din pasul „Cine vede evenimentul” (doar Admini).
create or replace function public.estimeaza_coruri(p_criterii jsonb)
returns table (
  cor_id uuid, denumire text, judet_id int, judet text, regiune_id uuid, regiune text, tip_formatie text,
  activitate text, mediu text, nr_coristi int, media_varsta numeric,
  dirijor_id uuid, dirijor text, dirijor_activ boolean, n1 boolean, n2 boolean, n3 boolean, n4 boolean
)
language plpgsql stable security definer set search_path = public as
$$
begin
  if not public.e_admin_sau_rep() then raise exception 'Doar Adminii folosesc estimarea'; end if;
  return query select * from public.coruri_dupa_criterii(p_criterii);
end;
$$;

create or replace function public.cor_eligibil(p_ev uuid, p_cor uuid) returns boolean
language sql stable security definer set search_path = public as
$$
  select coalesce((select x.n4 from public.evenimente_setari s, public.coruri_dupa_criterii(s.criterii, p_cor) x
                   where s.eveniment_id = p_ev), false)
$$;

-- Ordinea etapelor. „nesetat” = venit din HUB, încă nesetat; „pregatire” = setat, nepublicat.
create or replace function public.rang_etapa(p text) returns int
language sql immutable as
$$
  select case p when 'pregatire' then 0 when 'anuntat' then 1 when 'inscrieri' then 2 when 'inscrieri_inchise' then 3
    when 'jurizare' then 4 when 'confirmate' then 5 when 'desfasurare' then 6 when 'incheiat' then 7 end
$$;

-- Etapa de acum: cea mutată manual sau, dacă datele au avansat-o, cea dată de calendar.
create or replace function public.etapa_eveniment(p_ev uuid) returns text
language plpgsql stable security definer set search_path = public as
$$
declare e record; s record; r int; v_active int;
begin
  select * into e from public.evenimente where id = p_ev;
  if not found then return null; end if;
  select * into s from public.evenimente_setari where eveniment_id = p_ev;
  if e.anulat then return 'anulat'; end if;
  if not found then return 'nesetat'; end if;
  if s.etapa in ('amanat','anulat') then return s.etapa; end if;
  if s.publicare_la is null or s.publicare_la > now() then return 'pregatire'; end if;

  r := greatest(public.rang_etapa(s.etapa), 1);
  if s.mod in ('inscrieri','dirijori') and r < 5 then
    if s.inscrieri_de_la is null or s.inscrieri_de_la <= current_date then r := greatest(r, 2); end if;
    if s.inscrieri_pana_la is not null and s.inscrieri_pana_la < current_date then r := greatest(r, 3); end if;
    if r = 2 and s.inchide_la_plafon and s.max_coruri is not null then
      select count(*) into v_active from public.evenimente_inscrieri where eveniment_id = p_ev and stare in ('inscris','selectat');
      if v_active >= s.max_coruri then r := 3; end if;
    end if;
    if r = 3 and s.jurizare then r := 4; end if;
  end if;
  if e.data is not null and e.data = current_date then r := greatest(r, 6); end if;
  if e.data is not null and e.data < current_date then r := 7; end if;
  return (array['anuntat','inscrieri','inscrieri_inchise','jurizare','confirmate','desfasurare','incheiat'])[r];
end;
$$;

-- Corurile la care sunt dirijor (principal sau secundar).
create or replace function public.corurile_mele() returns setof uuid
language sql stable security definer set search_path = public as
$$ select cor_id from public.coruri_dirijori where profil_id = auth.uid() $$;

-- Regiunea mea sau a unuia din corurile mele e printre regiunile evenimentului (listă goală = toată țara).
create or replace function public.dirijor_in_regiuni(p_criterii jsonb) returns boolean
language sql stable security definer set search_path = public as
$$
  with reg as (select array(select x::uuid from jsonb_array_elements_text(coalesce(p_criterii->'regiuni', '[]')) x) as r)
  select cardinality(reg.r) = 0 or exists (
    select 1 from public.judete j where j.regiune_id = any (reg.r) and (
      j.id = (select judet_id from public.profile where id = auth.uid())
      or j.id in (select c.judet_id from public.coruri c where c.id in (select public.corurile_mele()))))
  from reg
$$;

-- Ce vede un dirijor: doar evenimente publicate; la „înscrieri” dacă un cor de-al lui se încadrează;
-- la „aleg eu corurile” doar dacă i-a fost asignat un cor; la informativ / pentru dirijori, după regiune.
create or replace function public.eveniment_vizibil_dirijor(p_ev uuid) returns boolean
language plpgsql stable security definer set search_path = public as
$$
declare s record; v_et text;
begin
  if public.rol_curent() is distinct from 'dirijor' then return false; end if;
  v_et := public.etapa_eveniment(p_ev);
  if v_et is null or v_et in ('nesetat','pregatire') then return false; end if;
  select * into s from public.evenimente_setari where eveniment_id = p_ev;
  if s.publicare_la is null or s.publicare_la > now() then return false; end if;
  if exists (select 1 from public.evenimente_inscrieri i where i.eveniment_id = p_ev
             and (i.cor_id in (select public.corurile_mele()) or (i.cor_id is null and i.dirijor_id = auth.uid()))) then
    return true;
  end if;
  if s.mod = 'asignare' then return false; end if;
  if s.mod = 'inscrieri' then
    return exists (select 1 from public.corurile_mele() m(id) where public.cor_eligibil(p_ev, m.id));
  end if;
  return public.dirijor_in_regiuni(s.criterii);
end;
$$;

-- Calendarul: Adminii văd tot; dirijorii doar ce le e vizibil (înainte, oricine cu cont vedea tot).
drop policy if exists "evenimente_citire" on public.evenimente;
create policy "evenimente_citire" on public.evenimente for select to authenticated
  using (public.e_admin_sau_rep() or public.eveniment_vizibil_dirijor(id));

-- Notificare către o listă de conturi (fără dubluri, fără conturi inactive).
create or replace function public.notifica_eveniment(p_dest uuid[], p_tip text, p_ev uuid, p_text text) returns void
language sql security definer set search_path = public as
$$
  insert into public.notificari (destinatar, tip, eveniment_id, text)
  select distinct p.id, p_tip, p_ev, p_text from public.profile p where p.id = any (p_dest) and p.status = 'aprobat'
$$;

-- Cine răspunde de eveniment: cine l-a deschis + reprezentanții regiunii gazdă (sau Adminii, la cele naționale).
create or replace function public.responsabili_eveniment(p_ev uuid) returns uuid[]
language sql stable security definer set search_path = public as
$$
  select array(
    select deschis_de from public.evenimente_setari where eveniment_id = p_ev and deschis_de is not null
    union
    select rr.profil_id from public.reprezentanti_regiuni rr
      where not public.eveniment_national(p_ev) and rr.regiune_id = public.regiune_gazda(p_ev)
    union
    select id from public.profile where public.eveniment_national(p_ev) and rol = 'admin_general' and status = 'aprobat')
$$;

-- Dirijorii unui set de înscrieri (pentru notificări).
create or replace function public.dirijori_inscrieri(p_ev uuid, p_stari text[]) returns uuid[]
language sql stable security definer set search_path = public as
$$
  select array(
    select d.profil_id from public.evenimente_inscrieri i join public.coruri_dirijori d on d.cor_id = i.cor_id
      where i.eveniment_id = p_ev and i.stare = any (p_stari)
    union
    select i.dirijor_id from public.evenimente_inscrieri i
      where i.eveniment_id = p_ev and i.cor_id is null and i.stare = any (p_stari) and i.dirijor_id is not null)
$$;

-- Dirijorii care văd evenimentul la publicare (pentru notificare).
create or replace function public.dirijori_vizati(p_ev uuid) returns uuid[]
language plpgsql stable security definer set search_path = public as
$$
declare s record; v_reg uuid[];
begin
  select * into s from public.evenimente_setari where eveniment_id = p_ev;
  if s.mod = 'asignare' then return public.dirijori_inscrieri(p_ev, array['asignat','acceptat']); end if;
  if s.mod = 'inscrieri' then
    return array(select d.profil_id from public.coruri_dupa_criterii(s.criterii) x
                 join public.coruri_dirijori d on d.cor_id = x.cor_id where x.n4);
  end if;
  v_reg := array(select x::uuid from jsonb_array_elements_text(coalesce(s.criterii->'regiuni', '[]')) x);
  return array(
    select p.id from public.profile p
    where p.rol = 'dirijor' and p.status = 'aprobat' and (
      cardinality(v_reg) = 0
      or exists (select 1 from public.judete j where j.id = p.judet_id and j.regiune_id = any (v_reg))
      or exists (select 1 from public.coruri_dirijori d join public.coruri c on c.id = d.cor_id join public.judete j on j.id = c.judet_id
                 where d.profil_id = p.id and j.regiune_id = any (v_reg))));
end;
$$;

create or replace function public.eticheta_etapa(p text) returns text
language sql immutable as
$$
  select case p when 'pregatire' then 'În pregătire' when 'anuntat' then 'Anunțat' when 'inscrieri' then 'Înscrieri deschise'
    when 'inscrieri_inchise' then 'Înscrieri închise' when 'jurizare' then 'Jurizare' when 'confirmate' then 'Coruri confirmate'
    when 'desfasurare' then 'În desfășurare' when 'incheiat' then 'Încheiat' when 'amanat' then 'Amânat' when 'anulat' then 'Anulat' else p end
$$;

-- ============ 4. Setarea (Admini) ============
-- p: { mod, descriere, criterii{…}, max_coruri, max_coristi_cor, max_coristi_total, inchide_la_plafon,
--      inscrieri_de_la, inscrieri_pana_la, confirmari_pana_la, jurizare, note_pana_la, juriu[uuid],
--      publicare: 'pastreaza'|'nu'|'acum'|'programat', publicare_la }
create or replace function public.salveaza_setari_eveniment(p_ev uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as
$$
declare
  e record; s record; v_mod text; v_jur boolean; v_reg uuid[]; v_jud int[]; v_tip text[]; v_act text[]; v_med text[]; v_rep text[];
  v_cmin int; v_cmax int; v_vmin numeric; v_vmax numeric; v_criterii jsonb; v_gazda uuid; v_juriu uuid[];
  v_de date; v_pana date; v_conf date; v_note date; v_pub text; v_pub_la timestamptz; v_active int; v_era_publicat boolean;
  v_x text;
begin
  if not public.poate_seta_eveniment(p_ev) then
    raise exception 'Doar reprezentantul regiunii gazdă (sau Adminul General) setează acest eveniment. Evenimentele naționale le setează Adminul General.';
  end if;
  select * into e from public.evenimente where id = p_ev;
  if e.anulat then raise exception 'Evenimentul este anulat în HUB și nu se mai poate seta.'; end if;
  select * into s from public.evenimente_setari where eveniment_id = p_ev;
  select count(*) into v_active from public.evenimente_inscrieri where eveniment_id = p_ev and stare in ('inscris','asignat','acceptat','selectat');

  v_mod := coalesce(p->>'mod', 'inscrieri');
  if v_mod not in ('inscrieri','asignare','informativ','dirijori') then raise exception 'Mod de participare necunoscut'; end if;
  if s.mod is not null and s.mod <> v_mod and v_active > 0 then
    raise exception 'Există deja coruri înscrise sau asignate. Modul de participare nu se mai poate schimba.';
  end if;
  v_jur := coalesce((p->>'jurizare')::boolean, false) and v_mod = 'inscrieri';

  -- Criterii (piramida). Regiunea gazdă rămâne mereu bifată la evenimentele regionale.
  v_reg := array(select distinct x::uuid from jsonb_array_elements_text(coalesce(p->'criterii'->'regiuni', '[]')) x);
  if exists (select 1 from unnest(v_reg) r where not exists (select 1 from public.regiuni g where g.id = r)) then raise exception 'Regiune necunoscută'; end if;
  v_gazda := public.regiune_gazda(p_ev);
  if v_gazda is not null and not public.eveniment_national(p_ev) and not (v_gazda = any (v_reg)) then v_reg := v_reg || v_gazda; end if;
  v_jud := array(select distinct x::int from jsonb_array_elements_text(coalesce(p->'criterii'->'judete', '[]')) x);
  if exists (select 1 from unnest(v_jud) j where not exists (
       select 1 from public.judete g where g.id = j and (cardinality(v_reg) = 0 or g.regiune_id = any (v_reg)))) then
    raise exception 'Județele alese trebuie să fie din regiunile bifate';
  end if;
  v_tip := array(select distinct x from jsonb_array_elements_text(coalesce(p->'criterii'->'tipuri', '[]')) x);
  foreach v_x in array v_tip loop if not public.in_lista('tip_formatie', v_x) then raise exception 'Tip de cor necunoscut: %', v_x; end if; end loop;
  v_rep := array(select distinct x from jsonb_array_elements_text(coalesce(p->'criterii'->'repertoriu', '[]')) x);
  foreach v_x in array v_rep loop if not public.in_lista('repertoriu', v_x) then raise exception 'Repertoriu necunoscut: %', v_x; end if; end loop;
  v_act := array(select distinct x from jsonb_array_elements_text(coalesce(p->'criterii'->'activitate', '[]')) x);
  if not v_act <@ array['activ','pasiv','inactiv'] then raise exception 'Status de cor necunoscut'; end if;
  v_med := array(select distinct x from jsonb_array_elements_text(coalesce(p->'criterii'->'mediu', '[]')) x);
  if not v_med <@ array['urban','rural'] then raise exception 'Mediu necunoscut'; end if;
  v_cmin := nullif(p->'criterii'->>'coristi_min', '')::int; v_cmax := nullif(p->'criterii'->>'coristi_max', '')::int;
  v_vmin := nullif(p->'criterii'->>'varsta_min', '')::numeric; v_vmax := nullif(p->'criterii'->>'varsta_max', '')::numeric;
  if v_cmin < 0 or v_cmax < 0 or v_vmin < 0 or v_vmax < 0 then raise exception 'Valorile nu pot fi negative'; end if;
  if v_cmin > v_cmax then raise exception 'Numărul minim de coriști e mai mare decât maximul'; end if;
  if v_vmin > v_vmax then raise exception 'Vârsta minimă e mai mare decât maxima'; end if;
  v_criterii := jsonb_strip_nulls(jsonb_build_object(
    'regiuni', to_jsonb(v_reg), 'judete', to_jsonb(v_jud), 'tipuri', to_jsonb(v_tip), 'activitate', to_jsonb(v_act),
    'mediu', to_jsonb(v_med), 'repertoriu', to_jsonb(v_rep),
    'coristi_min', v_cmin, 'coristi_max', v_cmax, 'varsta_min', v_vmin, 'varsta_max', v_vmax));

  -- Termene
  v_de := nullif(p->>'inscrieri_de_la', '')::date; v_pana := nullif(p->>'inscrieri_pana_la', '')::date;
  v_conf := nullif(p->>'confirmari_pana_la', '')::date; v_note := nullif(p->>'note_pana_la', '')::date;
  if v_de > v_pana then raise exception 'Înscrierile se deschid după termenul limită'; end if;
  if e.data is not null and v_pana > e.data then raise exception 'Termenul de înscriere trece de data evenimentului'; end if;
  if v_conf < v_pana then raise exception 'Confirmările nu pot fi gata înainte de termenul de înscriere'; end if;
  if v_jur and v_note < v_pana then raise exception 'Termenul pentru note nu poate fi înainte de închiderea înscrierilor'; end if;

  -- Juriu: doar reprezentanți zonali activi
  v_juriu := case when v_jur then array(select distinct x::uuid from jsonb_array_elements_text(coalesce(p->'juriu', '[]')) x) else '{}' end;
  if exists (select 1 from unnest(v_juriu) j where not exists (
       select 1 from public.profile g where g.id = j and g.rol = 'reprezentant_zonal' and g.status = 'aprobat')) then
    raise exception 'În juriu pot fi doar reprezentanți zonali activi';
  end if;

  -- Publicare
  v_pub := coalesce(p->>'publicare', 'pastreaza');
  v_era_publicat := s.publicare_la is not null and s.publicare_la <= now();
  v_pub_la := s.publicare_la;
  if v_pub = 'nu' then
    if v_active > 0 then raise exception 'Există coruri înscrise sau asignate; evenimentul nu mai poate fi ascuns dirijorilor.'; end if;
    v_pub_la := null;
  elsif v_pub = 'acum' then
    v_pub_la := case when v_era_publicat then s.publicare_la else now() end;
  elsif v_pub = 'programat' then
    v_pub_la := nullif(p->>'publicare_la', '')::timestamptz;
    if v_pub_la is null or v_pub_la <= now() then raise exception 'Alege o dată de publicare din viitor'; end if;
    if v_era_publicat then raise exception 'Evenimentul este deja publicat'; end if;
  elsif v_pub <> 'pastreaza' then
    raise exception 'Opțiune de publicare necunoscută';
  end if;

  insert into public.evenimente_setari as x (
    eveniment_id, mod, descriere, criterii, max_coruri, max_coristi_cor, max_coristi_total, inchide_la_plafon,
    inscrieri_de_la, inscrieri_pana_la, confirmari_pana_la, jurizare, note_pana_la, publicare_la, deschis_de, actualizat_de)
  values (
    p_ev, v_mod, nullif(trim(p->>'descriere'), ''), v_criterii,
    nullif(p->>'max_coruri', '')::int, nullif(p->>'max_coristi_cor', '')::int, nullif(p->>'max_coristi_total', '')::int,
    coalesce((p->>'inchide_la_plafon')::boolean, true),
    v_de, v_pana, v_conf, v_jur, case when v_jur then v_note end, v_pub_la, auth.uid(), auth.uid())
  on conflict (eveniment_id) do update set
    mod = excluded.mod, descriere = excluded.descriere, criterii = excluded.criterii,
    max_coruri = excluded.max_coruri, max_coristi_cor = excluded.max_coristi_cor, max_coristi_total = excluded.max_coristi_total,
    inchide_la_plafon = excluded.inchide_la_plafon, inscrieri_de_la = excluded.inscrieri_de_la,
    inscrieri_pana_la = excluded.inscrieri_pana_la, confirmari_pana_la = excluded.confirmari_pana_la,
    jurizare = excluded.jurizare, note_pana_la = excluded.note_pana_la, publicare_la = excluded.publicare_la,
    etapa = case when x.mod <> excluded.mod then 'anuntat' else x.etapa end,
    actualizat_de = auth.uid(), actualizat_la = now();

  delete from public.evenimente_juriu where eveniment_id = p_ev and not (profil_id = any (v_juriu));
  insert into public.evenimente_juriu (eveniment_id, profil_id, adaugat_de)
    select p_ev, j, auth.uid() from unnest(v_juriu) j on conflict do nothing;

  -- Publicat chiar acum: anunțăm dirijorii vizați.
  if v_pub = 'acum' and not v_era_publicat then
    perform public.notifica_eveniment(public.dirijori_vizati(p_ev), 'eveniment_publicat', p_ev,
      'Eveniment nou în Calendar: „' || e.nume || '”' || coalesce(' (' || to_char(e.data, 'DD.MM.YYYY') || ')', '') || '.');
  end if;
end;
$$;

-- Mută etapa (manual). Datele pot avansa etapa și singure (vezi etapa_eveniment).
create or replace function public.schimba_etapa_eveniment(p_ev uuid, p_etapa text) returns void
language plpgsql security definer set search_path = public as
$$
declare s record; e record; v_permise text[];
begin
  if not public.poate_seta_eveniment(p_ev) then raise exception 'Doar cine setează evenimentul îi schimbă etapa'; end if;
  select * into s from public.evenimente_setari where eveniment_id = p_ev;
  if not found then raise exception 'Setează întâi evenimentul'; end if;
  if s.publicare_la is null or s.publicare_la > now() then raise exception 'Publică întâi evenimentul; până atunci e în pregătire.'; end if;
  select * into e from public.evenimente where id = p_ev;
  v_permise := case s.mod
    when 'inscrieri' then array['anuntat','inscrieri', case when s.jurizare then 'jurizare' else 'inscrieri_inchise' end,'desfasurare','incheiat','amanat','anulat']
    when 'dirijori' then array['anuntat','inscrieri','inscrieri_inchise','desfasurare','incheiat','amanat','anulat']
    when 'asignare' then array['anuntat','confirmate','desfasurare','incheiat','amanat','anulat']
    else array['anuntat','desfasurare','incheiat','amanat','anulat'] end;
  if not (p_etapa = any (v_permise)) then
    raise exception 'Etapa nu se potrivește acestui eveniment. „Coruri confirmate” se stabilește din selecția finală.';
  end if;
  update public.evenimente_setari set etapa = p_etapa, actualizat_de = auth.uid(), actualizat_la = now() where eveniment_id = p_ev;
  perform public.notifica_eveniment(public.dirijori_inscrieri(p_ev, array['inscris','asignat','acceptat','selectat']), 'eveniment_etapa', p_ev,
    '„' || e.nume || '”: etapa este acum „' || public.eticheta_etapa(public.etapa_eveniment(p_ev)) || '”.');
end;
$$;

-- ============ 5. Citiri pentru Admini ============
-- Pe scurt, pentru fiecare eveniment (lista Calendar).
create or replace function public.rezumat_evenimente()
returns table (
  eveniment_id uuid, setat boolean, etapa text, mod text, jurizare boolean, poate_seta boolean, e_national boolean,
  regiune_gazda uuid, regiuni uuid[], deschis_de text, publicare_la timestamptz, data_anterioara date,
  nr_active int, nr_participanti int, max_coruri int, sunt_jurat boolean
)
language plpgsql stable security definer set search_path = public as
$$
begin
  if not public.e_admin_sau_rep() then raise exception 'Doar Adminii văd rezumatul'; end if;
  return query
  select e.id, s.eveniment_id is not null, public.etapa_eveniment(e.id), s.mod, coalesce(s.jurizare, false),
         public.poate_seta_eveniment(e.id), public.eveniment_national(e.id), public.regiune_gazda(e.id),
         array(select x::uuid from jsonb_array_elements_text(coalesce(s.criterii->'regiuni', '[]')) x),
         nullif(concat_ws(' ', p.prenume, p.nume), ''), s.publicare_la, s.data_anterioara,
         (select count(*)::int from public.evenimente_inscrieri i where i.eveniment_id = e.id and i.stare in ('inscris','asignat','acceptat','selectat')),
         (select count(*)::int from public.evenimente_inscrieri i where i.eveniment_id = e.id and i.stare in ('selectat','acceptat')),
         s.max_coruri, public.e_jurat(e.id)
  from public.evenimente e
  left join public.evenimente_setari s on s.eveniment_id = e.id
  left join public.profile p on p.id = s.deschis_de;
end;
$$;

-- Reprezentanții (pentru alegerea juriului): nume și regiuni.
create or replace function public.lista_reprezentanti()
returns table (id uuid, nume text, regiuni text)
language plpgsql stable security definer set search_path = public as
$$
begin
  if not public.e_admin_sau_rep() then raise exception 'Doar Adminii'; end if;
  return query
  select p.id, coalesce(nullif(concat_ws(' ', p.prenume, p.nume), ''), p.email),
         (select string_agg(r.nume, ', ' order by r.nume) from public.reprezentanti_regiuni rr join public.regiuni r on r.id = rr.regiune_id where rr.profil_id = p.id)
  from public.profile p where p.rol = 'reprezentant_zonal' and p.status = 'aprobat';
end;
$$;

-- Înscrierile unui eveniment. Cine setează / juriul / Adminul General văd toate; un reprezentant de regiune,
-- doar pe ale regiunii lui. Media notelor apare doar pentru cine vede notele.
create or replace function public.inscrieri_eveniment(p_ev uuid)
returns table (
  id uuid, cor_id uuid, cor text, tip_formatie text, judet text, regiune_id uuid, regiune text,
  dirijor_id uuid, dirijor text, stare text, nr_coristi int, coristi_cor int,
  video_sursa text, video_link text, program text, motiv text, creat_la timestamptz, actualizat_la timestamptz,
  gestionez boolean, media numeric, nr_note int, nota_mea numeric
)
language plpgsql stable security definer set search_path = public as
$$
declare v_tot boolean; v_note boolean;
begin
  if not public.e_admin_sau_rep() then raise exception 'Doar Adminii văd înscrierile'; end if;
  v_note := public.vede_notele(p_ev);
  v_tot := v_note;
  return query
  select i.id, i.cor_id, c.denumire, c.tip_formatie, coalesce(jc.nume, jd.nume), coalesce(jc.regiune_id, jd.regiune_id), r.nume,
         coalesce(dp.profil_id, i.dirijor_id), nullif(concat_ws(' ', pd.prenume, pd.nume), ''), i.stare, cardinality(i.coristi),
         (select count(*)::int from public.coristi k where k.cor_id = i.cor_id and k.stare = 'confirmat'),
         i.video_sursa, i.video_link, i.program, i.motiv, i.creat_la, i.actualizat_la,
         public.gestioneaza_inscriere(i.id),
         case when v_note then (select round(avg(n.nota), 2) from public.evenimente_note n where n.inscriere_id = i.id) end,
         case when v_note then (select count(*)::int from public.evenimente_note n where n.inscriere_id = i.id) end,
         case when v_note then (select n.nota from public.evenimente_note n where n.inscriere_id = i.id and n.jurat_id = auth.uid()) end
  from public.evenimente_inscrieri i
  left join public.coruri c on c.id = i.cor_id
  left join public.judete jc on jc.id = c.judet_id
  left join public.coruri_dirijori dp on dp.cor_id = i.cor_id and dp.principal
  left join public.profile pd on pd.id = coalesce(dp.profil_id, i.dirijor_id)
  left join public.judete jd on jd.id = pd.judet_id and i.cor_id is null
  left join public.regiuni r on r.id = coalesce(jc.regiune_id, jd.regiune_id)
  where i.eveniment_id = p_ev
    and (v_tot or public.gestioneaza_inscriere(i.id));
end;
$$;

-- Notele (doar juriul, cine setează și Adminul General).
create or replace function public.note_eveniment(p_ev uuid)
returns table (inscriere_id uuid, jurat_id uuid, jurat text, nota numeric, comentariu text, actualizat_la timestamptz)
language plpgsql stable security definer set search_path = public as
$$
begin
  if not public.vede_notele(p_ev) then raise exception 'Notele le văd doar juriul, cine setează evenimentul și Adminul General'; end if;
  return query
  select n.inscriere_id, n.jurat_id, coalesce(nullif(concat_ws(' ', p.prenume, p.nume), ''), p.email), n.nota, n.comentariu, n.actualizat_la
  from public.evenimente_note n
  join public.evenimente_inscrieri i on i.id = n.inscriere_id
  join public.profile p on p.id = n.jurat_id
  where i.eveniment_id = p_ev;
end;
$$;

-- ============ 6. Dirijorii: calendarul lor și înscrierile ============
create or replace function public.evenimentele_mele()
returns table (
  eveniment_id uuid, etapa text, mod text, jurizare boolean, descriere text,
  inscrieri_de_la date, inscrieri_pana_la date, max_coruri int, max_coristi_cor int, ocupate int,
  inscrieri jsonb, coruri_eligibile jsonb
)
language plpgsql stable security definer set search_path = public as
$$
begin
  if public.rol_curent() is distinct from 'dirijor' then raise exception 'Doar pentru dirijori'; end if;
  return query
  select s.eveniment_id, public.etapa_eveniment(s.eveniment_id), s.mod, s.jurizare, s.descriere,
         s.inscrieri_de_la, s.inscrieri_pana_la, s.max_coruri, s.max_coristi_cor,
         (select count(*)::int from public.evenimente_inscrieri i where i.eveniment_id = s.eveniment_id and i.stare in ('inscris','selectat','acceptat')),
         coalesce((select jsonb_agg(jsonb_build_object(
             'id', i.id, 'cor_id', i.cor_id, 'cor', c.denumire, 'stare', i.stare, 'coristi', to_jsonb(i.coristi),
             'video_sursa', i.video_sursa, 'video_link', i.video_link, 'program', i.program, 'motiv', i.motiv) order by c.denumire)
           from public.evenimente_inscrieri i left join public.coruri c on c.id = i.cor_id
           where i.eveniment_id = s.eveniment_id
             and (i.cor_id in (select public.corurile_mele()) or (i.cor_id is null and i.dirijor_id = auth.uid()))), '[]'),
         case when s.mod = 'inscrieri' then coalesce((
           select jsonb_agg(jsonb_build_object('id', c.id, 'denumire', c.denumire,
                    'nr_coristi', (select count(*) from public.coristi k where k.cor_id = c.id and k.stare = 'confirmat')) order by c.denumire)
           from public.coruri c where c.id in (select public.corurile_mele()) and public.cor_eligibil(s.eveniment_id, c.id)), '[]')
         else '[]' end
  from public.evenimente_setari s
  where public.eveniment_vizibil_dirijor(s.eveniment_id);
end;
$$;

-- Verifică un link video (TEMPORAR, doar pentru teste: YouTube sau Vimeo).
create or replace function public.link_video_valid(p text) returns boolean
language sql immutable as
$$ select coalesce(p ~* '^https://(www\.|m\.)?(youtube\.com/(watch\?v=|shorts/|embed/)|youtu\.be/|vimeo\.com/|player\.vimeo\.com/video/)[A-Za-z0-9_-]+', false) $$;

-- Coriștii aleși: ai corului, confirmați, fără dubluri, în plafonul pe cor.
-- GDPR: la teste se pot bifa toți coriștii confirmați. ÎNAINTE DE LANSARE: doar cei cu acordul GDPR semnat.
create or replace function public.verifica_coristi_inscriere(p_cor uuid, p_coristi uuid[], p_max int) returns uuid[]
language plpgsql stable security definer set search_path = public as
$$
declare v uuid[];
begin
  v := array(select distinct x from unnest(coalesce(p_coristi, '{}')) x);
  if cardinality(v) = 0 then raise exception 'Bifează cel puțin un corist'; end if;
  if exists (select 1 from unnest(v) x where not exists (
       select 1 from public.coristi k where k.id = x and k.cor_id = p_cor and k.stare = 'confirmat')) then
    raise exception 'Se pot bifa doar coriștii confirmați ai corului';
  end if;
  if p_max is not null and cardinality(v) > p_max then raise exception 'La acest eveniment participă cel mult % coriști pe cor', p_max; end if;
  return v;
end;
$$;

-- Înscrie (sau actualizează înscrierea) unui cor. p: { coristi[uuid], video_sursa, video_link, program }
create or replace function public.inscrie_cor(p_ev uuid, p_cor uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = public as
$$
declare s record; i record; v_coristi uuid[]; v_ocupate int; v_total int; v_link text; v_id uuid;
begin
  if not public.e_dirijorul_corului(p_cor) then raise exception 'Poți înscrie doar corurile tale'; end if;
  select * into s from public.evenimente_setari where eveniment_id = p_ev;
  if not found or s.mod <> 'inscrieri' or not public.eveniment_vizibil_dirijor(p_ev) then raise exception 'La acest eveniment nu se pot înscrie coruri'; end if;
  if public.etapa_eveniment(p_ev) <> 'inscrieri' then raise exception 'Înscrierile nu sunt deschise'; end if;
  if not public.cor_eligibil(p_ev, p_cor) then raise exception 'Corul nu se încadrează în condițiile evenimentului'; end if;
  select * into i from public.evenimente_inscrieri where eveniment_id = p_ev and cor_id = p_cor;
  if found and i.stare not in ('inscris','retras') then raise exception 'Înscrierea a fost deja decisă și nu se mai poate modifica'; end if;

  select count(*) into v_ocupate from public.evenimente_inscrieri
    where eveniment_id = p_ev and stare in ('inscris','selectat') and cor_id is distinct from p_cor;
  if s.max_coruri is not null and v_ocupate >= s.max_coruri then raise exception 'Nu mai sunt locuri libere la acest eveniment'; end if;

  v_coristi := public.verifica_coristi_inscriere(p_cor, array(select x::uuid from jsonb_array_elements_text(coalesce(p->'coristi', '[]')) x), s.max_coristi_cor);
  select coalesce(sum(cardinality(coristi)), 0) into v_total from public.evenimente_inscrieri
    where eveniment_id = p_ev and stare in ('inscris','selectat') and cor_id is distinct from p_cor;
  if s.max_coristi_total is not null and v_total + cardinality(v_coristi) > s.max_coristi_total then
    raise exception 'Se depășește numărul total de coriști al evenimentului (mai sunt % locuri)', greatest(s.max_coristi_total - v_total, 0);
  end if;

  if s.jurizare then
    if coalesce(p->>'video_sursa', 'link') = 'fisier' then raise exception 'Încărcarea fișierelor vine într-o etapă următoare. Deocamdată folosește un link.'; end if;
    v_link := trim(p->>'video_link');
    if not public.link_video_valid(v_link) then raise exception 'Linkul video trebuie să fie de pe YouTube sau Vimeo'; end if;
  end if;

  insert into public.evenimente_inscrieri as x (eveniment_id, cor_id, dirijor_id, stare, coristi, video_sursa, video_link, program, actualizat_de)
  values (p_ev, p_cor, auth.uid(), 'inscris', v_coristi, case when s.jurizare then 'link' end, case when s.jurizare then v_link end,
          nullif(trim(p->>'program'), ''), auth.uid())
  on conflict (eveniment_id, cor_id) where cor_id is not null do update set
    stare = 'inscris', coristi = excluded.coristi, video_sursa = excluded.video_sursa, video_link = excluded.video_link,
    program = excluded.program, dirijor_id = excluded.dirijor_id, actualizat_de = auth.uid(), actualizat_la = now()
  returning x.id into v_id;
  return v_id;
end;
$$;

-- Dirijorul se înscrie singur (evenimente „pentru dirijori”, ex. Academia de Dirijat).
create or replace function public.inscrie_dirijor(p_ev uuid) returns uuid
language plpgsql security definer set search_path = public as
$$
declare s record; v_ocupate int; v_id uuid;
begin
  if public.rol_curent() is distinct from 'dirijor' then raise exception 'Doar dirijorii se înscriu aici'; end if;
  select * into s from public.evenimente_setari where eveniment_id = p_ev;
  if not found or s.mod <> 'dirijori' or not public.eveniment_vizibil_dirijor(p_ev) then raise exception 'La acest eveniment nu se pot înscrie dirijori'; end if;
  if public.etapa_eveniment(p_ev) <> 'inscrieri' then raise exception 'Înscrierile nu sunt deschise'; end if;
  if exists (select 1 from public.evenimente_inscrieri where eveniment_id = p_ev and cor_id is null and dirijor_id = auth.uid() and stare not in ('inscris','retras')) then
    raise exception 'Înscrierea ta a fost deja decisă';
  end if;
  select count(*) into v_ocupate from public.evenimente_inscrieri
    where eveniment_id = p_ev and stare in ('inscris','selectat') and dirijor_id is distinct from auth.uid();
  if s.max_coruri is not null and v_ocupate >= s.max_coruri then raise exception 'Nu mai sunt locuri libere'; end if;
  insert into public.evenimente_inscrieri as x (eveniment_id, dirijor_id, stare, actualizat_de)
  values (p_ev, auth.uid(), 'inscris', auth.uid())
  on conflict (eveniment_id, dirijor_id) where cor_id is null do update set stare = 'inscris', actualizat_de = auth.uid(), actualizat_la = now()
  returning x.id into v_id;
  return v_id;
end;
$$;

-- Retragere: cât timp înscrierile sunt deschise și nu s-a decis.
create or replace function public.retrage_inscriere(p_inscriere uuid) returns void
language plpgsql security definer set search_path = public as
$$
declare i record;
begin
  select * into i from public.evenimente_inscrieri where id = p_inscriere;
  if not found or not ((i.cor_id is not null and public.e_dirijorul_corului(i.cor_id)) or (i.cor_id is null and i.dirijor_id = auth.uid() and public.rol_curent() = 'dirijor')) then
    raise exception 'Poți retrage doar înscrierile tale';
  end if;
  if i.stare <> 'inscris' then raise exception 'Înscrierea a fost deja decisă'; end if;
  if public.etapa_eveniment(i.eveniment_id) <> 'inscrieri' then raise exception 'Înscrierile s-au închis'; end if;
  update public.evenimente_inscrieri set stare = 'retras', actualizat_de = auth.uid(), actualizat_la = now() where id = p_inscriere;
end;
$$;

-- ============ 7. „Aleg eu corurile” ============
-- Adaugă / scoate coruri. Cine setează: din orice regiune deschisă; reprezentantul altei regiuni: doar corurile lui.
create or replace function public.seteaza_asignari(p_ev uuid, p_adauga uuid[], p_scoate uuid[]) returns void
language plpgsql security definer set search_path = public as
$$
declare s record; e record; c record; v_reg uuid[]; v_publicat boolean; v_dest uuid[]; v_id uuid;
begin
  if not public.e_admin_sau_rep() then raise exception 'Doar Adminii aleg corurile'; end if;
  select * into s from public.evenimente_setari where eveniment_id = p_ev;
  if not found or s.mod <> 'asignare' then raise exception 'Evenimentul nu este în modul „Aleg eu corurile”'; end if;
  if public.etapa_eveniment(p_ev) in ('desfasurare','incheiat','anulat') then raise exception 'Evenimentul nu mai acceptă schimbări'; end if;
  select * into e from public.evenimente where id = p_ev;
  v_reg := array(select x::uuid from jsonb_array_elements_text(coalesce(s.criterii->'regiuni', '[]')) x);
  v_publicat := s.publicare_la is not null and s.publicare_la <= now();

  for c in select k.id, k.denumire, j.regiune_id from public.coruri k left join public.judete j on j.id = k.judet_id
           where k.id = any (coalesce(p_adauga, '{}')) loop
    if not exists (select 1 from public.coruri where id = c.id and status = 'confirmat') then raise exception 'Doar corurile confirmate pot fi alese'; end if;
    if cardinality(v_reg) > 0 and not (c.regiune_id = any (v_reg)) then raise exception 'Corul „%” nu e dintr-o regiune deschisă evenimentului', c.denumire; end if;
    if not public.poate_seta_eveniment(p_ev) and not exists (
         select 1 from public.reprezentanti_regiuni where profil_id = auth.uid() and regiune_id = c.regiune_id) then
      raise exception 'Poți alege doar coruri din regiunea ta';
    end if;
    v_id := null;
    insert into public.evenimente_inscrieri as x (eveniment_id, cor_id, stare, actualizat_de)
    values (p_ev, c.id, 'asignat', auth.uid())
    on conflict (eveniment_id, cor_id) where cor_id is not null do update set stare = 'asignat', motiv = null, actualizat_de = auth.uid(), actualizat_la = now()
      where x.stare in ('refuzat','retras')
    returning x.id into v_id;
    if v_publicat and v_id is not null then
      perform public.notifica_eveniment(array(select profil_id from public.coruri_dirijori where cor_id = c.id), 'eveniment_asignat', p_ev,
        'Corul „' || c.denumire || '” a fost ales să participe la „' || e.nume || '”. Confirmă sau refuză din Calendar.');
    end if;
  end loop;

  for c in select i.id, i.cor_id, k.denumire from public.evenimente_inscrieri i join public.coruri k on k.id = i.cor_id
           where i.eveniment_id = p_ev and i.cor_id = any (coalesce(p_scoate, '{}')) loop
    if not public.gestioneaza_inscriere(c.id) then raise exception 'Poți scoate doar coruri din regiunea ta'; end if;
    v_dest := array(select profil_id from public.coruri_dirijori where cor_id = c.cor_id);
    delete from public.evenimente_inscrieri where id = c.id;
    if v_publicat then
      perform public.notifica_eveniment(v_dest, 'eveniment_asignat', p_ev, 'Corul „' || c.denumire || '” nu mai este în lista participanților la „' || e.nume || '”.');
    end if;
  end loop;
end;
$$;

-- Dirijorul confirmă sau refuză un cor asignat. p: { accept, motiv, coristi[uuid] }
create or replace function public.raspunde_asignare(p_inscriere uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as
$$
declare i record; s record; e record; v_accept boolean; v_coristi uuid[]; v_motiv text;
begin
  select * into i from public.evenimente_inscrieri where id = p_inscriere;
  if not found or i.cor_id is null or not public.e_dirijorul_corului(i.cor_id) then raise exception 'Poți răspunde doar pentru corurile tale'; end if;
  if i.stare not in ('asignat','acceptat','refuzat') then raise exception 'Corul nu mai este asignat'; end if;
  select * into s from public.evenimente_setari where eveniment_id = i.eveniment_id;
  if public.etapa_eveniment(i.eveniment_id) in ('desfasurare','incheiat','anulat') then raise exception 'Evenimentul nu mai acceptă răspunsuri'; end if;
  select * into e from public.evenimente where id = i.eveniment_id;
  v_accept := coalesce((p->>'accept')::boolean, false);
  v_motiv := nullif(trim(p->>'motiv'), '');
  if v_accept then
    v_coristi := public.verifica_coristi_inscriere(i.cor_id, array(select x::uuid from jsonb_array_elements_text(coalesce(p->'coristi', '[]')) x), s.max_coristi_cor);
  elsif v_motiv is null then
    raise exception 'Scrie pe scurt motivul refuzului';
  end if;
  update public.evenimente_inscrieri set stare = case when v_accept then 'acceptat' else 'refuzat' end,
    coristi = case when v_accept then v_coristi else '{}' end, motiv = case when v_accept then null else v_motiv end,
    dirijor_id = auth.uid(), actualizat_de = auth.uid(), actualizat_la = now()
  where id = p_inscriere;
  perform public.notifica_eveniment(public.responsabili_eveniment(i.eveniment_id) || public.destinatari_cor(i.cor_id), 'eveniment_raspuns', i.eveniment_id,
    'Corul „' || (select denumire from public.coruri where id = i.cor_id) || '” ' || case when v_accept then 'participă' else 'nu participă' end
    || ' la „' || e.nume || '”' || coalesce(': ' || v_motiv, '') || '.');
end;
$$;

-- ============ 8. Selecția finală ============
-- Bifează / debifează participanții. Cine setează: toate; reprezentantul altei regiuni: doar ale regiunii lui.
create or replace function public.selecteaza_inscrieri(p_ev uuid, p_ids uuid[], p_selectat boolean) returns void
language plpgsql security definer set search_path = public as
$$
declare s record; v_id uuid; v_nr int;
begin
  if not public.e_admin_sau_rep() then raise exception 'Doar Adminii fac selecția'; end if;
  select * into s from public.evenimente_setari where eveniment_id = p_ev;
  if not found or s.mod not in ('inscrieri','dirijori') then raise exception 'La acest eveniment nu există selecție'; end if;
  if public.etapa_eveniment(p_ev) not in ('inscrieri','inscrieri_inchise','jurizare') then raise exception 'Selecția nu se mai poate schimba în această etapă'; end if;
  foreach v_id in array coalesce(p_ids, '{}') loop
    if not exists (select 1 from public.evenimente_inscrieri where id = v_id and eveniment_id = p_ev and stare in ('inscris','selectat','neselectat')) then
      raise exception 'Înscriere necunoscută sau retrasă';
    end if;
    if not public.gestioneaza_inscriere(v_id) then raise exception 'Poți decide doar pentru corurile din regiunea ta'; end if;
    update public.evenimente_inscrieri set stare = case when p_selectat then 'selectat' else 'inscris' end, actualizat_de = auth.uid(), actualizat_la = now()
      where id = v_id;
  end loop;
  select count(*) into v_nr from public.evenimente_inscrieri where eveniment_id = p_ev and stare = 'selectat';
  if p_selectat and s.max_coruri is not null and v_nr > s.max_coruri then
    raise exception 'Plafonul este de % locuri. Debifează întâi alt participant.', s.max_coruri;
  end if;
end;
$$;

-- Confirmă participanții: cei bifați rămân, ceilalți devin „neselectați”, etapa trece în „Coruri confirmate”.
create or replace function public.confirma_participantii(p_ev uuid) returns int
language plpgsql security definer set search_path = public as
$$
declare s record; e record; v_nr int;
begin
  if not public.poate_seta_eveniment(p_ev) then raise exception 'Confirmarea finală o face cine a setat evenimentul'; end if;
  select * into s from public.evenimente_setari where eveniment_id = p_ev;
  if not found or s.mod not in ('inscrieri','dirijori') then raise exception 'La acest eveniment nu există selecție'; end if;
  if public.etapa_eveniment(p_ev) not in ('inscrieri','inscrieri_inchise','jurizare') then raise exception 'Participanții au fost deja confirmați'; end if;
  select count(*) into v_nr from public.evenimente_inscrieri where eveniment_id = p_ev and stare = 'selectat';
  if v_nr = 0 then raise exception 'Bifează întâi participanții'; end if;
  select * into e from public.evenimente where id = p_ev;
  update public.evenimente_inscrieri set stare = 'neselectat', actualizat_de = auth.uid(), actualizat_la = now() where eveniment_id = p_ev and stare = 'inscris';
  update public.evenimente_setari set etapa = 'confirmate', actualizat_de = auth.uid(), actualizat_la = now() where eveniment_id = p_ev;
  perform public.notifica_eveniment(public.dirijori_inscrieri(p_ev, array['selectat']), 'eveniment_selectie', p_ev,
    'Felicitări! Ați fost selectați să participați la „' || e.nume || '”.');
  perform public.notifica_eveniment(public.dirijori_inscrieri(p_ev, array['neselectat']), 'eveniment_selectie', p_ev,
    'Selecția pentru „' || e.nume || '” s-a încheiat. De data aceasta nu ați fost selectați. Vă mulțumim pentru înscriere!');
  return v_nr;
end;
$$;

-- ============ 9. Jurizare ============
create or replace function public.noteaza(p_inscriere uuid, p_nota numeric, p_comentariu text default null) returns void
language plpgsql security definer set search_path = public as
$$
declare i record; s record;
begin
  select * into i from public.evenimente_inscrieri where id = p_inscriere;
  if not found or not public.e_jurat(i.eveniment_id) then raise exception 'Doar membrii juriului notează'; end if;
  select * into s from public.evenimente_setari where eveniment_id = i.eveniment_id;
  if not s.jurizare then raise exception 'Evenimentul nu are jurizare'; end if;
  if public.etapa_eveniment(i.eveniment_id) <> 'jurizare' then raise exception 'Notele se dau doar în etapa de jurizare'; end if;
  if s.note_pana_la is not null and s.note_pana_la < current_date then raise exception 'Termenul pentru note a trecut'; end if;
  if i.stare not in ('inscris','selectat') then raise exception 'Înscrierea nu mai este activă'; end if;
  if p_nota is null or p_nota < 0 or p_nota > 10 then raise exception 'Nota este între 0 și 10'; end if;
  if p_nota <> round(p_nota, 2) then raise exception 'Nota are cel mult două zecimale'; end if;
  insert into public.evenimente_note (inscriere_id, jurat_id, nota, comentariu)
  values (p_inscriere, auth.uid(), p_nota, nullif(trim(p_comentariu), ''))
  on conflict (inscriere_id, jurat_id) do update set nota = excluded.nota, comentariu = excluded.comentariu, actualizat_la = now();
end;
$$;

-- ============ 10. Schimbarea datei în HUB ============
create or replace function public.anunta_schimbare_data(p_ev uuid) returns void
language plpgsql security definer set search_path = public as
$$
declare s record; e record;
begin
  if not public.poate_seta_eveniment(p_ev) then raise exception 'Doar cine setează evenimentul anunță dirijorii'; end if;
  select * into s from public.evenimente_setari where eveniment_id = p_ev;
  if s.data_anterioara is null then raise exception 'Nu există o schimbare de dată de anunțat'; end if;
  select * into e from public.evenimente where id = p_ev;
  perform public.notifica_eveniment(public.dirijori_inscrieri(p_ev, array['inscris','asignat','acceptat','selectat']), 'eveniment_data', p_ev,
    'Data evenimentului „' || e.nume || '” s-a schimbat: ' || to_char(s.data_anterioara, 'DD.MM.YYYY') || ' → ' || coalesce(to_char(e.data, 'DD.MM.YYYY'), 'nestabilită') || '.');
  update public.evenimente_setari set data_anterioara = null where eveniment_id = p_ev;
end;
$$;

create or replace function public.marcheaza_schimbare_vazuta(p_ev uuid) returns void
language plpgsql security definer set search_path = public as
$$
begin
  if not public.poate_seta_eveniment(p_ev) then raise exception 'Doar cine setează evenimentul'; end if;
  update public.evenimente_setari set data_anterioara = null where eveniment_id = p_ev;
end;
$$;

-- Primirea din HUB (din 0014), cu două adăugiri: schimbarea datei la un eveniment publicat se notează
-- și se anunță responsabilul; la anulare se anunță și dirijorii corurilor înscrise.
create or replace function public.primeste_evenimente_hub(p_secret text, p_evenimente jsonb, p_complet boolean default false)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_secret text; e jsonb; v_id uuid; v_anulat boolean; v_era_anulat boolean; v_judet int; v_siruta int; n int := 0;
  r record; v_primite uuid[] := '{}'; v_data_veche date; v_data_noua date; v_ev uuid; v_publicat boolean;
begin
  select secret into v_secret from public.hub_legatura where id = 1;
  if v_secret is null or p_secret is distinct from v_secret then raise exception 'Neautorizat'; end if;
  if jsonb_typeof(p_evenimente) <> 'array' then raise exception 'Date invalide'; end if;

  for e in select * from jsonb_array_elements(p_evenimente) loop
    v_id := (e->>'hub_id')::uuid;
    if v_id is null then continue; end if;
    v_primite := v_primite || v_id;
    v_era_anulat := null; v_data_veche := null; v_ev := null;
    select anulat, data, id into v_era_anulat, v_data_veche, v_ev from public.evenimente where hub_id = v_id;

    if coalesce((e->>'retras')::boolean, false) then
      update public.evenimente set anulat = true, anulat_la = coalesce(anulat_la, now()), status_nume = 'Scos din HUB', actualizat_la = now()
        where hub_id = v_id and not anulat;
      v_anulat := true;
    else
      v_siruta := case when coalesce(e->>'siruta', '') ~ '^[0-9]{1,7}$' then (e->>'siruta')::int end;
      v_judet := null;
      select l.judet_id into v_judet from public.localitati l where l.siruta = v_siruta;
      if v_judet is null and nullif(trim(e->>'judet'), '') is not null then
        select j.id into v_judet from public.judete j where lower(j.nume) = lower(trim(e->>'judet')) limit 1;
      end if;
      v_anulat := coalesce((e->>'anulat')::boolean, false);
      v_data_noua := (e->>'data')::date;
      insert into public.evenimente as x (hub_id, nume, data, ora_inceput, ora_sfarsit, locatie, localitate, judet, siruta, judet_id,
                                          organizator, tipuri, status_hub, status_nume, anulat, anulat_la)
      values (v_id, coalesce(nullif(trim(e->>'nume'), ''), '(fără nume)'), v_data_noua, e->>'ora_inceput', e->>'ora_sfarsit',
              e->>'locatie', e->>'localitate', e->>'judet', v_siruta, v_judet, e->>'organizator',
              coalesce(array(select jsonb_array_elements_text(e->'tipuri')), '{}'), e->>'status', e->>'status_nume',
              v_anulat, case when v_anulat then now() end)
      on conflict (hub_id) do update set
        nume = excluded.nume, data = excluded.data, ora_inceput = excluded.ora_inceput, ora_sfarsit = excluded.ora_sfarsit,
        locatie = excluded.locatie, localitate = excluded.localitate, judet = excluded.judet, siruta = excluded.siruta,
        judet_id = excluded.judet_id, organizator = excluded.organizator, tipuri = excluded.tipuri,
        status_hub = excluded.status_hub, status_nume = excluded.status_nume, anulat = excluded.anulat,
        anulat_la = case when excluded.anulat then coalesce(x.anulat_la, now()) end, actualizat_la = now();

      -- Data s-a schimbat la un eveniment deja publicat: păstrăm data veche (o vede responsabilul) și îl anunțăm.
      if v_ev is not null and v_data_veche is not null and v_data_noua is distinct from v_data_veche then
        select publicare_la is not null and publicare_la <= now() into v_publicat from public.evenimente_setari where eveniment_id = v_ev;
        if coalesce(v_publicat, false) then
          update public.evenimente_setari set data_anterioara = coalesce(data_anterioara, v_data_veche) where eveniment_id = v_ev;
          perform public.notifica_eveniment(public.responsabili_eveniment(v_ev), 'eveniment_data', v_ev,
            'Data evenimentului „' || coalesce(nullif(trim(e->>'nume'), ''), '(fără nume)') || '” s-a schimbat în HUB: '
            || to_char(v_data_veche, 'DD.MM.YYYY') || ' → ' || coalesce(to_char(v_data_noua, 'DD.MM.YYYY'), 'nestabilită')
            || '. Dirijorii nu au fost anunțați.');
        end if;
      end if;
    end if;
    n := n + 1;

    if v_anulat and v_era_anulat is false then
      perform public.notifica_eveniment_anulat(v_id);
    end if;
  end loop;

  if p_complet then
    for r in select hub_id from public.evenimente where not anulat and not (hub_id = any (v_primite)) loop
      update public.evenimente set anulat = true, anulat_la = now(), status_nume = 'Scos din HUB', actualizat_la = now() where hub_id = r.hub_id;
      perform public.notifica_eveniment_anulat(r.hub_id);
    end loop;
  end if;

  update public.hub_legatura set ultima_primire = now() where id = 1;
  return n;
end $$;
revoke all on function public.primeste_evenimente_hub(text, jsonb, boolean) from public, authenticated;
grant execute on function public.primeste_evenimente_hub(text, jsonb, boolean) to anon;

create or replace function public.notifica_eveniment_anulat(p_hub_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare ev record; v_text text;
begin
  select e.id, e.nume, e.data, j.regiune_id into ev from public.evenimente e left join public.judete j on j.id = e.judet_id where e.hub_id = p_hub_id;
  if not found then return; end if;
  v_text := 'Evenimentul „' || ev.nume || '”' || coalesce(' din ' || to_char(ev.data, 'DD.MM.YYYY'), '') || ' a fost anulat sau scos din calendarul HUB.';
  perform public.notifica_eveniment(array(
      select p.id from public.profile p where p.rol = 'admin_general' and p.status = 'aprobat'
      union
      select rr.profil_id from public.reprezentanti_regiuni rr where ev.regiune_id is not null and rr.regiune_id = ev.regiune_id),
    'eveniment_anulat', ev.id, v_text);
  perform public.notifica_eveniment(public.dirijori_inscrieri(ev.id, array['inscris','asignat','acceptat','selectat']),
    'eveniment_anulat', ev.id, 'Evenimentul „' || ev.nume || '”' || coalesce(' din ' || to_char(ev.data, 'DD.MM.YYYY'), '') || ' a fost anulat.');
end $$;
revoke all on function public.notifica_eveniment_anulat(uuid) from public, anon, authenticated;

-- ============ 11. Drepturi pe funcții ============
-- Ajutătoarele folosite în reguli rămân apelabile de conturi (întorc doar da/nu despre contul curent).
revoke all on function
  public.e_admin_sau_rep(), public.regiune_gazda(uuid), public.eveniment_national(uuid), public.poate_seta_eveniment(uuid),
  public.e_jurat(uuid), public.vede_notele(uuid), public.regiune_inscriere(uuid), public.gestioneaza_inscriere(uuid),
  public.coruri_dupa_criterii(jsonb, uuid), public.cor_eligibil(uuid, uuid), public.etapa_eveniment(uuid),
  public.corurile_mele(), public.dirijor_in_regiuni(jsonb), public.eveniment_vizibil_dirijor(uuid),
  public.notifica_eveniment(uuid[], text, uuid, text), public.responsabili_eveniment(uuid), public.dirijori_inscrieri(uuid, text[]),
  public.dirijori_vizati(uuid), public.verifica_coristi_inscriere(uuid, uuid[], int),
  public.estimeaza_coruri(jsonb), public.salveaza_setari_eveniment(uuid, jsonb), public.schimba_etapa_eveniment(uuid, text),
  public.rezumat_evenimente(), public.lista_reprezentanti(), public.inscrieri_eveniment(uuid), public.note_eveniment(uuid),
  public.evenimentele_mele(), public.inscrie_cor(uuid, uuid, jsonb), public.inscrie_dirijor(uuid), public.retrage_inscriere(uuid),
  public.seteaza_asignari(uuid, uuid[], uuid[]), public.raspunde_asignare(uuid, jsonb), public.selecteaza_inscrieri(uuid, uuid[], boolean),
  public.confirma_participantii(uuid), public.noteaza(uuid, numeric, text), public.anunta_schimbare_data(uuid), public.marcheaza_schimbare_vazuta(uuid)
from public, anon;

-- Doar din alte funcții (nu direct din aplicație):
revoke all on function public.coruri_dupa_criterii(jsonb, uuid), public.notifica_eveniment(uuid[], text, uuid, text),
  public.responsabili_eveniment(uuid), public.dirijori_inscrieri(uuid, text[]), public.dirijori_vizati(uuid),
  public.verifica_coristi_inscriere(uuid, uuid[], int), public.cor_eligibil(uuid, uuid), public.dirijor_in_regiuni(jsonb)
from authenticated;

grant execute on function
  public.e_admin_sau_rep(), public.regiune_gazda(uuid), public.eveniment_national(uuid), public.poate_seta_eveniment(uuid),
  public.e_jurat(uuid), public.vede_notele(uuid), public.regiune_inscriere(uuid), public.gestioneaza_inscriere(uuid),
  public.etapa_eveniment(uuid), public.corurile_mele(), public.eveniment_vizibil_dirijor(uuid),
  public.estimeaza_coruri(jsonb), public.salveaza_setari_eveniment(uuid, jsonb), public.schimba_etapa_eveniment(uuid, text),
  public.rezumat_evenimente(), public.lista_reprezentanti(), public.inscrieri_eveniment(uuid), public.note_eveniment(uuid),
  public.evenimentele_mele(), public.inscrie_cor(uuid, uuid, jsonb), public.inscrie_dirijor(uuid), public.retrage_inscriere(uuid),
  public.seteaza_asignari(uuid, uuid[], uuid[]), public.raspunde_asignare(uuid, jsonb), public.selecteaza_inscrieri(uuid, uuid[], boolean),
  public.confirma_participantii(uuid), public.noteaza(uuid, numeric, text), public.anunta_schimbare_data(uuid), public.marcheaza_schimbare_vazuta(uuid)
to authenticated;
