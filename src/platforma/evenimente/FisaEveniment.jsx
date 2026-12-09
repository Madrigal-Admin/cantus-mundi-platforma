import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Fisa } from '../../components/Dialog.jsx'
import { formatDataOra } from '../../lib/coruri.js'
import { dataScurta, incarcaEvenimente, loc, ore, stareEveniment } from '../../lib/evenimente.js'

// Fișa evenimentului, deschisă peste listă. Doar citire: datele vin din HUB.
// Aici vor apărea mai târziu înscrierile corurilor, prezența și adeverințele.
export default function FisaEveniment() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { state } = useLocation()
  const inchide = useCallback(() => (state?.dinLista ? navigate(-1) : navigate('/platforma/evenimente', { replace: true })), [state, navigate])
  const [e, setE] = useState(undefined)

  useEffect(() => {
    incarcaEvenimente()
      .then((l) => setE(l.find((x) => x.id === id) || null))
      .catch(() => setE(null))
  }, [id])

  if (e === undefined) return null
  if (e === null) {
    return (
      <Fisa titlu="Evenimentul nu a fost găsit" onInchide={inchide} latime={560}>
        <p className="muted">Poate a fost deschis dintr-un link vechi.</p>
      </Fisa>
    )
  }
  const s = stareEveniment(e)
  const rand = (eticheta, val) => (val ? <div><dt>{eticheta}</dt><dd>{val}</dd></div> : null)
  return (
    <Fisa eticheta={(e.tipuri || []).join(' · ') || 'Eveniment'} titlu={e.nume} sub={dataScurta(e.data)} dreapta={<span className={`st ${s.clasa}`}>{s.eticheta}</span>} onInchide={inchide} latime={720}>
      {e.anulat && (
        <div className="alert alert-err" role="status">
          Evenimentul a fost {s.eticheta === 'Scos din HUB' ? 'scos din calendarul HUB' : 'anulat în HUB'}
          {e.anulat_la ? ` la ${formatDataOra(e.anulat_la)}` : ''}. Rămâne aici pentru istoric.
        </div>
      )}
      <dl className="ev-detalii">
        {rand('Data', dataScurta(e.data))}
        {rand('Ora', ore(e))}
        {rand('Loc', loc(e))}
        {rand('Regiune', e.regiune)}
        {rand('Organizator', e.organizator)}
        {rand('Status în HUB', e.status_nume)}
        {rand('Actualizat din HUB', formatDataOra(e.actualizat_la))}
      </dl>
      <p className="note">Datele evenimentului se modifică doar în HUB. Înscrierile corurilor vor apărea aici în etapa următoare.</p>
    </Fisa>
  )
}
