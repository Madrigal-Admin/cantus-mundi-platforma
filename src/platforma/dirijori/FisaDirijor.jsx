import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { ACTIVITATE, incarcaListaCoruri, incarcaListaDirijori, mesajEroare } from '../../lib/admin.js'
import { formatData } from '../../lib/coruri.js'
import { incarcaListe } from '../../lib/liste.js'
import { numeAfisat } from '../../lib/nume.js'
import { Camp, Select, dinListe } from '../../components/Campuri.jsx'
import { Fisa, useDialog } from '../../components/Dialog.jsx'
import { StatusLista } from '../coruri/ListaCoruri.jsx'
import { StatusDirijor, schimbaStatusDirijor } from './ListaDirijori.jsx'

function Rand({ eticheta, children }) {
  return (
    <div className="dl-rand">
      <dt>{eticheta}</dt>
      <dd>{children || '—'}</dd>
    </div>
  )
}

function DateContact({ d, functii, onSalvat }) {
  const { anunta } = useDialog()
  const [editez, setEditez] = useState(false)
  const [f, setF] = useState(null)
  const [ocupat, setOcupat] = useState(false)

  function incepe() {
    setF({ prenume: d.prenume || '', nume: d.nume || '', telefon: d.telefon || '', functie: d.functie || '' })
    setEditez(true)
  }
  async function salveaza(e) {
    e.preventDefault()
    setOcupat(true)
    const { error } = await supabase.rpc('editeaza_dirijor_admin', { p_id: d.id, p_date: f })
    setOcupat(false)
    if (error) return anunta({ titlu: 'Nu s-a putut salva', text: mesajEroare(error), ton: 'eroare' })
    setEditez(false)
    onSalvat('Datele dirijorului au fost salvate.')
  }

  return (
    <section className="card plx-sectiune">
      <div className="fs-cap">
        <h2>Date de contact</h2>
        {d.gestionez && !editez && <button className="btn btn-small btn-outline" onClick={incepe}>Modifică</button>}
      </div>
      {editez ? (
        <form onSubmit={salveaza} className="fs-form">
          <div className="rand">
            <Camp label="Prenume" obligatoriu>{(id) => <input id={id} value={f.prenume} onChange={(e) => setF({ ...f, prenume: e.target.value })} maxLength={100} />}</Camp>
            <Camp label="Nume" obligatoriu>{(id) => <input id={id} value={f.nume} onChange={(e) => setF({ ...f, nume: e.target.value })} maxLength={100} />}</Camp>
            <Camp label="Telefon">{(id) => <input id={id} value={f.telefon} onChange={(e) => setF({ ...f, telefon: e.target.value })} maxLength={20} inputMode="tel" />}</Camp>
            <Camp label="Funcție">{(id) => <Select id={id} value={f.functie} onChange={(v) => setF({ ...f, functie: v })} optiuni={dinListe(functii)} gol="—" />}</Camp>
          </div>
          <div className="fs-butoane">
            <button className="btn btn-primary" disabled={ocupat}>Salvează</button>
            <button type="button" className="btn btn-outline" disabled={ocupat} onClick={() => setEditez(false)}>Renunță</button>
          </div>
          <p className="hint">E-mailul (folosit la autentificare), localitatea și instituția le schimbă doar dirijorul, din contul lui.</p>
        </form>
      ) : (
        <dl className="dl">
          <Rand eticheta="Nume">{numeAfisat(d)}</Rand>
          <Rand eticheta="E-mail">{d.email && <a className="lk" href={`mailto:${d.email}`}>{d.email}</a>}</Rand>
          <Rand eticheta="Telefon">{d.telefon && <a className="lk" href={`tel:${d.telefon}`}>{d.telefon}</a>}</Rand>
          <Rand eticheta="Funcție">{d.functie}</Rand>
          <Rand eticheta="Instituție">{d.institutie}</Rand>
          <Rand eticheta="Județ și localitate">{[d.judet, d.localitate].filter(Boolean).join(' · ')}</Rand>
          <Rand eticheta="Regiune">{d.regiune}</Rand>
        </dl>
      )}
    </section>
  )
}

