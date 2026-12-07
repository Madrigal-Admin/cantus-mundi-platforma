import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../../lib/supabase.js'
import { EVENIMENT_COR, STATUS_COR, editabil, formatData, formatDataOra, incarcaCor, numeCor, sub16 } from '../../lib/coruri.js'
import { StatusCor } from './CoruriMele.jsx'
import { PageHeader } from '../pages.jsx'

function Rand({ eticheta, children }) {
  return (
    <div className="dl-rand">
      <dt>{eticheta}</dt>
      <dd>{children || '—'}</dd>
    </div>
  )
}

// Pagina unui cor: statusul cererii, datele, coriștii și cronologia, cu acțiunile permise în starea curentă.
export default function PaginaCor() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { state } = useLocation()
  const [cor, setCor] = useState(null)
  const [eroare, setEroare] = useState('')
  const [mesaj, setMesaj] = useState(state?.mesaj || '')
  const [ocupat, setOcupat] = useState(false)

  const incarca = useCallback(
    () =>
      incarcaCor(id)
        .then((c) => setCor(c || false))
        .catch(() => setEroare('Corul nu s-a putut încărca. Reîncarcă pagina.')),
    [id],
  )
  useEffect(() => {
    incarca()
  }, [incarca])

  if (cor === false) return <Navigate to="/platforma/coruri" replace />
  if (cor === null) return eroare ? <div className="alert alert-err" role="alert">{eroare}</div> : <p className="muted">Se încarcă…</p>

  async function actiune(rpc, confirmare, dupa) {
    if (!window.confirm(confirmare)) return
    setEroare('')
    setMesaj('')
    setOcupat(true)
    const { error } = await supabase.rpc(rpc, { p_id: cor.id })
    setOcupat(false)
    if (error) return setEroare(error.message)
    dupa()
  }

  const retrage = () =>
    actiune('retrage_cor', 'Retragi cererea? Corul revine în ciornă, îl poți corecta și trimite din nou.', () => {
      setMesaj('Cererea a fost retrasă. Corul este din nou ciornă.')
      incarca()
    })
  const sterge = () =>
    actiune('sterge_cor', `Ștergi ciorna „${cor.denumire}” cu toți coriștii ei? Nu se poate anula.`, () => navigate('/platforma/coruri', { replace: true }))

  const st = STATUS_COR[cor.status]
  const localitate = cor.localitati?.nume || cor.localitate_text

  return (
    <>
      <div className="pl-fir"><Link className="lk" to="/platforma/coruri">Corurile mele</Link> › {cor.denumire}</div>
      <PageHeader titlu={numeCor(cor.tip_formatie, cor.denumire) || cor.denumire} text={[localitate, cor.judete?.nume].filter(Boolean).join(', ')}>
        <div className="butoane">
          {editabil(cor.status) && <Link className="btn btn-primary" to={`/platforma/coruri/${cor.id}/editeaza`}>{cor.status === 'clarificari' ? 'Corectează și retrimite' : 'Editează și trimite'}</Link>}
          {cor.status === 'in_asteptare' && <button className="btn btn-outline" disabled={ocupat} onClick={retrage}>Retrage cererea</button>}
          {cor.status === 'ciorna' && <button className="btn btn-outline danger" disabled={ocupat} onClick={sterge}>Șterge ciorna</button>}
        </div>
      </PageHeader>

      {mesaj && <div className="alert alert-ok" role="status">{mesaj}</div>}
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}

      <section className={`card plx-stare ${st.clasa}`}>
        <StatusCor status={cor.status} />
        <p>{cor.mesaj_decizie && ['clarificari', 'respins'].includes(cor.status) ? cor.mesaj_decizie : st.text}</p>
        {cor.trimis_la && <span className="meta">Trimis la {formatDataOra(cor.trimis_la)}</span>}
      </section>

      <div className="plx-doua">
        <section className="card plx-sectiune">
          <h2>Despre formație</h2>
          <dl className="dl">
            <Rand eticheta="Tip formație">{cor.tip_formatie}</Rand>
            <Rand eticheta="Localitate">{localitate && `${localitate}${cor.mediu ? ` (${cor.mediu})` : ''}`}</Rand>
            <Rand eticheta="Structură vocală">{cor.structura_vocala}</Rand>
            <Rand eticheta="Nivel">{cor.nivel}</Rand>
            <Rand eticheta="Repetiții">{cor.repetitii}</Rand>
            <Rand eticheta="Categorii de vârstă">{cor.categorii_varsta.join(', ')}</Rand>
            <Rand eticheta="Repertoriu">{cor.repertoriu.join(', ')}</Rand>
            <Rand eticheta="Instituție">{cor.institutii && `${cor.institutii.denumire}${cor.institutii.validata ? '' : ' (în verificare)'}`}</Rand>
            <Rand eticheta="E-mail instituție">{cor.email_institutie}</Rand>
            <Rand eticheta="Descriere">{cor.descriere}</Rand>
          </dl>
        </section>
        <section className="card plx-sectiune">
          <h2>Cronologie</h2>
          <ol className="cronologie">
            {cor.istoric_cor.map((e) => (
              <li key={e.id}>
                <strong>{EVENIMENT_COR[e.tip] || e.tip}</strong>
                <span className="meta">{formatDataOra(e.creat_la)}</span>
                {e.text && <p>{e.text}</p>}
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section className="card plx-sectiune">
        <h2>Coriștii ({cor.coristi.length})</h2>
        {cor.coristi.length === 0 ? (
          <p className="muted">Niciun corist adăugat încă.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Nume</th><th>Data nașterii</th><th>E-mail</th><th>Părinte</th><th>Clasa</th></tr>
              </thead>
              <tbody>
                {cor.coristi.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{[c.nume, c.prenume].filter(Boolean).join(' ') || '—'}</strong></td>
                    <td>{formatData(c.data_nasterii) || '—'}{sub16(c.data_nasterii) && <div className="meta">sub 16 ani</div>}</td>
                    <td>{c.email_contact || '—'}</td>
                    <td>{c.nume_parinte || '—'}</td>
                    <td>{c.clasa || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
