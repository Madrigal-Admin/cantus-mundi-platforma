-- 0012: Fișele dirijorilor și ale corurilor, statusul de activitate, editarea de către admini.
-- Se rulează o singură dată, în Supabase > SQL Editor, după 0011, ÎNAINTE de codul care o folosește.
--
-- Pe scurt:
--  * conturile au doar două stări: aprobat (activ) și inactiv. „În așteptare” și „Respins” dispar
--    (dirijorii intră fără aprobare, deci nu mai sunt folosite);
--  * corul primește un status de activitate: activ / pasiv / inactiv. Până la calendar se pune manual;
--    după calendar, „activ” și „pasiv” se vor calcula din participările la evenimente;
--  * statusul dirijorului se calculează: inactiv = cont dezactivat; activ = are cel puțin un cor activ; altfel pasiv;
--  * dirijorul dezactivat nu își pierde corurile din baza de date, dar corurile lui apar „Fără dirijor”
--    și reprezentanții regiunii primesc o notificare. Reprezentantul alege apoi un dirijor nou;
--  * două liste complete (coruri, dirijori) pentru Admini, cu numărul de coriști și media de vârstă
--    (doar cifre, fără date personale), plus funcții de editare limitate la regiunea proprie;
--  * pagina „Cereri de confirmat” dispare: cererile se rezolvă din fișa corului.

-- ============ 1. Conturi: doar „aprobat” și „inactiv” ============
update public.profile set status = 'aprobat' where status = 'in_asteptare';
update public.profile set status = 'inactiv' where status = 'respins';
alter table public.profile alter column status set default 'aprobat';
alter table public.profile drop constraint if exists profile_status_check;
alter table public.profile add constraint profile_status_check check (status in ('aprobat','inactiv'));

-- Funcția veche de schimbare a rolului (din 0004) nu mai e folosită nicăieri: rolurile de admin
-- se dau doar prin invitație, iar dirijorii nu își pot schimba rolul.
drop function if exists public.seteaza_rol(uuid, text);

-- ============ 2. Corul: status de activitate ============
alter table public.coruri add column if not exists activitate text not null default 'activ';
alter table public.coruri drop constraint if exists coruri_activitate_check;
alter table public.coruri add constraint coruri_activitate_check check (activitate in ('activ','pasiv','inactiv'));

-- Tipuri noi în istoricul corului: modificări făcute de admini și schimbarea dirijorului.
alter table public.istoric_cor drop constraint if exists istoric_cor_tip_check;
alter table public.istoric_cor add constraint istoric_cor_tip_check
  check (tip in ('creat','trimis','retrimis','retras','clarificari','confirmat','mesaj',
                 'coristi_propusi','coristi_confirmati','coristi_corectare','corist_retras','corist_scos',
                 'dirijor_adaugat','dirijor_scos','editat','dirijor_schimbat','dirijor_inactiv'));