// Fișa unui dirijor, pentru Admini, deschisă peste lista dirijorilor: date de contact, corurile lui, status și dezactivare.
export default function FisaDirijor() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { state } = useLocation()
  const { reincarcaLista } = useOutletContext() || {}
  const { confirma, anunta } = useDialog()
  const inchide = useCallback(() => (state?.dinLista ? navigate(-1) : navigate('/platforma/dirijori', { replace: true })), [state, navigate])
  const [d, setD] = useState(null)
  const [coruri, setCoruri] = useState([])
  const [functii, setFunctii] = useState([])
  const [eroare, setEroare] = useState('')
  const [ocupat, setOcupat] = useState(false)

  const incarca = useCallback(async () => {
    const [dirijori, lista, legaturi] = await Promise.all([
      incarcaListaDirijori(),
      incarcaListaCoruri(),
      supabase.from('coruri_dirijori').select('cor_id, principal').eq('profil_id', id),
    ])
    const gasit = dirijori.find((x) => x.id === id)
    if (!gasit) return setEroare('Dirijorul nu există sau nu ai acces la el.')
    const principal = new Map((legaturi.data || []).map((l) => [l.cor_id, l.principal]))
    setD(gasit)
    setCoruri(lista.filter((c) => principal.has(c.id)).map((c) => ({ ...c, principal: principal.get(c.id) })))
  }, [id])

  useEffect(() => {
    incarca().catch(() => setEroare('Fișa nu s-a putut încărca. Reîncarcă pagina.'))
    incarcaListe().then((l) => setFunctii(l.functie || [])).catch(() => {})
  }, [incarca])

  const dupa = (m) => {
    anunta({ titlu: 'Gata', text: m })
    incarca().catch(() => {})
    reincarcaLista?.()
  }

  async function schimbaStatus(status) {
    setOcupat(true)
    const err = await schimbaStatusDirijor(d, status, confirma)
    setOcupat(false)
    if (err) return anunta({ titlu: 'Nu s-a putut modifica', text: err, ton: 'eroare' })
    if ((status === 'inactiv') !== (d.status === 'inactiv')) dupa(status === 'inactiv' ? 'Contul a fost dezactivat. Corurile lui apar acum „Fără dirijor”.' : 'Contul a fost reactivat.')
  }

  if (!d)
    return (
      <Fisa eticheta="Fișa dirijorului" titlu={eroare ? 'Fișa nu s-a deschis' : 'Se încarcă…'} onInchide={inchide} latime={900}>
        {eroare ? <div className="alert alert-err" role="alert">{eroare}</div> : <p className="muted">Se încarcă…</p>}
      </Fisa>
    )

  const nume = numeAfisat(d) || d.email
  return (
    <Fisa
      eticheta="Fișa dirijorului"
      titlu={nume}
      sub={`Dirijor · cont creat la ${formatData(d.creat_la)}${d.gestionez ? '' : ' · doar citire (altă regiune)'}`}
      onInchide={inchide}
      latime={980}
      dreapta={
        <>
          <StatusDirijor activitate={d.activitate} />
          {d.gestionez && d.status === 'aprobat' && (
            <button className="btn btn-small btn-outline danger" disabled={ocupat} onClick={() => schimbaStatus('inactiv')}>Dezactivează contul</button>
          )}
          {d.gestionez && d.status === 'inactiv' && (
            <button className="btn btn-small btn-primary" disabled={ocupat} onClick={() => schimbaStatus('aprobat')}>Reactivează contul</button>
          )}
        </>
      }
    >

      <div className="plx-cols">
        <div className="fs-coloana">
          <DateContact d={d} functii={functii} onSalvat={dupa} />
          <section className="card plx-sectiune">
            <h2>Coruri ({coruri.length})</h2>
            {coruri.length === 0 ? (
              <p className="muted">Nu are coruri trimise. Ciornele lui nu apar aici.</p>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr><th>Cor</th><th>Rol</th><th>Coriști</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {coruri.map((c) => (
                      <tr key={c.id}>
                        <td><Link className="lk" to={`/platforma/coruri/${c.id}`} state={{ dinLista: true }}>{c.denumire}</Link><div className="meta">{[c.judet, c.localitate].filter(Boolean).join(' · ')}</div></td>
                        <td>{c.principal ? 'Principal' : 'Secundar'}</td>
                        <td>{c.nr_coristi}</td>
                        <td><StatusLista r={c} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
        <div>
          <section className="card plx-sectiune">
            <h2>Activitate</h2>
            <div className="fs-cifre">
              <div><span className="meta">Coruri active</span><strong>{d.coruri_active}</strong></div>
              <div><span className="meta">Coruri în total</span><strong>{d.nr_coruri}</strong></div>
            </div>
            <p className="hint">{ACTIVITATE[d.activitate].eticheta}: {d.activitate === 'inactiv' ? 'contul este dezactivat.' : d.activitate === 'activ' ? 'are cel puțin un cor activ.' : 'nu are niciun cor activ.'} Participările la evenimente apar aici după ce vine calendarul.</p>
          </section>
          <section className="card plx-sectiune">
            <h2>Dacă devine inactiv</h2>
            <p className="muted">
              Nu se mai poate autentifica. Corurile lui nu se șterg: apar în lista de coruri ca „Fără dirijor”, iar reprezentanții
              regiunii primesc o notificare. Din fișa corului se alege un dirijor nou. Dacă e reactivat, corurile care nu au primit
              alt dirijor revin la el.
            </p>
          </section>
        </div>
      </div>
    </Fisa>
  )
}
