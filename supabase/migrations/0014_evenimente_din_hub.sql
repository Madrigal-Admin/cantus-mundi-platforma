-- 0014: Evenimentele primite din HUB-ul Madrigal.
-- Se rulează o singură dată, în Supabase (proiectul cantus-mundi) > SQL Editor, după 0013 și după backup.
--
-- HUB-ul este singura sursă a evenimentelor. El trimite automat aici orice eveniment de tip Cantus Mundi,
-- Symphonia Mundi, Academia de Dirijat sau Forum Cantus Mundi (vezi migration_31_trimitere_cantus.sql din HUB).
--  • evenimente: copia datelor din HUB (nu se editează aici). Datele proprii Cantus (înscrieri, prezență)
--    vor sta în tabele separate, legate de eveniment, ca o nouă trimitere din HUB să nu le atingă;
--  • un eveniment șters / anulat în HUB sau care nu mai are tip Cantus NU se șterge aici: devine „anulat în HUB”
--    și adminii (Admin General + reprezentanții regiunii) primesc o notificare;
--  • primirea se face doar cu parola comună (secret), generată aici o singură dată;
--  • „Sincronizează acum” (Admin General) îi cere HUB-ului să retrimită tot.

do $$ begin create extension if not exists pg_net; exception when others then raise notice 'pg_net: %', sqlerrm; end $$;

-- 1. Legătura cu HUB-ul (un rând, citit doar de funcțiile de mai jos) ---------------------------------------
create table if not exists public.hub_legatura (
  id int primary key default 1 check (id = 1),
  secret text not null,
  hub_url text,
  hub_cheie_publica text,
  ultima_primire timestamptz,
  ultima_cerere timestamptz,
  creat_la timestamptz not null default now()
);
alter table public.hub_legatura enable row level security;
revoke all on public.hub_legatura from public, anon, authenticated;

-- Se apelează doar din SQL Editor. Generează parola comună și o afișează (o copiezi în HUB).
-- Dacă se rulează din nou, păstrează parola existentă (ca să nu strice legătura), doar actualizează adresa HUB-ului.
create or replace function public.configureaza_legatura_hub(p_hub_url text, p_hub_cheie_publica text)
returns text language plpgsql security definer set search_path = public as $$
declare v_secret text;
begin
  if coalesce(p_hub_url, '') !~ '^https://[a-z0-9-]+\.supabase\.co/?$' then raise exception 'Adresa trebuie să fie de forma https://xxxx.supabase.co'; end if;
  select secret into v_secret from public.hub_legatura where id = 1;
  if v_secret is null then
    v_secret := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  end if;
  insert into public.hub_legatura (id, secret, hub_url, hub_cheie_publica) values (1, v_secret, rtrim(p_hub_url, '/'), trim(p_hub_cheie_publica))
  on conflict (id) do update set hub_url = excluded.hub_url, hub_cheie_publica = excluded.hub_cheie_publica;
  return v_secret;
end $$;
revoke all on function public.configureaza_legatura_hub(text, text) from public, anon, authenticated;

-- 2. Evenimentele (copia din HUB) -------------------------------------------------------------------------
create table if not exists public.evenimente (
  id uuid primary key default gen_random_uuid(),
  hub_id uuid not null unique,
  nume text not null,
  data date,
  ora_inceput text,
  ora_sfarsit text,
  locatie text,
  localitate text,
  judet text,
  siruta int,
  judet_id int references public.judete(id),
  organizator text,
  tipuri text[] not null default '{}',
  status_hub text,
  status_nume text,
  anulat boolean not null default false,          -- anulat în HUB, șters din HUB sau fără tip Cantus
  anulat_la timestamptz,
  primit_la timestamptz not null default now(),
  actualizat_la timestamptz not null default now()
);
create index if not exists evenimente_data_idx on public.evenimente (data);

alter table public.evenimente enable row level security;
revoke all on public.evenimente from public, anon, authenticated;
grant select on public.evenimente to authenticated;
-- Orice cont activ vede calendarul (dirijorii vor avea nevoie de el la înscrieri); modificările vin doar din HUB.
drop policy if exists "evenimente_citire" on public.evenimente;
create policy "evenimente_citire" on public.evenimente for select to authenticated using (public.rol_curent() is not null);

-- Tip nou de notificare: eveniment anulat în HUB (fără cor).
-- (tabelul notificari are coloana tip text liberă; nu e nevoie de schimbări.)

-- 3. Primirea din HUB ---------------------------------------------------------------------------------------
-- p_evenimente: listă de obiecte (vezi date_eveniment_cantus în HUB). p_complet = true la retrimiterea completă:
-- atunci evenimentele care nu mai sunt în listă devin „anulate în HUB”.
create or replace function public.primeste_evenimente_hub(p_secret text, p_evenimente jsonb, p_complet boolean default false)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_secret text; e jsonb; v_id uuid; v_anulat boolean; v_era_anulat boolean; v_judet int; v_siruta int; n int := 0;
  r record; d uuid; v_primite uuid[] := '{}';