-- ============ 3. Lista corurilor (Admini) ============
-- Toate corurile trimise (fără ciorne), din toată țara. Cifrele despre coriști sunt doar totaluri.
-- de_rezolvat: ce cere acțiunea contului curent (doar în regiunile lui):
--   'cerere' = cor în așteptare; 'coristi' = coriști noi de confirmat; 'fara_dirijor' = fără dirijor activ.
drop function if exists public.lista_coruri();
create or replace function public.lista_coruri()
returns table (
  id uuid, denumire text, tip_formatie text, status text, activitate text,
  judet_id int, judet text, regiune_id uuid, regiune text, localitate text, mediu text,
  repertoriu text[], structura_vocala text, nivel text, institutie text,
  dirijor_id uuid, dirijor text, dirijor_activ boolean,
  nr_coristi int, media_varsta numeric, coristi_noi int,
  trimis_la timestamptz, decis_la timestamptz, gestionez boolean, de_rezolvat text
)
language plpgsql stable security definer set search_path = public as
$$
begin
  if coalesce(public.rol_curent(), '') not in ('admin_general','reprezentant_zonal') then
    raise exception 'Doar Adminii văd lista corurilor';
  end if;
  return query
  with baza as (
    select c.*, j.nume as j_nume, j.regiune_id as r_id, r.nume as r_nume,
           coalesce(l.nume, c.localitate_text) as loc, i.denumire as inst,
           d.profil_id as d_id, concat_ws(' ', p.prenume, p.nume) as d_nume, (p.status = 'aprobat') as d_activ,
           public.gestioneaza_judet(c.judet_id) as gest,
           (select count(*)::int from public.coristi k where k.cor_id = c.id and k.stare <> 'scos') as nr,
           (select round(avg(extract(year from age(k.data_nasterii))), 1) from public.coristi k
             where k.cor_id = c.id and k.stare <> 'scos' and k.data_nasterii is not null) as media,
           (select count(*)::int from public.coristi k
             where k.cor_id = c.id and c.status = 'confirmat' and k.stare = 'propus' and k.mesaj_corectare is null) as noi
    from public.coruri c
    left join public.judete j on j.id = c.judet_id
    left join public.regiuni r on r.id = j.regiune_id
    left join public.localitati l on l.siruta = c.localitate_siruta
    left join public.institutii i on i.id = c.institutie_id
    left join public.coruri_dirijori d on d.cor_id = c.id and d.principal
    left join public.profile p on p.id = d.profil_id
    where c.status <> 'ciorna'
  )
  select b.id, b.denumire, b.tip_formatie, b.status, b.activitate,
         b.judet_id, b.j_nume, b.r_id, b.r_nume, b.loc, b.mediu,
         b.repertoriu, b.structura_vocala, b.nivel, b.inst,
         b.d_id, nullif(b.d_nume, ''), coalesce(b.d_activ, false),
         b.nr, b.media, b.noi, b.trimis_la, b.decis_la, b.gest,
         case
           when not b.gest then null
           when b.status = 'in_asteptare' then 'cerere'
           when not coalesce(b.d_activ, false) then 'fara_dirijor'
           when b.noi > 0 then 'coristi'
         end
  from baza b;
end;
$$;

-- Câte lucruri așteaptă decizia contului curent (insigna din meniu și cadranul de pe Acasă).
create or replace function public.numar_de_rezolvat() returns int
language sql stable security definer set search_path = public as
$$
  select case when coalesce(public.rol_curent(), '') in ('admin_general','reprezentant_zonal')
    then (select count(*)::int from public.lista_coruri() where de_rezolvat is not null) else 0 end
$$;

-- ============ 4. Lista dirijorilor (Admini) ============
-- activitate: inactiv = cont dezactivat; activ = cel puțin un cor confirmat și activ; altfel pasiv.
drop function if exists public.lista_dirijori();
create or replace function public.lista_dirijori()
returns table (
  id uuid, prenume text, nume text, email text, telefon text, functie text,
  judet_id int, judet text, regiune_id uuid, regiune text, localitate text, institutie text,
  status text, activitate text, nr_coruri int, coruri_active int, creat_la timestamptz, gestionez boolean
)
language plpgsql stable security definer set search_path = public as
$$
begin
  if coalesce(public.rol_curent(), '') not in ('admin_general','reprezentant_zonal') then
    raise exception 'Doar Adminii văd lista dirijorilor';
  end if;
  return query
  with c as (
    select d.profil_id,
           count(*)::int as nr,
           count(*) filter (where k.status = 'confirmat' and k.activitate = 'activ')::int as active
    from public.coruri_dirijori d
    join public.coruri k on k.id = d.cor_id and k.status <> 'ciorna'
    group by d.profil_id
  )
  select p.id, p.prenume, p.nume, p.email, p.telefon, p.functie,
         p.judet_id, j.nume, j.regiune_id, r.nume, coalesce(l.nume, p.localitate), i.denumire,
         p.status,
         case when p.status = 'inactiv' then 'inactiv' when coalesce(c.active, 0) > 0 then 'activ' else 'pasiv' end,
         coalesce(c.nr, 0), coalesce(c.active, 0), p.creat_la,
         public.este_admin() or (p.judet_id is not null and public.gestioneaza_judet(p.judet_id))
  from public.profile p
  left join c on c.profil_id = p.id
  left join public.judete j on j.id = p.judet_id
  left join public.regiuni r on r.id = j.regiune_id
  left join public.localitati l on l.siruta = p.localitate_siruta
  left join public.institutii i on i.id = p.institutie_id
  where p.rol = 'dirijor';
