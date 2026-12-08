import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Outlet } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import { ACTIVITATE, useZona, incarcaListaDirijori, incarcaRegiuni, mesajEroare } from '../../lib/admin.js'
import { numeAfisat } from '../../lib/nume.js'
import { formatData } from '../../lib/coruri.js'
import { incarcaListe, norm } from '../../lib/liste.js'
import { PageHeader } from '../pages.jsx'
import TabelLista from '../lista/TabelLista.jsx'
import { BaraSegmente, Cifra, Clasament, numara } from '../lista/Grafice.jsx'
import Filtre, { ComutatorZona, EticheteFiltre, aplicaFiltre, valoriInitiale } from '../lista/Filtre.jsx'
import { useDialog } from '../../components/Dialog.jsx'

export const StatusDirijor = ({ activitate }) => <span className={`st ${ACTIVITATE[activitate].clasa}`}>{ACTIVITATE[activitate].eticheta}</span>

const editeaza = async (id, date) => mesajEroare((await supabase.rpc('editeaza_dirijor_admin', { p_id: id, p_date: date })).error)

// Dezactivarea are urmări (corurile rămân fără dirijor), de aceea cere confirmare.
export async function schimbaStatusDirijor(r, status, confirma) {
  if (status === r.status) return ''
  const nume = numeAfisat(r) || r.email
  const ok =
    status === 'inactiv'
      ? await confirma({
          titlu: `Dezactivezi contul lui ${nume}?`,
          text: 'Nu se mai poate autentifica. Corurile la care este dirijor principal apar „Fără dirijor” până alegi alt dirijor; reprezentanții regiunii primesc o notificare.',
          buton: 'Dezactivează',
          pericol: true,
        })
      : await confirma({ titlu: `Reactivezi contul lui ${nume}?`, text: 'Corurile care nu au primit între timp alt dirijor revin la el.', buton: 'Reactivează' })
  if (!ok) return ''
  return mesajEroare((await supabase.rpc('seteaza_status', { p_profil: r.id, p_status: status })).error)
}

