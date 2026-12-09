# Igiena tehnică a platformei Cantus Mundi

Regulile de mai jos se aplică la FIECARE modificare sau funcție nouă. Verificările periodice (backup, conturi, costuri) sunt în nota „Igiena tehnică pentru Hub” din proiectul Claude și se aplică și aici.

## 1. La orice modificare (înainte de livrare)
1. `npm run lint` fără erori (prinde importuri și variabile nefolosite).
2. `npm run build` reușește.
3. Cod mort șters pe loc: pagini, componente, funcții, rute care nu mai sunt folosite. Nu se păstrează „pentru orice eventualitate”; istoricul rămâne în GitHub.
4. Redirecturile se țin doar pentru adrese deja folosite public (indexate, trimise în e-mailuri, salvate de utilizatori). Pentru adrese interne, se șterge ruta veche.
5. Fiecare fișier are un singur rol. O pagină nouă = un fișier nou, nu o adăugire într-un fișier mare.
6. Texte, culori, meniuri și liste de valori se țin în baza de date sau într-un fișier de configurare (`src/platforma/menu.js`), nu împrăștiate prin cod.
7. Orice pagină sau componentă nouă din platformă respectă `docs/TEMA-VIZUALA.md`: fără stiluri proprii, fără text rupt pe două rânduri în meniu, butoane și etichete.
8. README și acest document se actualizează în aceeași livrare cu schimbarea.

## 2. La orice modificare în baza de date
1. Doar prin migrări numerotate în `supabase/migrations/` (următorul număr liber). O migrare rulată nu se mai modifică; se adaugă una nouă.
2. Tabel nou: RLS pornit și grant-uri explicite în aceeași migrare; implicit nimic public.
3. Drepturile se impun în baza de date (RLS și funcții `security definer`), nu doar prin ascunderea unui buton sau a unei pagini.
4. Orice acțiune care schimbă rolul sau statusul unui cont trece printr-o funcție verificată, nu printr-un `update` direct.
5. Backup înainte de orice migrare pe date reale.
6. În migrare nu apar parole, chei sau date personale reale.

## 3. Securitate și secrete
- În repo nu intră niciodată `service_role`, cheia Brevo sau parole. Pe Netlify se pun doar `VITE_SUPABASE_URL` și `VITE_SUPABASE_ANON_KEY` (cheia publică).
- Variabilele `VITE_*` sunt vizibile oricui în browser: nimic secret nu are voie să le folosească.
- Nicio adresă de site nu se scrie în cod; se folosește `SITE_URL` (`src/lib/config.js`).
- Date personale: doar ce e necesar (nume, e-mail, dată naștere). Fără CNP.

## 4. Lunar / la trei luni
- `npm audit` și actualizarea versiunilor minore, cu testare înainte de publicare. Actualizările majore (React, Vite, React Router) se planifică separat, o dată pe an.
- Se verifică în Supabase, la Advisors, avertismentele de securitate.
- Tabelele sau rutele rămase nefolosite se șterg, după backup.

## 5. Structura codului (unde se pune ce)
- `src/pages/` – pagini ale site-ului public și ale conturilor (autentificare, înregistrare).
- `src/blocks/` – secțiunile site-ului public.
- `src/platforma/` – cadrul și paginile panoului (meniu pe roluri în `menu.js`, iconițe în `Icon.jsx`). Stilul: `src/platforma.css`, regulile în `docs/TEMA-VIZUALA.md`.
- `src/auth/` – autentificare și protecția paginilor.
- `src/lib/` – acces la baza de date și funcții comune.
- `src/components/` – componente comune (antet, subsol, `Combobox`, `Alege` (listă derulantă), `Dialog` (confirmări, mesaje, fișe), `BaraSus`, `Campuri` pentru câmpuri de formular, `CampuriLoc` pentru localitate și instituție).
- `src/platforma/coruri/` – paginile corurilor: pentru dirijor (listă, formular, pagina corului) și pentru Admini (`ListaCoruri`, `FisaCor`, cu decizia asupra cererii). Aceeași adresă `/platforma/coruri/:id` arată fișa pentru Admini și pagina corului pentru dirijor (`CorulDupaRol`).
- `src/platforma/dirijori/` – lista și fișa dirijorilor, pentru Admini.
- `src/platforma/evenimente/` – Calendarul: lista pentru Admini, calendarul dirijorului, pagina evenimentului (aceeași adresă, alt conținut pe rol: `index.jsx`), setarea în 4 pași, jurizarea și clasamentul. `Etape.jsx` are eticheta etapei și cronologia.
- `src/platforma/lista/` – piesele comune ale listelor de Admini: `TabelLista` (sortare, coloane, export, editare în tabel) și `Grafice` (cifre, bare), `Filtre` (panoul de filtre și etichetele).
- `supabase/migrations/` – schema bazei de date.
- `supabase/scripts/` – scripturi folosite manual (pregătirea listelor CSV, ștergerea conturilor de test); nu sunt migrări.