end;
$$;

-- ============ 5. Dezactivarea / reactivarea unui dirijor ============
-- Corurile nu se șterg și nu se mută: apar „Fără dirijor” cât timp dirijorul principal e inactiv.
-- La reactivare, corurile care nu au primit între timp alt dirijor revin la el automat.
create or replace function public.seteaza_status(p_profil uuid, p_status text) returns void
language plpgsql security definer set search_path = public as
$$
declare v_judet int; v_rol text; v_vechi text; v_nume text; k record; d uuid;
begin
  if p_status not in ('aprobat','inactiv') then raise exception 'Status invalid'; end if;
  select judet_id, rol, status, coalesce(nullif(concat_ws(' ', prenume, nume), ''), email)
    into v_judet, v_rol, v_vechi, v_nume from public.profile where id = p_profil;
  if not found then raise exception 'Utilizator inexistent'; end if;
  if v_rol in ('admin_general','reprezentant_zonal') then
    raise exception 'Adminii se gestionează din secțiunea Admini';
  end if;
  if not (public.este_admin() or (v_rol = 'dirijor' and v_judet is not null and public.gestioneaza_judet(v_judet))) then
    raise exception 'Nu ai dreptul să faci această modificare';
  end if;
  if v_vechi = p_status then return; end if;
  update public.profile set status = p_status where id = p_profil;

  if p_status = 'inactiv' then
    -- Corurile trimise la care era dirijor principal: istoric + notificare către reprezentanții regiunii.
    for k in
      select c.id, c.denumire from public.coruri c
      join public.coruri_dirijori x on x.cor_id = c.id and x.profil_id = p_profil and x.principal
      where c.status <> 'ciorna'
    loop
      insert into public.istoric_cor (cor_id, autor, tip, text)
        values (k.id, auth.uid(), 'dirijor_inactiv', 'Contul dirijorului ' || v_nume || ' a fost dezactivat.');
      foreach d in array public.destinatari_cor(k.id) loop
        if d is distinct from auth.uid() then
          insert into public.notificari (destinatar, tip, cor_id, text)
          values (d, 'cor_fara_dirijor', k.id,
                  'Corul „' || k.denumire || '” nu mai are dirijor activ (' || v_nume || ' a fost dezactivat). Alege un dirijor nou din fișa corului.');
        end if;
      end loop;
    end loop;
  end if;
end;
$$;

-- ============ 6. Alt dirijor principal pentru un cor ============
-- Reprezentantul regiunii corului (sau Admin General) alege un dirijor activ. Fostul dirijor principal
-- este scos din cor; dacă noul dirijor era secundar, devine principal.
create or replace function public.atribuie_dirijor(p_cor uuid, p_profil uuid) returns void
language plpgsql security definer set search_path = public as
$$
declare c public.coruri%rowtype; v_vechi uuid; v_nume text; v_nume_vechi text;
begin
  select * into c from public.coruri where id = p_cor for update;
  if not found or c.status = 'ciorna' then raise exception 'Corul nu există'; end if;
  if not public.gestioneaza_judet(c.judet_id) then
    raise exception 'Doar reprezentantul regiunii corului sau Admin General poate schimba dirijorul';
  end if;
  select coalesce(nullif(concat_ws(' ', prenume, nume), ''), email) into v_nume from public.profile
    where id = p_profil and rol = 'dirijor' and status = 'aprobat' and date_complete;
  if not found then raise exception 'Alege un dirijor activ, cu datele completate'; end if;

  select profil_id into v_vechi from public.coruri_dirijori where cor_id = p_cor and principal;
  if v_vechi = p_profil then raise exception 'Este deja dirijorul principal al corului'; end if;
  if v_vechi is not null then
    select coalesce(nullif(concat_ws(' ', prenume, nume), ''), email) into v_nume_vechi from public.profile where id = v_vechi;
    delete from public.coruri_dirijori where cor_id = p_cor and profil_id = v_vechi;
  end if;
  insert into public.coruri_dirijori (cor_id, profil_id, principal) values (p_cor, p_profil, true)
    on conflict (cor_id, profil_id) do update set principal = true;

  update public.coruri set actualizat_la = now() where id = p_cor;
  insert into public.istoric_cor (cor_id, autor, tip, text) values (p_cor, auth.uid(), 'dirijor_schimbat',
    'Dirijor principal: ' || v_nume || coalesce(' (în locul lui ' || v_nume_vechi || ')', '') || '.');
  insert into public.notificari (destinatar, tip, cor_id, text)
    values (p_profil, 'cor_atribuit', p_cor, 'Ai fost ales dirijor principal al corului „' || c.denumire || '”.');
  if v_vechi is not null and exists (select 1 from public.profile where id = v_vechi and status = 'aprobat') then
    insert into public.notificari (destinatar, tip, cor_id, text)
      values (v_vechi, 'cor_preluat', null, 'Corul „' || c.denumire || '” are acum alt dirijor principal: ' || v_nume || '.');
  end if;