// „Dirijori” pentru Admini: persoanele care gestionează coruri, din toată țara.
export default function ListaDirijori() {
  const { profil, esteAdmin } = useAuth()
  const { zona, setZona, regiuniMele, comutator } = useZona(profil, esteAdmin)
  const { confirma } = useDialog()
  const [randuri, setRanduri] = useState(null)
  const [regiuni, setRegiuni] = useState([])
  const [functii, setFunctii] = useState([])
  const [eroare, setEroare] = useState('')
  const [cautare, setCautare] = useState('')
  const [filtre, setFiltre] = useState(null)

  const incarca = useCallback(async () => setRanduri(await incarcaListaDirijori()), [])
  useEffect(() => {
    Promise.all([incarca(), incarcaRegiuni().then(setRegiuni), incarcaListe().then((l) => setFunctii(l.functie || []))]).catch(() =>
      setEroare('Lista nu s-a putut încărca. Reîncarcă pagina.'),
    )
  }, [incarca])

  // Zona: reprezentantul vede implicit dirijorii din regiunea lui; „Toată țara” arată și restul, doar în citire.
  const inZona = useMemo(
    () => (randuri || []).filter((r) => zona === 'tara' || r.gestionez).map((r) => ({ ...r, doarCitire: !r.gestionez })),
    [randuri, zona],
  )
  const schimbaZona = (z) => {
    setZona(z)
    if (filtre) setFiltre({ ...filtre, regiune: [] })
  }

  const definitii = useMemo(() => {
    const judete = [...new Set(inZona.map((r) => r.judet).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ro'))
    const regiune = { id: 'regiune', eticheta: 'Regiune', tip: 'bife', optiuni: regiuni.map((x) => ({ valoare: x.id, eticheta: x.nume })), test: (r, x) => r.regiune_id === x }
    return [
      ...(zona === 'tara' ? [regiune] : []),
      { id: 'status', eticheta: 'Status', tip: 'bife', optiuni: Object.entries(ACTIVITATE).map(([k, a]) => ({ valoare: k, eticheta: a.eticheta })), test: (r, x) => r.activitate === x },
      { id: 'judet', eticheta: 'Județ', tip: 'alegere', gol: 'Toate județele', optiuni: judete.map((j) => ({ valoare: j, eticheta: j })), test: (r, v) => r.judet === v },
      { id: 'functie', eticheta: 'Funcție', tip: 'alegere', optiuni: functii.map((f) => ({ valoare: f, eticheta: f })), test: (r, v) => r.functie === v },
      { id: 'coruri', eticheta: 'Număr de coruri', tip: 'interval', numar: (r) => r.nr_coruri },
    ]
  }, [inZona, regiuni, functii, zona])

  const valori = filtre || valoriInitiale(definitii)
  const filtrate = useMemo(() => aplicaFiltre(inZona, definitii, valori), [inZona, definitii, valori])
  const vizibile = useMemo(() => {
    const q = norm(cautare.trim())
    return q ? filtrate.filter((r) => norm(`${numeAfisat(r)} ${r.email} ${r.localitate || ''} ${r.judet || ''} ${r.institutie || ''}`).includes(q)) : filtrate
  }, [filtrate, cautare])

  const coloane = [
    {
      id: 'nume', eticheta: 'Nume dirijor', fixa: true,
      valoare: (r) => [r.nume, r.prenume].filter(Boolean).join(' ') || r.email,
      afis: (r) => (
        <span>
          <Link className="lk" to={`/platforma/dirijori/${r.id}`} state={{ dinLista: true }}>{numeAfisat(r) || r.email}</Link>
          {r.doarCitire && <span className="tl-citire-semn">doar citire</span>}
        </span>
      ),
      edit: {
        poate: (r) => r.gestionez,
        campuri: [{ cheie: 'prenume', eticheta: 'Prenume' }, { cheie: 'nume', eticheta: 'Nume' }],
        initial: (r) => ({ prenume: r.prenume || '', nume: r.nume || '' }),
        salveaza: (r, v) => editeaza(r.id, v),
      },
    },
    { id: 'regiune', eticheta: 'Regiune', implicit: true, valoare: (r) => r.regiune },
    { id: 'judet', eticheta: 'Județ și localitate', implicit: true, valoare: (r) => [r.judet, r.localitate].filter(Boolean).join(' · ') || null },
    { id: 'nr_coruri', eticheta: 'Nr. coruri', implicit: true, numeric: true, valoare: (r) => r.nr_coruri },
    {
      id: 'status', eticheta: 'Status', implicit: true,
      valoare: (r) => ACTIVITATE[r.activitate].eticheta,
      afis: (r) => <StatusDirijor activitate={r.activitate} />,
      edit: {
        poate: (r) => r.gestionez,
        campuri: [{ cheie: 'status', eticheta: 'Contul', optiuni: [{ valoare: 'aprobat', eticheta: 'Cont activ' }, { valoare: 'inactiv', eticheta: 'Inactiv' }] }],
        initial: (r) => ({ status: r.status }),
        salveaza: (r, v) => schimbaStatusDirijor(r, v.status, confirma),
      },
    },
    { id: 'email', eticheta: 'E-mail', valoare: (r) => r.email },
    {
      id: 'telefon', eticheta: 'Telefon', valoare: (r) => r.telefon,
      edit: { poate: (r) => r.gestionez, campuri: [{ cheie: 'telefon', eticheta: 'Telefon' }], initial: (r) => ({ telefon: r.telefon || '' }), salveaza: (r, v) => editeaza(r.id, v) },
    },
    {
      id: 'functie', eticheta: 'Funcție', valoare: (r) => r.functie,
      edit: {
        poate: (r) => r.gestionez,
        campuri: [{ cheie: 'functie', eticheta: 'Funcție', optiuni: [{ valoare: '', eticheta: '—' }, ...functii.map((f) => ({ valoare: f, eticheta: f }))] }],
        initial: (r) => ({ functie: r.functie || '' }),
        salveaza: (r, v) => editeaza(r.id, v),
      },
    },
    { id: 'institutie', eticheta: 'Instituție', valoare: (r) => r.institutie },
    { id: 'coruri_active', eticheta: 'Coruri active', numeric: true, valoare: (r) => r.coruri_active },
    { id: 'creat', eticheta: 'Cont creat', valoare: (r) => r.creat_la, afis: (r) => formatData(r.creat_la) },
  ]

  return (
    <>
      <PageHeader
        titlu="Dirijori"
        text={
          !comutator
            ? 'Persoanele care gestionează coruri, din toată țara. Click pe un dirijor deschide fișa lui.'
            : zona === 'mele'
              ? 'Dirijorii din regiunea ta. Doar pe ei îi poți modifica. Click pe un dirijor deschide fișa lui.'
              : 'Dirijorii din toată țara. În afara regiunii tale poți doar să vezi.'
        }
      >
        {comutator && <ComutatorZona zona={zona} setZona={schimbaZona} regiuniMele={regiuniMele} />}
      </PageHeader>
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
      {!randuri && !eroare && <p className="muted">Se încarcă…</p>}
      {randuri && (
        <>
          <section className="gr-rand" aria-label="Pe scurt">
            <Cifra eticheta="Total dirijori" n={filtrate.length} sub={`${filtrate.filter((r) => r.nr_coruri > 0).length} cu cel puțin un cor`} />
            <BaraSegmente
              titlu="Dirijori după status"
              segmente={Object.entries(ACTIVITATE).map(([k, a]) => ({ eticheta: a.eticheta, culoare: a.culoare, n: filtrate.filter((r) => r.activitate === k).length }))}
            />
            <Clasament titlu="Județele cu cei mai mulți dirijori" randuri={numara(filtrate, (r) => r.judet, 5)} gol="Dirijorii nu și-au completat încă județul." />
          </section>

          <div className="bara-filtre">
            <input type="search" value={cautare} onChange={(e) => setCautare(e.target.value)} placeholder="Caută nume, e-mail, localitate" aria-label="Caută" />
            <Filtre definitii={definitii} valori={valori} setValori={setFiltre} rezultate={filtrate.length} substantiv={['dirijor', 'dirijori']} />
          </div>
          <EticheteFiltre definitii={definitii} valori={valori} setValori={setFiltre} />

          <TabelLista
            cheie="dirijori"
            numeExport="dirijori"
            coloane={coloane}
            randuri={vizibile}
            sortInitial={{ id: 'nume', dir: 1 }}
            onSalvat={() => incarca().catch(() => setEroare('Lista nu s-a putut reîncărca.'))}
            gol="Niciun dirijor nu se potrivește filtrelor alese."
          />
          <p className="note">
            Statusul se calculează: <strong>activ</strong> = are cel puțin un cor activ; <strong>pasiv</strong> = niciun cor activ;
            <strong> inactiv</strong> = cont dezactivat. Poți modifica doar dirijorii din regiunile tale.
          </p>
        </>
      )}
      {/* Fișa dirijorului se deschide peste listă (ruta /platforma/dirijori/:id). */}
      <Outlet context={{ reincarcaLista: () => incarca().catch(() => {}) }} />
    </>
  )
}
