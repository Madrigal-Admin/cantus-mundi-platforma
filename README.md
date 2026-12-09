# Cantus Mundi – platformă și site public

Stack: React + Vite, Supabase (bază de date, autentificare, stocare), Netlify (publicare).

## Structură
- `src/` – codul aplicației
- `supabase/migrations/` – scripturile SQL, în ordine (0001, 0002, ...). Se rulează în Supabase > SQL Editor.
- `netlify.toml` – setările de publicare
- `.env.example` – numele variabilelor de mediu necesare (valorile se pun în Netlify, nu în cod)

## Reguli de proiect
Regulile complete (la fiecare modificare, la baza de date, secrete, mentenanță) sunt în `docs/IGIENA-TEHNICA.md`. Pe scurt:
- `npm run lint` și `npm run build` trec înainte de fiecare livrare.
- Cod nefolosit se șterge; redirecturile se țin doar pentru adrese folosite public.
- Orice tabel nou: RLS + grant-uri explicite în aceeași migrare, iar drepturile se impun în baza de date.
- Aspectul urmează `docs/TEMA-VIZUALA.md` (culori, text, forme, piese gata de folosit).
- Nicio adresă de site în cod (`SITE_URL`) și nicio cheie secretă în GitHub.

## Ce conține
- Site public: pagini și secțiuni din Supabase (migrările 0002, 0003). Secțiunile sunt în `src/blocks/index.jsx`, înregistrate în `REGISTRY`.
- Conturi, roluri, regiuni, județe (migrarea 0004). Rolurile: Admin General, Reprezentant Zonal, Dirijor, Corist.
- Cont de dirijor și date proprii (migrarea 0006): dirijorul își creează cont (nume, e-mail, parolă, acord), intră imediat fără aprobare și completează „Datele proprii” (județ, localitate, instituție din liste oficiale). Listele SIRUTA (`localitati`) și rețeaua școlară (`institutii`) se încarcă din CSV-uri generate cu `supabase/scripts/pregateste_liste.py`; valorile fixe (funcții, studii, surse) sunt în `liste_valori`.
- Coruri și coriști (migrarea 0007): dirijorul creează corul (ciornă), adaugă coriștii și îl trimite la confirmare (`salveaza_cor`, `trimite_cor`, `retrage_cor`, `sterge_cor`). Paginile sunt în `src/platforma/coruri/`. Ciornele le vede doar dirijorul; coriștii îi văd doar dirijorul, reprezentantul regiunii corului și Admin General. La trimitere se creează o alertă în `notificari` pentru reprezentantul regiunii (sau pentru Admin General, dacă regiunea nu are reprezentant).
- Decizia asupra corurilor (migrarea 0008): reprezentantul regiunii corului sau Admin General (pentru orice regiune) confirmă corul sau cere clarificări (`decide_cor`); nu există „respins”. Verificările automate vin din `verificari_cor`. Cererile se rezolvă din fișa corului (vezi 0012). Clopoțelul de notificări: `src/components/Clopotel.jsx` (`marcheaza_notificari`).
- Modificări la corurile confirmate (migrarea 0009): dirijorul propune coriști noi (`propune_coristi`, stare „propus”), îi poate corecta sau retrage (`retrage_corist`); reprezentantul îi confirmă sau cere corecturi (`decide_coristi`). Scoaterea unui corist confirmat (`scoate_corist`) se aplică imediat, cu notificare. Dirijorul principal adaugă până la 2 dirijori secundari (`adauga_dirijor_secundar`, `scoate_dirijor_secundar`, lista din `dirijorii_corului`). La fiecare confirmare, dirijorii și coriștii intră în `gdpr_de_trimis` (doar coada; nu se trimite nimic, o citește doar Admin General).
- Fișele dirijorilor și ale corurilor (migrarea 0012): pentru Admini, paginile „Coruri” și „Dirijori” au un tablou de sus (totaluri, status, tip / județe), căutare, un buton „Filtre” cu panou compact și etichete pentru filtrele active (`src/platforma/lista/Filtre.jsx`), sortare prin click pe titlul coloanei, coloane la alegere (`src/platforma/lista/TabelLista.jsx`), export în Excel fără bibliotecă externă (`src/lib/excel.js`) și editare direct în tabel. Datele vin din `lista_coruri` și `lista_dirijori` (numărul de coriști și media de vârstă sunt doar totaluri). Click pe un rând deschide fișa ca fereastră peste listă (`src/platforma/coruri/FisaCor.jsx`, `src/platforma/dirijori/FisaDirijor.jsx`; adresele `/platforma/coruri/:id` și `/platforma/dirijori/:id` rămân, pentru notificări); tot în fișa corului se confirmă cererile și coriștii noi (pagina „Cereri de confirmat” nu mai există). Modificările trec doar prin `editeaza_cor_admin`, `editeaza_dirijor_admin`, `atribuie_dirijor` și `seteaza_status`, numai în regiunile proprii. Pagina „Admini” (`/platforma/conturi`) e doar pentru Admin General. Reprezentantul are în Coruri și Dirijori comutatorul „Regiunea mea / Toată țara” (`ComutatorZona`, `useZona`): implicit vede doar regiunea lui (și Acasă arată doar cifrele ei); în „Toată țara” restul e doar în citire, iar filtrul „Regiune” apare în panou.
- Piese de interfață în tema site-ului (`src/components/`): `Alege.jsx` (listă derulantă, în locul `<select>`), `Dialog.jsx` (`useDialog` cu `confirma` / `anunta`, în locul ferestrelor browserului, și `Fisa`, fereastra mare pentru fișe). `DialogProvider` e pus o singură dată, în `App.jsx`.
- Dashboard (`/platforma/dashboard`, migrarea 0013): pentru Admin General și pentru reprezentanți (la ei pornește din regiunea lor, cu comutatorul „Regiunea mea / Toată țara”). Folosește `lista_coruri`, `lista_dirijori` și `statistici_coristi` (doar numere pe vârste, fără date personale). Harta României (`src/lib/harta-romania.js`) vine din Natural Earth (domeniu public), simplificată o singură dată. Click pe hartă / regiune / legendă adaugă filtrul. „Exportă PDF” deschide tipărirea browserului cu un format A4 dedicat („Salvează ca PDF”). Layout compact (polish 9 dec.): 6 cifre pe un rând, 3–4 carduri pe rând, cam jumătate din înălțimea de dinainte; harta e roșie (județ fără coruri = roz deschis, București = cerc separat). Cardul „Acorduri GDPR” e rezervat până la etapa GDPR; cardul „Evenimente următoare” arată evenimentele primite din HUB.
- Contul stă sus în dreapta, lângă clopoțel (`src/components/MeniuCont.jsx`): Profilul meu, „Vezi platforma ca” (doar Admin General, cu pastila galbenă „Vezi ca: … ✕” cât timp previzualizezi), Ieși din cont.
- Cont de test: se șterge cu `supabase/scripts/sterge_cont_test.sql` (doar dirijori; șterge și corurile unde e dirijor principal).
- Platforma la `/platforma`: un cadru comun, cu meniu pe roluri în `src/platforma/menu.js`. Secțiunile marcate `soon: true` sunt încă neconstruite. Stilul platformei este în `src/platforma.css` (aplicat doar în `.plx`), iar regulile temei vizuale sunt în `docs/TEMA-VIZUALA.md`: orice pagină nouă le respectă.
- Culorile site-ului se schimbă din `setari_site` (cheia `design`).
- `0001_app_info.sql` rămâne doar ca istoric (tabel de verificare a legăturii inițiale).

