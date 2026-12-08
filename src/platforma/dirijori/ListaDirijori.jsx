import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import { ACTIVITATE, inRegiune, incarcaListaDirijori, incarcaRegiuni, mesajEroare } from '../../lib/admin.js'
import { numeAfisat } from '../../lib/nume.js'
import { formatData } from '../../lib/coruri.js'
import { incarcaListe, norm } from '../../lib/liste.js'
import { PageHeader } from '../pages.jsx'
import TabelLista from '../lista/TabelLista.jsx'
import { BaraSegmente, Cifra, Clasament, numara } from '../lista/Grafice.jsx'

export const StatusDirijor = ({ activitate }) => <span className={`st ${ACTIVITATE[activitate].clasa}`}>{ACTIVITATE[activitate].eticheta}</span>

const editeaza = async (id, date) => mesajEroare((await supabase.rpc('editeaza_dirijor_admin', { p_id: id, p_date: date })).error)

// Dezactivarea are urmări (corurile rămân fără dirijor), de aceea cere confirmare.
export async function schimbaStatusDirijor(r, status) {
  if (status === r.status) return ''
  const nume = numeAfisat(r) || r.email
  const intrebare =
    status === 'inactiv'
      ? `Dezactivezi contul lui ${nume}?\n\nNu se mai poate autentifica, iar corurile la care este dirijor principal apar „Fără dirijor” până alegi alt dirijor. Reprezentanții regiunii primesc o notificare.`
      : `Reactivezi contul lui ${nume}? Corurile care nu au primit între timp alt dirijor revin la el.`
  if (!window.confirm(intrebare)) return ''
  return mesajEroare((await supabase.rpc('seteaza_status', { p_profil: r.id, p_status: status })).error)
}

// „Dirijori” pentru Admini: persoanele care gestionează coruri, din toată țara.
export default function ListaDirijori() {
  const { esteAdmin } = useAuth()
  const [randuri, setRanduri] = useState(null)
  const [regiuni, setRegiuni] = useState([])
  const [functii, setFunctii] = useState([])
  const [eroare, setEroare] = useState('')
  const [regiune, setRegiune] = useState(esteAdmin ? 'toate' : 'mele')
  const [status, setStatus] = useState('toate')
  const [cautare, setCautare] = useState('')

  const incarca = useCallback(async () => setRanduri(await incarcaListaDirijori()), [])
  useEffect(() => {
    Promise.all([incarca(), incarcaRegiuni().then(setRegiuni), incarcaListe().then((l) => setFunctii(l.functie || []))]).catch(() =>
      setEroare('Lista nu s-a putut încărca. Reîncarcă pagina.'),
    )
  }, [incarca])

  const dinRegiune = useMemo(() => (randuri || []).filter((r) => inRegiune(r, regiune)), [randuri, regiune])
  const vizibile = useMemo(() => {
    const q = norm(cautare.trim())
    return dinRegiune.filter(
      (r) =>
        (status === 'toate' || r.activitate === status) &&
        (!q || norm(`${numeAfisat(r)} ${r.email} ${r.localitate || ''} ${r.judet || ''} ${r.institutie || ''}`).includes(q)),
    )
  }, [dinRegiune, status, cautare])

  const coloane = [
    {
      id: 'nume', eticheta: 'Nume dirijor', fixa: true,
      valoare: (r) => [r.nume, r.prenume].filter(Boolean).join(' ') || r.email,
      afis: (r) => <Link className="lk" to={`/platforma/dirijori/${r.id}`}>{numeAfisat(r) || r.email}</Link>,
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
        salveaza: (r, v) => schimbaStatusDirijor(r, v.status),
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
      <PageHeader titlu="Dirijori" text="Persoanele care gestionează coruri, din toată țara. Click pe un dirijor deschide fișa lui." />
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
      {!randuri && !eroare && <p className="muted">Se încarcă…</p>}
      {randuri && (
        <>
          <section className="gr-rand" aria-label="Pe scurt">
            <Cifra eticheta="Total dirijori" n={dinRegiune.length} sub={`${dinRegiune.filter((r) => r.nr_coruri > 0).length} cu cel puțin un cor`} />
            <BaraSegmente
              titlu="Dirijori după status"
              segmente={Object.entries(ACTIVITATE).map(([k, a]) => ({ eticheta: a.eticheta, culoare: a.culoare, n: dinRegiune.filter((r) => r.activitate === k).length }))}
            />
            <Clasament titlu="Județele cu cei mai mulți dirijori" randuri={numara(dinRegiune, (r) => r.judet, 5)} gol="Dirijorii nu și-au completat încă județul." />
          </section>

          <div className="bara-filtre">
            <label>
              <span className="sr-only">Regiunea</span>
              <select value={regiune} onChange={(e) => setRegiune(e.target.value)}>
                {!esteAdmin && <option value="mele">Regiunile mele</option>}
                <option value="toate">Toate regiunile</option>
                {regiuni.map((r) => (
                  <option key={r.id} value={r.id}>{r.nume}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Status</span>
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="toate">Toate statusurile</option>
                {Object.entries(ACTIVITATE).map(([k, a]) => (
                  <option key={k} value={k}>{a.eticheta}</option>
                ))}
              </select>
            </label>
            <input type="search" value={cautare} onChange={(e) => setCautare(e.target.value)} placeholder="Caută nume, e-mail, localitate" aria-label="Caută" />
          </div>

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
    </>
  )
}
