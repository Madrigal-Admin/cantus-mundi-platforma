# Legătura HUB Madrigal → Cantus Mundi (evenimente)

HUB-ul trimite singur evenimentele de tip **Cantus Mundi, Symphonia Mundi, Academia de Dirijat, Forum Cantus Mundi**
către Cantus Mundi, imediat ce sunt create, modificate, anulate sau șterse. Cantus Mundi doar primește.

Sunt două proiecte Supabase diferite. Fiecare pas spune în care se lucrează.

| Unde | Proiect Supabase | Fișier |
|---|---|---|
| Cantus Mundi | `cantus-mundi` | `supabase/migrations/0014_evenimente_din_hub.sql` (acest repo) |
| HUB | `qgofoygismknlqipgrng` | `hub/migration_31_trimitere_cantus.sql` (repo-ul HUB-ului) |

## Configurare (o singură dată)

1. **Cantus Mundi** › SQL Editor: rulează `0014_evenimente_din_hub.sql`.
2. **Cantus Mundi** › SQL Editor: `select configureaza_legatura_hub('https://ADRESA-HUB.supabase.co', 'CHEIA-ANON-A-HUB-ULUI');`
   Rezultatul este parola comună (64 de caractere). Copiaz-o; nu o pune nicăieri altundeva.
3. **HUB** › SQL Editor: rulează `migration_31_trimitere_cantus.sql`.
4. **HUB** › SQL Editor: `select configureaza_legatura_cantus('https://ADRESA-CANTUS.supabase.co', 'CHEIA-ANON-A-CANTUS', 'PAROLA-DE-LA-PASUL-2');`
5. **HUB** › SQL Editor: `select trimite_cantus_complet();` — trimite acum toate evenimentele existente.

Adresele și cheile anon se găsesc în fiecare proiect la Project Settings › API (Project URL și cheia `anon public`).

## Verificare

- În Cantus Mundi › Calendar, cardul „Legătura cu HUB-ul” trebuie să arate „activă”.
- Modifică numele unui eveniment Cantus în HUB: în câteva secunde apare modificat în Cantus (reîncarcă pagina).

## Dacă ceva nu merge

- „Sincronizează acum” (Admin General, pagina Calendar) cere HUB-ului să retrimită tot.
- În HUB, ultimele trimiteri și răspunsurile lor: `select id, status_code, content from net._http_response order by id desc limit 10;`
- Schimbarea parolei: rulează din nou pasul 2 doar dacă ștergi întâi rândul din `hub_legatura` (altfel parola rămâne aceeași), apoi pasul 4.