## 5b. Liste oficiale (SIRUTA, rețeaua școlară)
- Sunt tabele proprii (`localitati`, `institutii`), legate prin codul SIRUTA; aplicația nu depinde de servicii externe la rulare.
- Reîmprospătare: SIRUTA o dată pe an, rețeaua școlară în septembrie–octombrie. Se rulează `pregateste_liste.py` pe fișierele noi și se importă CSV-urile (actualizare după cheie, nu ștergere: instituțiile adăugate de utilizatori rămân).
- Dirijorii noi sunt creați cu status „aprobat”; confirmarea vine la nivel de cor.

## 5c. Coruri
- Stările corului: ciornă → în așteptare → (clarificări cerute → în așteptare) → confirmat. Nu există „respins” (decizie Doble, 7 dec 2026): un cor rămâne corectabil până la confirmare. Le schimbă doar funcțiile din baza de date, niciodată un `update` direct.
- Coriștii: fără CNP. Regula „sub 16 ani = e-mailul și numele părintelui” se verifică la trimitere, în baza de date.
- Cine decide: reprezentantul regiunii corului sau Admin General (oricare regiune). Reprezentanții citesc corurile și dirijorii din toată țara; coriștii doar în regiunile lor.
- Corul confirmat (Lotul 4): coriștii noi trec prin „propus” → confirmat de reprezentant (sau „corectură cerută”, cu mesaj). Scoaterea unui corist e imediată (stare „scos”, rândul rămâne pentru istoric); corul păstrează minimum 1 corist confirmat.
- Cronologia corului (`istoric_cor`) e vizibilă tuturor adminilor din țară: în ea nu se scriu nume de coriști, doar numere. Numele apar doar în notificările reprezentantului regiunii.
- Dirijorii secundari (max. 2) au aceleași drepturi ca principalul, mai puțin ștergerea corului și gestionarea dirijorilor. Profilul altui dirijor nu se citește direct (RLS): lista vine din `dirijorii_corului`.
- `gdpr_de_trimis` e doar coada pentru etapa GDPR: un rând per corist confirmat (destinatar „corist” de la 16 ani, altfel „parinte”) și unul per dirijor (o singură dată per persoană). Coristul scos înainte de trimitere → „anulat”. Nu se trimite nimic până la etapa GDPR.
- Câmpurile `sursa` și `id_extern` (pe `coruri` și `coristi`) sunt rezervate importului bazei vechi.

## 5d. Invitații pentru admini (0010)
- Singura cale de a crea conturi de Admin General / Reprezentant Zonal fără ca persoana să fi avut cont: `invita_admin`. Doar Admin General o apelează. Rolul nu se ia niciodată dintr-un formular public.
- Codul de invitație: 10 caractere (alfabet fără O/0/I/1/L), 50 de biți; salvat ca hash SHA-256 cu id-ul invitației ca sare. Tabelul `invitatii_admini` nu expune `cod_hash` nici Adminului General (drepturi pe coloane).
- Protecție la „furtul” adresei: dacă există o invitație activă pe o adresă, `profil_nou` refuză înregistrarea fără cod corect. După expirare sau anulare, adresa se poate înregistra normal.
- Numărătoarea de coduri greșite (max. 5) se face în `verifica_invitatie`; încercările directe de `signUp` cu cod greșit sunt respinse, dar nu sunt numărate (tranzacția se anulează). Riscul e neglijabil: 50 de biți plus limitele Supabase pe înregistrări.
- Dacă în Supabase este activată confirmarea e-mailului, contul se creează oricum la `signUp`, iar persoana confirmă e-mailul înainte de prima autentificare.
- Metoda veche `numeste_admin` nu mai există (ștearsă în 0010, împreună cu formularul din interfață). Singura intrare în rolul de admin este invitația; `schimba_tip_admin` lucrează doar pe admini existenți și activi.
- Protecția Adminului General: nu-ți poți schimba singur tipul, nu-ți poți retrage singur drepturile, `retrage_admin` refuză retragerea ultimului Admin General, iar `seteaza_status` refuză conturile de admin (se gestionează doar din secțiunea Admini). Astfel contul inițial nu se poate pierde pe ocolite.
- Limită cunoscută: o persoană care are deja cont (de ex. un dirijor care devine reprezentant) nu poate fi invitată cu aceeași adresă; `invita_admin` refuză conturile existente. Dacă apare nevoia, se adaugă „acceptă invitația” din contul existent.
- Regiunile nu fac parte din invitație (0011): reprezentantul nou intră fără regiuni, iar Adminul General primește o notificare să i le atribuie (`seteaza_regiuni_admin`). Previzualizarea „Vezi ca → Reprezentant Zonal” ascunde și secțiunea Admini, ca să arate exact ce vede un reprezentant real (drepturile reale ale Adminului General rămân neschimbate).
- Câmpul `functie` din invitație ajunge în profil; îl folosim mai târziu la adeverințe și diplome (cine semnează).