- Evenimente din HUB (`/platforma/evenimente`, migrarea 0014): HUB-ul Madrigal trimite automat aici evenimentele de tip Cantus Mundi, Symphonia Mundi, Academia de Dirijat și Forum Cantus Mundi (la fiecare salvare, plus o retrimitere completă lunea la 04:00). Numele, data, locul și tipul se schimbă doar în HUB. Adminul General are „Sincronizează acum”. Un eveniment anulat / șters în HUB rămâne aici marcat anulat și Adminii primesc o notificare. Configurarea legăturii: `docs/LEGATURA-HUB.md`. Partea din HUB este `migration_31_trimitere_cantus.sql`, în repo-ul HUB-ului (nu aici).
- Setarea evenimentelor, înscrieri, jurizare, clasament (migrarea 0015, `src/platforma/evenimente/`): „Calendar” arată Adminilor etapa fiecărui eveniment și cine îl setează; pagina `/platforma/evenimente/:id` e aceeași adresă pentru Admini (`GestionareEveniment`) și dirijori (`EvenimentDirijor`). Setarea are 4 pași (`SetareEveniment`): mod de participare (înscrieri deschise / aleg eu corurile / informativ / pentru dirijori, plus jurizarea cu juriu din reprezentanți), cine vede evenimentul (piramidă regiune → județ → tip → detalii, cu estimare live din `estimeaza_coruri`), plafoane și termene, etape și publicare. Evenimentele naționale (Forum, Symphonia, fără județ) le setează doar Adminul General; restul, reprezentantul regiunii gazdă. Dirijorii văd un eveniment doar după publicare și doar dacă un cor de-al lor se încadrează (`eveniment_vizibil_dirijor`, în regula de citire a tabelului `evenimente`). Jurizarea (`/jurizare`) și clasamentul (`/clasament`) sunt doar pentru juriu, cine setează și Adminul General; notele nu ajung niciodată la dirijori. Materialul video se dă deocamdată ca link YouTube / Vimeo (TEMPORAR, doar pentru teste; vezi `docs/IGIENA-TEHNICA.md`, „Înainte de lansare”).

- Acasă (`/platforma`, Admin General și reprezentanți): „ce ai de făcut azi”, fără statistici: lista „De rezolvat” (cu buton Deschide la fiecare cor), evenimentele următoare, ultimele notificări și scurtături. Statisticile sunt doar în Dashboard.

## Comenzi
- `npm install` – instalează dependențele
- `npm run dev` – rulează local
- `npm run lint` – verifică codul
- `npm run build` – construiește pentru publicare