end;
$$;

-- ============ 7. Editarea unui cor confirmat de către Admini ============
-- Câmpuri permise: denumire, tip_formatie, structura_vocala, nivel, repertoriu, activitate.
-- Localitatea și instituția NU se schimbă de aici (țin de regiune și de lista instituțiilor).
-- Se modifică doar cheile trimise. Corurile neconfirmate le corectează dirijorul, prin clarificări.
create or replace function public.editeaza_cor_admin(p_id uuid, p_date jsonb) returns void
language plpgsql security definer set search_path = public as
$$
declare
  c public.coruri%rowtype;
  v_den text; v_rep text[]; v text; v_schimbari text[] := '{}';
  ETICHETE constant jsonb := '{"denumire":"nume","tip_formatie":"tip","structura_vocala":"structură vocală","nivel":"nivel","repertoriu":"repertoriu","activitate":"status"}';
begin
  select * into c from public.coruri where id = p_id for update;
  if not found or c.status = 'ciorna' then raise exception 'Corul nu există'; end if;
  if not public.gestioneaza_judet(c.judet_id) then
    raise exception 'Poți modifica doar corurile din regiunile tale';
  end if;
  if c.status <> 'confirmat' then
    raise exception 'Corurile neconfirmate le corectează dirijorul: folosește „Cere clarificări”';
  end if;
  if p_date is null or jsonb_typeof(p_date) <> 'object' then raise exception 'Date invalide'; end if;
  for v in select jsonb_object_keys(p_date) loop
    if not ETICHETE ? v then raise exception 'Câmpul % nu se poate modifica', v; end if;
  end loop;

  if p_date ? 'denumire' then
    v_den := nullif(trim(coalesce(p_date->>'denumire', '')), '');
    if v_den is null or length(v_den) not between 2 and 150 then raise exception 'Numele corului are între 2 și 150 de caractere'; end if;
    if v_den is distinct from c.denumire then c.denumire := v_den; v_schimbari := array_append(v_schimbari, 'nume'); end if;
  end if;
  if p_date ? 'tip_formatie' then
    v := nullif(trim(coalesce(p_date->>'tip_formatie', '')), '');
    if v is null or not public.in_lista('tip_formatie', v) then raise exception 'Tip de formație necunoscut'; end if;
    if v is distinct from c.tip_formatie then c.tip_formatie := v; v_schimbari := array_append(v_schimbari, 'tip'); end if;
  end if;
  if p_date ? 'structura_vocala' then
    v := nullif(trim(coalesce(p_date->>'structura_vocala', '')), '');
    if v is not null and not public.in_lista('structura_vocala', v) then raise exception 'Structură vocală necunoscută'; end if;
    if v is distinct from c.structura_vocala then c.structura_vocala := v; v_schimbari := array_append(v_schimbari, 'structură vocală'); end if;
  end if;
  if p_date ? 'nivel' then
    v := nullif(trim(coalesce(p_date->>'nivel', '')), '');
    if v is not null and not public.in_lista('nivel', v) then raise exception 'Nivel necunoscut'; end if;
    if v is distinct from c.nivel then c.nivel := v; v_schimbari := array_append(v_schimbari, 'nivel'); end if;
  end if;
  if p_date ? 'repertoriu' then
    if jsonb_typeof(p_date->'repertoriu') <> 'array' then raise exception 'Repertoriu invalid'; end if;
    v_rep := array(select distinct jsonb_array_elements_text(p_date->'repertoriu') order by 1);
    foreach v in array v_rep loop
      if not public.in_lista('repertoriu', v) then raise exception 'Repertoriu necunoscut: %', v; end if;
    end loop;
    if v_rep is distinct from array(select unnest(c.repertoriu) order by 1) then c.repertoriu := v_rep; v_schimbari := array_append(v_schimbari, 'repertoriu'); end if;
  end if;
  if p_date ? 'activitate' then
    v := p_date->>'activitate';
    if v is null or v not in ('activ','pasiv','inactiv') then raise exception 'Status de activitate invalid'; end if;
    if v is distinct from c.activitate then c.activitate := v; v_schimbari := array_append(v_schimbari, 'status'); end if;
  end if;

  if cardinality(v_schimbari) = 0 then return; end if;
  update public.coruri set denumire = c.denumire, tip_formatie = c.tip_formatie, structura_vocala = c.structura_vocala,
    nivel = c.nivel, repertoriu = c.repertoriu, activitate = c.activitate, actualizat_la = now()
  where id = p_id;
  insert into public.istoric_cor (cor_id, autor, tip, text)
    values (p_id, auth.uid(), 'editat', 'Modificat de admin: ' || array_to_string(v_schimbari, ', ') || '.');