## 5e. Fișe, status de activitate, dirijor dezactivat (0012)
- Conturile au doar două stări: `aprobat` și `inactiv` (constrângere în baza de date). „În așteptare” și „Respins” au fost scoase, împreună cu funcția nefolosită `seteaza_rol`.
- Corul are `activitate`: activ / pasiv / inactiv. Până la calendar se pune manual (doar la corurile confirmate, în regiunea proprie). **Portiță pentru calendar:** după ce există participări la evenimente, „activ” (cel puțin un eveniment în ultimul an) și „pasiv” (doar mai demult) se calculează; „inactiv” rămâne manual. Locul de schimbat: `lista_coruri` și `editeaza_cor_admin`.
- Statusul dirijorului nu se salvează, se calculează în `lista_dirijori`: inactiv = cont dezactivat; activ = cel puțin un cor confirmat și activ; altfel pasiv.
- Dirijor dezactivat (`seteaza_status`): legăturile cu corurile NU se șterg. Corurile la care era principal apar „Fără dirijor” (`de_rezolvat = 'fara_dirijor'`), cu istoric și notificare `cor_fara_dirijor` către reprezentanții regiunii. La reactivare, corurile care nu au primit alt dirijor revin la el. `atribuie_dirijor` alege un dirijor principal nou (activ, cu date completate); fostul principal e scos din cor și, dacă e activ, primește notificarea `cor_preluat` (fără legătură spre cor, pentru că nu-l mai vede).
- „De rezolvat” (insigna de la Coruri, bannerul din listă, cadranul de pe Acasă) se calculează într-un singur loc, `lista_coruri` / `numar_de_rezolvat`: cerere în așteptare, coriști noi de confirmat, cor fără dirijor activ, doar în regiunile contului.
- Editarea de către Admini: doar corurile confirmate (cele neconfirmate le corectează dirijorul, prin clarificări) și doar câmpurile permise. Localitatea, instituția și e-mailul nu se schimbă de aici, pentru că țin de regiune, de lista instituțiilor și de autentificare. Fiecare modificare a corului intră în cronologie (`editat`).
- Dashboard: o singură pagină pentru Admin General și reprezentanți; grilă de 12 coloane, compactă (rânduri 6+3+3 / 3+3+3+3 / 4+5+3; înălțimi minime 318 / 206 / 228 px), responsive la 1320 și 640 px (sub 1320: 2 carduri pe rând, evenimentele coboară sub perechea „Coruri noi” + GDPR prin `order`); stiluri `.db-*` în `platforma.css`, inclusiv `@media print` pentru PDF. Datele noi: doar `statistici_coristi` (0013). **Portiță:** cardul Acorduri GDPR (după etapa GDPR) are deja locul în grilă.
- Zona reprezentantului (`useZona` în `src/lib/admin.js`): „mele” implicit, „tara” la cerere; aceeași alegere pentru Coruri și Dirijori, ținută în browser per cont. E doar afișare: drepturile reale vin din `gestionez` (calculat în baza de date), deci rândurile din alte regiuni nu se pot modifica oricum.
- Coloanele alese în liste se țin în browser (`localStorage`, cu rezervă dacă lipsește); nu sunt date de business.

## 5e2. Acasă și Dashboard (polish 9 dec.)

- Acasă = acțiuni (De rezolvat, evenimente, notificări, scurtături); Dashboard = statistici. Nu se pun cifre în Acasă și nu se pune „De rezolvat” în Dashboard.
- Harta: scara de culoare are un minim vizibil (un singur cor = roșu plin), județele fără coruri sunt roz (`#f7e4de`), București are cerc propriu (`.db-bucuresti`). Destinațiile notificărilor stau într-un singur loc: `src/lib/notificari.js` (folosit de clopoțel și de Acasă).

## 5f. Evenimente din HUB (0014)

