import { useEffect, useRef, useState } from 'react'
import Alege from '../../components/Alege.jsx'

// Filtrele compacte ale listelor de Admini: un buton „Filtre” care deschide un panou,
// iar filtrele active apar ca etichete (cu ✕) sub căutare.
//
// O definiție: { id, eticheta, tip, ... }
//   tip 'bife'      — mai multe alegeri: optiuni [{ valoare, eticheta }], test(r, valoare) pentru o bifă
//   tip 'alegere'   — o singură alegere din listă lungă: optiuni, test(r, valoare)
//   tip 'interval'  — de la / până la: numar(r) întoarce numărul rândului (sau null)
//   tip 'comutator' — da / nu: test(r)

export function valoriInitiale(definitii, peste = {}) {
  const v = {}
  for (const d of definitii) v[d.id] = d.tip === 'bife' ? [] : d.tip === 'interval' ? { min: '', max: '' } : d.tip === 'comutator' ? false : ''
  return { ...v, ...peste }
}

const nr = (s) => (s === '' || s === null || s === undefined || Number.isNaN(Number(String(s).replace(',', '.'))) ? null : Number(String(s).replace(',', '.')))

function activ(d, v) {
  if (d.tip === 'bife') return v.length > 0
  if (d.tip === 'interval') return nr(v.min) !== null || nr(v.max) !== null
  if (d.tip === 'comutator') return v === true
  return v !== ''
}

export function aplicaFiltre(randuri, definitii, valori) {
  const active = definitii.filter((d) => activ(d, valori[d.id]))
  if (!active.length) return randuri
  return randuri.filter((r) =>
    active.every((d) => {
      const v = valori[d.id]
      if (d.tip === 'bife') return v.some((x) => d.test(r, x))
      if (d.tip === 'comutator') return d.test(r)
      if (d.tip === 'alegere') return d.test(r, v)
      const n = d.numar(r)
      if (n === null || n === undefined) return false
      return (nr(v.min) === null || n >= nr(v.min)) && (nr(v.max) === null || n <= nr(v.max))
    }),
  )
}

function textEticheta(d, v) {
  const et = (x) => d.optiuni?.find((o) => o.valoare === x)?.eticheta || x
  if (d.tip === 'bife') return `${d.eticheta}: ${v.map(et).join(', ')}`
  if (d.tip === 'comutator') return d.eticheta
  if (d.tip === 'alegere') return `${d.eticheta}: ${et(v)}`
  const a = nr(v.min)
  const b = nr(v.max)
  return `${d.eticheta}: ${a !== null && b !== null ? `${a}–${b}` : a !== null ? `de la ${a}` : `până la ${b}`}`
}

export function EticheteFiltre({ definitii, valori, setValori }) {
  const active = definitii.filter((d) => activ(d, valori[d.id]))
  if (!active.length) return null
  return (
    <div className="flt-etichete">
      {active.map((d) => (
        <span key={d.id} className="flt-et">
          <span className="nowrap-ell">{textEticheta(d, valori[d.id])}</span>
          <button type="button" aria-label={`Scoate filtrul ${d.eticheta}`} onClick={() => setValori({ ...valori, [d.id]: valoriInitiale([d])[d.id] })}>✕</button>
        </span>
      ))}
      <button type="button" className="link-btn flt-sterge" onClick={() => setValori(valoriInitiale(definitii))}>Șterge toate</button>
    </div>
  )
}