end;
$$;

-- ============ 8. Editarea datelor unui dirijor de către Admini ============
-- Câmpuri permise: prenume, nume, telefon, functie. E-mailul (folosit la autentificare),
-- localitatea și instituția nu se schimbă de aici.
create or replace function public.editeaza_dirijor_admin(p_id uuid, p_date jsonb) returns void
language plpgsql security definer set search_path = public as
$$
declare p public.profile%rowtype; v text; k text;
begin
  select * into p from public.profile where id = p_id and rol = 'dirijor' for update;
  if not found then raise exception 'Dirijorul nu există'; end if;
  if not (public.este_admin() or (p.judet_id is not null and public.gestioneaza_judet(p.judet_id))) then
    raise exception 'Poți modifica doar dirijorii din regiunile tale';
  end if;
  if p_date is null or jsonb_typeof(p_date) <> 'object' then raise exception 'Date invalide'; end if;
  for k in select jsonb_object_keys(p_date) loop
    if k not in ('prenume','nume','telefon','functie') then raise exception 'Câmpul % nu se poate modifica', k; end if;
  end loop;
  if p_date ? 'prenume' then
    v := nullif(trim(coalesce(p_date->>'prenume', '')), '');
    if v is null or length(v) > 100 then raise exception 'Prenumele este obligatoriu (cel mult 100 de caractere)'; end if;
    p.prenume := v;
  end if;
  if p_date ? 'nume' then
    v := nullif(trim(coalesce(p_date->>'nume', '')), '');
    if v is null or length(v) > 100 then raise exception 'Numele este obligatoriu (cel mult 100 de caractere)'; end if;
    p.nume := v;
  end if;
  if p_date ? 'telefon' then
    v := nullif(trim(coalesce(p_date->>'telefon', '')), '');
    if v is not null and v !~ '^[0-9 +().-]{7,20}$' then raise exception 'Numărul de telefon nu pare valid'; end if;
    p.telefon := v;
  end if;
  if p_date ? 'functie' then
    v := nullif(trim(coalesce(p_date->>'functie', '')), '');
    if v is not null and not public.in_lista('functie', v) then raise exception 'Funcție necunoscută'; end if;
    p.functie := v;
  end if;
  update public.profile set prenume = p.prenume, nume = p.nume, telefon = p.telefon, functie = p.functie where id = p_id;
end;
$$;

-- ============ 9. Drepturi ============
revoke all on function public.lista_coruri(), public.numar_de_rezolvat(), public.lista_dirijori(),
  public.seteaza_status(uuid, text), public.atribuie_dirijor(uuid, uuid),
  public.editeaza_cor_admin(uuid, jsonb), public.editeaza_dirijor_admin(uuid, jsonb) from public, anon;
grant execute on function public.lista_coruri(), public.numar_de_rezolvat(), public.lista_dirijori(),
  public.seteaza_status(uuid, text), public.atribuie_dirijor(uuid, uuid),
  public.editeaza_cor_admin(uuid, jsonb), public.editeaza_dirijor_admin(uuid, jsonb) to authenticated;