- HUB-ul este singura sursă. Tabelul `evenimente` e o copie: nu se scrie în el din aplicație (nicio politică de scriere), doar `primeste_evenimente_hub` (apelată de HUB cu parola comună din `hub_legatura`).
- Datele proprii Cantus (setări, înscrieri, juriu, note; mai târziu prezență, adeverințe) stau în tabele separate, legate prin `evenimente.id` (0015), ca o retrimitere din HUB să nu le atingă niciodată.
- Nimic nu se șterge: anulat / șters / fără tip Cantus în HUB → `anulat = true`. Notificarea `eveniment_anulat` pleacă doar la trecerea din activ în anulat, la Admini și la dirijorii corurilor înscrise sau alese.
- Parola comună (`hub_legatura.secret`, `cantus_legatura.secret` în HUB) nu se citește din aplicație și nu se pune în cod sau în Netlify. Dacă se schimbă, se rulează din nou configurarea în ambele proiecte (`docs/LEGATURA-HUB.md`).
- Județul evenimentului se află din codul SIRUTA trimis de HUB (sau, în lipsă, după numele județului). Evenimentele fără județ (online, naționale) apar la toți reprezentanții.
- Trimiterea e asincronă (pg_net): o eroare de rețea nu blochează niciodată salvarea în HUB; plasa de siguranță e retrimiterea completă (lunea / „Sincronizează acum”).

## 5g. Setarea evenimentelor, înscrieri, jurizare (0015)

- Tabele: `evenimente_setari` (1 rând pe eveniment; criteriile de vizibilitate în `criterii` jsonb), `evenimente_juriu`, `evenimente_inscrieri`, `evenimente_note`. Setările și juriul le citesc doar Adminii; înscrierile și notele nu se citesc direct din tabele, ci doar prin funcții (`inscrieri_eveniment`, `note_eveniment`, `evenimentele_mele`), care filtrează pe drepturi.
- Cine face ce: `poate_seta_eveniment` (Adminul General oricând; reprezentantul regiunii gazdă la evenimentele regionale), `gestioneaza_inscriere` (cine setează + reprezentantul regiunii corului), `e_jurat`, `vede_notele` (juriu + cine setează + Adminul General). Regulile sunt în baza de date, nu doar în butoane.
- Etapa (`etapa_eveniment`) se calculează la citire: etapa mutată manual sau, dacă e mai departe, cea dată de calendar (deschiderea și termenul înscrierilor, plafonul atins, ziua evenimentului). Publicarea programată funcționează la fel (vizibil de la `publicare_la`), deci nu e nevoie de job programat. La publicarea programată nu pleacă notificare; la „Publică acum”, da.
- Criteriile (`coruri_dupa_criterii`) sunt aceleași pentru estimare, vizibilitate și înscriere: o listă goală la un nivel = fără restricție. Regiunea gazdă se adaugă mereu la evenimentele regionale.
- Schimbarea datei în HUB, după publicare, se păstrează în `data_anterioara` și se anunță doar responsabilul; dirijorii sunt anunțați doar dacă el apasă „Anunță dirijorii înscriși”. Termenele nu se mută singure.
- Video: coloanele `video_sursa` ('link' / 'fisier'), `video_link`, `video_fisier` sunt varianta finală; acum se acceptă doar 'link'.

### Înainte de lansare (de nu uitat)
1. **GDPR la înscriere:** acum, la teste, se pot bifa toți coriștii confirmați (`verifica_coristi_inscriere`). La lansare se permit doar coriștii cu acordul GDPR semnat (după etapa GDPR), iar textul de test din formularul de înscriere (`EvenimentDirijor.jsx`) se scoate.
2. **Video:** linkul YouTube / Vimeo e temporar. Se înlocuiește cu încărcarea fișierului în Shared Drive-ul organizației (`cantusmundi.com`), citit doar de platformă (cont tehnic, Edge Function care verifică drepturile și trimite videoul în bucăți). Se scot atunci: `link_video_valid`, ramura 'link' din `inscrie_cor`, `linkVideoValid` / `adresaRedare` din `src/lib/evenimente.js` și iframe-urile YouTube / Vimeo.
3. Supabase trece pe planul Pro (traficul video).

## 6. Avertismente cunoscute
- `npm audit` raportează probleme în `vite` și `esbuild` (versiunile 5.x / 0.21). Ele afectează doar serverul de dezvoltare local (`npm run dev`), nu site-ul publicat. Se rezolvă prin actualizarea majoră a lui Vite, planificată o dată pe an (stare la 7 nov 2026: neactualizat).
- `react-router` 6.30: avertisment de severitate medie (redirecționare deschisă prin backslash în `<Link>`); se rezolvă doar prin trecerea la React Router 7, o actualizare majoră. Riscul este mic aici: linkurile vin din conținutul editat doar de Admin General, iar `SmartLink` trimite adresele externe prin `<a>`, nu prin router. Se reevaluează la actualizarea anuală.