begin
  select secret into v_secret from public.hub_legatura where id = 1;
  if v_secret is null or p_secret is distinct from v_secret then raise exception 'Neautorizat'; end if;
  if jsonb_typeof(p_evenimente) <> 'array' then raise exception 'Date invalide'; end if;

  for e in select * from jsonb_array_elements(p_evenimente) loop
    v_id := (e->>'hub_id')::uuid;
    if v_id is null then continue; end if;
    v_primite := v_primite || v_id;
    select anulat into v_era_anulat from public.evenimente where hub_id = v_id;

    if coalesce((e->>'retras')::boolean, false) then
      -- Nu mai e eveniment Cantus (șters sau fără tip). Îl păstrăm, marcat anulat.
      update public.evenimente set anulat = true, anulat_la = coalesce(anulat_la, now()), status_nume = 'Scos din HUB', actualizat_la = now()
        where hub_id = v_id and not anulat;
      v_anulat := true;
    else
      v_siruta := case when coalesce(e->>'siruta', '') ~ '^[0-9]{1,7}$' then (e->>'siruta')::int end;
      select l.judet_id into v_judet from public.localitati l where l.siruta = v_siruta;
      if v_judet is null and nullif(trim(e->>'judet'), '') is not null then
        select j.id into v_judet from public.judete j where lower(j.nume) = lower(trim(e->>'judet')) limit 1;
      end if;
      v_anulat := coalesce((e->>'anulat')::boolean, false);
      insert into public.evenimente as x (hub_id, nume, data, ora_inceput, ora_sfarsit, locatie, localitate, judet, siruta, judet_id,
                                          organizator, tipuri, status_hub, status_nume, anulat, anulat_la)
      values (v_id, coalesce(nullif(trim(e->>'nume'), ''), '(fără nume)'), (e->>'data')::date, e->>'ora_inceput', e->>'ora_sfarsit',
              e->>'locatie', e->>'localitate', e->>'judet', v_siruta, v_judet, e->>'organizator',
              coalesce(array(select jsonb_array_elements_text(e->'tipuri')), '{}'), e->>'status', e->>'status_nume',
              v_anulat, case when v_anulat then now() end)
      on conflict (hub_id) do update set
        nume = excluded.nume, data = excluded.data, ora_inceput = excluded.ora_inceput, ora_sfarsit = excluded.ora_sfarsit,
        locatie = excluded.locatie, localitate = excluded.localitate, judet = excluded.judet, siruta = excluded.siruta,
        judet_id = excluded.judet_id, organizator = excluded.organizator, tipuri = excluded.tipuri,
        status_hub = excluded.status_hub, status_nume = excluded.status_nume, anulat = excluded.anulat,
        anulat_la = case when excluded.anulat then coalesce(x.anulat_la, now()) end, actualizat_la = now();
    end if;
    n := n + 1;

    -- Notificare doar la trecerea în „anulat” a unui eveniment pe care îl aveam deja.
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

-- Notificarea „eveniment anulat”: Admin General + reprezentanții regiunii evenimentului.
-- (Când vor exista înscrieri, aici se adaugă și dirijorii corurilor înscrise.)
create or replace function public.notifica_eveniment_anulat(p_hub_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare ev record; d uuid;
begin
  select e.nume, e.data, j.regiune_id into ev from public.evenimente e left join public.judete j on j.id = e.judet_id where e.hub_id = p_hub_id;
  if not found then return; end if;
  for d in
    select p.id from public.profile p where p.rol = 'admin_general' and p.status = 'aprobat'
    union
    select rr.profil_id from public.reprezentanti_regiuni rr join public.profile p on p.id = rr.profil_id and p.status = 'aprobat'
      where ev.regiune_id is not null and rr.regiune_id = ev.regiune_id
  loop
    insert into public.notificari (destinatar, tip, cor_id, text)
    values (d, 'eveniment_anulat', null,
            'Evenimentul „' || ev.nume || '”' || coalesce(' din ' || to_char(ev.data, 'DD.MM.YYYY'), '') || ' a fost anulat sau scos din calendarul HUB.');
  end loop;
end $$;
revoke all on function public.notifica_eveniment_anulat(uuid) from public, anon, authenticated;

-- 4. „Sincronizează acum” (Admin General): îi cere HUB-ului să retrimită tot. Răspunsul vine în câteva secunde.
create or replace function public.cere_sincronizare_hub() returns text
language plpgsql security definer set search_path = public as $$
declare cfg record;
begin
  if not public.este_admin() then raise exception 'Doar Admin General poate cere sincronizarea'; end if;
  select * into cfg from public.hub_legatura where id = 1;
  if cfg.hub_url is null then raise exception 'Legătura cu HUB-ul nu este configurată încă'; end if;
  if cfg.ultima_cerere is not null and cfg.ultima_cerere > now() - interval '1 minute' then
    raise exception 'Ai cerut deja o sincronizare acum câteva secunde. Așteaptă un minut.';
  end if;
  if to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then raise exception 'Extensia pg_net nu este pornită'; end if;
  perform net.http_post(
    url := cfg.hub_url || '/rest/v1/rpc/retrimite_cantus',
    body := jsonb_build_object('p_secret', cfg.secret),
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', cfg.hub_cheie_publica, 'Authorization', 'Bearer ' || cfg.hub_cheie_publica),
    timeout_milliseconds := 10000
  );
  update public.hub_legatura set ultima_cerere = now() where id = 1;
  return 'Cererea a fost trimisă HUB-ului. Evenimentele se actualizează în câteva secunde.';
end $$;
revoke all on function public.cere_sincronizare_hub() from public, anon;
grant execute on function public.cere_sincronizare_hub() to authenticated;

-- Când a venit ultima dată ceva din HUB (afișat pe pagina Evenimente).
create or replace function public.stare_legatura_hub() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when coalesce(public.rol_curent(), '') in ('admin_general','reprezentant_zonal') then
    (select jsonb_build_object('configurata', hub_url is not null, 'ultima_primire', ultima_primire, 'ultima_cerere', ultima_cerere)
       from public.hub_legatura where id = 1)
  end
$$;
revoke all on function public.stare_legatura_hub() from public, anon;
grant execute on function public.stare_legatura_hub() to authenticated;
