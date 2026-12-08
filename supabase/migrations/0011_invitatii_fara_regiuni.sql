-- 0011: invitațiile nu mai poartă regiuni
-- Rulează o singură dată în Supabase > SQL Editor (după 0010), DUPĂ backup.
-- Decizie (Doble, 8 dec 2026): regiunile se atribuie după ce contul există, din Conturi > Admini > „Alege regiuni”,
-- nu la invitație. Reprezentantul nou intră fără nicio regiune, iar Adminul General primește o notificare să i le atribuie.

-- 1. Funcția de invitare fără regiuni (varianta veche, cu 5 parametri, dispare)
drop function if exists public.invita_admin(text, text, text, uuid[], text);

create or replace function public.invita_admin(
  p_nume text, p_email text, p_rol text, p_functie text default null
) returns text
language plpgsql security definer set search_path = public as
$$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_nume text := trim(regexp_replace(coalesce(p_nume, ''), '\s+', ' ', 'g'));
  v_id uuid := gen_random_uuid();
  v_cod text;
begin
  if not public.este_admin() then raise exception 'Doar Admin General poate invita admini'; end if;
  if p_rol not in ('admin_general','reprezentant_zonal') then raise exception 'Tip de admin invalid'; end if;
  if v_nume = '' or position(' ' in v_nume) = 0 then raise exception 'Scrie numele și prenumele persoanei'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Adresa de e-mail nu este validă'; end if;
  if exists (select 1 from public.profile where lower(email) = v_email) then
    raise exception 'Există deja un cont cu această adresă.';
  end if;
  update public.invitatii_admini set stare = 'anulata'
    where email = v_email and stare = 'in_asteptare' and expira_la <= now();
  if exists (select 1 from public.invitatii_admini where email = v_email and stare = 'in_asteptare') then
    raise exception 'Există deja o invitație activă pentru această adresă. Poți genera un cod nou din listă.';
  end if;
  v_cod := public.genereaza_cod_invitatie();
  insert into public.invitatii_admini (id, email, nume, rol, functie, cod_hash, creat_de)
  values (v_id, v_email, left(v_nume, 200), p_rol, nullif(left(trim(coalesce(p_functie, '')), 200), ''),
          public.hash_cod_invitatie(v_id, v_cod), auth.uid());
  return v_cod;
end;
$$;

-- 2. profil_nou fără regiuni (înainte de a șterge coloana)
create or replace function public.profil_nou() returns trigger
language plpgsql security definer set search_path = public as
$$
declare
  inv public.invitatii_admini%rowtype;
  v_cod text := nullif(trim(coalesce(new.raw_user_meta_data->>'cod_invitatie', '')), '');
  v_nume text;
  v_acord timestamptz := case when new.raw_user_meta_data->>'acord_termeni' = 'true' then now() end;
  v_parti text[];
begin
  select * into inv from public.invitatii_admini
    where email = lower(trim(new.email)) and stare = 'in_asteptare' and expira_la > now() for update;

  if found then
    if v_cod is null then
      raise exception 'Această adresă are o invitație. Folosește pagina de invitație și codul primit.';
    end if;
    if inv.incercari >= 5 or inv.cod_hash <> public.hash_cod_invitatie(inv.id, v_cod) then
      raise exception 'Cod de invitație greșit sau invitație blocată.';
    end if;
    v_parti := regexp_split_to_array(inv.nume, '\s+');
    insert into public.profile (id, email, nume, prenume, rol, status, functie, acord_termeni_la)
    values (new.id, new.email, v_parti[array_length(v_parti, 1)],
            nullif(array_to_string(v_parti[1:array_length(v_parti, 1) - 1], ' '), ''),
            inv.rol, 'aprobat', inv.functie, v_acord);
    update public.invitatii_admini set stare = 'folosita', folosita_la = now(), profil_id = new.id where id = inv.id;
    if inv.creat_de is not null then
      insert into public.notificari (destinatar, tip, text)
      values (inv.creat_de, 'invitatie_folosita', inv.nume || ' și-a creat contul de ' ||
              case inv.rol when 'admin_general' then 'Admin General.' else 'Reprezentant Zonal. Atribuie-i regiunile din Conturi, secțiunea Admini.' end);
    end if;
    return new;
  end if;

  v_nume := left(trim(coalesce(new.raw_user_meta_data->>'nume', new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '')), 200);
  insert into public.profile (id, email, nume, status, acord_termeni_la)
  values (new.id, new.email, v_nume, 'aprobat', v_acord);
  return new;
end;
$$;

-- 3. Coloana de regiuni din invitații dispare
alter table public.invitatii_admini drop column if exists regiuni;

-- 4. Drepturi pentru funcția nouă
revoke all on function public.invita_admin(text, text, text, text) from public, anon, authenticated;
grant execute on function public.invita_admin(text, text, text, text) to authenticated;