export default function Filtre({ definitii, valori, setValori, rezultate, substantiv = ['rezultat', 'rezultate'] }) {
  const [deschis, setDeschis] = useState(false)
  const ref = useRef(null)
  const n = definitii.filter((d) => activ(d, valori[d.id])).length

  useEffect(() => {
    if (!deschis) return
    // Listele derulante din panou se deschid în afara lui (deasupra paginii): un click în ele nu închide panoul.
    const afara = (e) => !ref.current?.contains(e.target) && !e.target.closest?.('.alege-lista') && setDeschis(false)
    const esc = (e) => e.key === 'Escape' && setDeschis(false)
    document.addEventListener('mousedown', afara)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', afara)
      document.removeEventListener('keydown', esc)
    }
  }, [deschis])

  const set = (id, v) => setValori({ ...valori, [id]: v })

  return (
    <div className="flt" ref={ref}>
      <button type="button" className={`btn btn-outline flt-buton ${n ? 'on' : ''}`} aria-expanded={deschis} onClick={() => setDeschis(!deschis)}>
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M3 5h18l-7 8v6l-4 2v-8z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
        Filtre{n > 0 && <span className="flt-nr">{n}</span>}
      </button>
      {deschis && (
        <div className="flt-panou" role="dialog" aria-label="Filtre">
          <div className="flt-grila">
            {definitii.map((d) => (
              <fieldset key={d.id} className="flt-grup">
                <legend>{d.eticheta}</legend>
                {d.tip === 'bife' &&
                  d.optiuni.map((o) => {
                    const bifat = valori[d.id].includes(o.valoare)
                    return (
                      <label key={o.valoare} className={`flt-opt ${bifat ? 'on' : ''}`}>
                        <input type="checkbox" checked={bifat} onChange={() => set(d.id, bifat ? valori[d.id].filter((x) => x !== o.valoare) : [...valori[d.id], o.valoare])} />
                        <span className="nowrap-ell">{o.eticheta}</span>
                      </label>
                    )
                  })}
                {d.tip === 'comutator' && (
                  <label className={`flt-opt ${valori[d.id] ? 'on' : ''}`}>
                    <input type="checkbox" checked={valori[d.id]} onChange={() => set(d.id, !valori[d.id])} />
                    <span className="nowrap-ell">{d.text || 'Da'}</span>
                  </label>
                )}
                {d.tip === 'alegere' && <Alege value={valori[d.id]} onChange={(v) => set(d.id, v)} optiuni={d.optiuni} gol={d.gol || 'Oricare'} ariaLabel={d.eticheta} cautare />}
                {d.tip === 'interval' && (
                  <div className="flt-interval">
                    <input inputMode="decimal" placeholder="de la" aria-label={`${d.eticheta}: de la`} value={valori[d.id].min} onChange={(e) => set(d.id, { ...valori[d.id], min: e.target.value })} />
                    <span aria-hidden="true">–</span>
                    <input inputMode="decimal" placeholder="până la" aria-label={`${d.eticheta}: până la`} value={valori[d.id].max} onChange={(e) => set(d.id, { ...valori[d.id], max: e.target.value })} />
                  </div>
                )}
              </fieldset>
            ))}
          </div>
          <div className="flt-subsol">
            <button type="button" className="link-btn" onClick={() => setValori(valoriInitiale(definitii))}>Șterge filtrele</button>
            <button type="button" className="btn btn-primary" onClick={() => setDeschis(false)}>
              Arată {rezultate} {rezultate === 1 ? substantiv[0] : substantiv[1]}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// Comutatorul reprezentantului: regiunea lui (implicit) sau toată țara (restul doar în citire).
export function ComutatorZona({ zona, setZona, regiuniMele }) {
  const eticheta = regiuniMele.length === 1 ? regiuniMele[0] : regiuniMele.length > 1 ? `Regiunile mele (${regiuniMele.length})` : 'Regiunea mea'
  return (
    <div className="zona" role="radiogroup" aria-label="Ce zonă vezi">
      <button type="button" role="radio" aria-checked={zona === 'mele'} className={zona === 'mele' ? 'on' : ''} onClick={() => setZona('mele')} title={regiuniMele.join(', ')}>
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
        {eticheta}
      </button>
      <button type="button" role="radio" aria-checked={zona === 'tara'} className={zona === 'tara' ? 'on' : ''} onClick={() => setZona('tara')}>Toată țara</button>
    </div>
  )
}
