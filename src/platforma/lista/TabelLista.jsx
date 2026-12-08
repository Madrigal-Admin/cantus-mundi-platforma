import { useEffect, useMemo, useRef, useState } from 'react'
import { colator } from '../../lib/liste.js'
import { usePreferinta } from '../../lib/admin.js'
import { descarcaExcel } from '../../lib/excel.js'

// Tabelul comun al listelor de Admini (coruri, dirijori): sortare, coloane la alegere,
// export în Excel și editare direct în tabel.
//
// O coloană: {
//   id, eticheta, implicit (vizibilă la început), fixa (nu se poate ascunde),
//   valoare: (r) => text | număr | null      — folosită la sortare și la export,
//   afis: (r) => JSX                          — opțional, cum apare în tabel,
//   edit: { poate: (r) => bool, campuri: [{ cheie, eticheta, optiuni? }], initial: (r) => {cheie: valoare},
//           salveaza: async (r, valori) => mesaj de eroare sau '' }
// }

function compara(a, b) {
  const goalA = a === null || a === undefined || a === ''
  const goalB = b === null || b === undefined || b === ''
  if (goalA || goalB) return goalA && goalB ? 0 : goalA ? 1 : -1 // golurile mereu la final
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return colator.compare(String(a), String(b))
}

const textExport = (v) => (Array.isArray(v) ? v.join(', ') : v)

function Editor({ col, rand, onGata }) {
  const [valori, setValori] = useState(() => col.edit.initial(rand))
  const [eroare, setEroare] = useState('')
  const [ocupat, setOcupat] = useState(false)
  const primul = useRef(null)
  useEffect(() => primul.current?.focus(), [])

  async function salveaza(e) {
    e?.preventDefault()
    setOcupat(true)
    const err = await col.edit.salveaza(rand, valori)
    setOcupat(false)
    if (err) setEroare(err)
    else onGata(true)
  }

  return (
    <form className="tl-editor" onSubmit={salveaza} onKeyDown={(e) => e.key === 'Escape' && onGata(false)}>
      {col.edit.campuri.map((c, i) =>
        c.optiuni ? (
          <select
            key={c.cheie}
            ref={i === 0 ? primul : null}
            aria-label={c.eticheta}
            value={valori[c.cheie] ?? ''}
            onChange={(e) => setValori({ ...valori, [c.cheie]: e.target.value })}
          >
            {c.optiuni.map((o) => (
              <option key={o.valoare} value={o.valoare}>{o.eticheta}</option>
            ))}
          </select>
        ) : (
          <input
            key={c.cheie}
            ref={i === 0 ? primul : null}
            aria-label={c.eticheta}
            placeholder={c.eticheta}
            value={valori[c.cheie] ?? ''}
            onChange={(e) => setValori({ ...valori, [c.cheie]: e.target.value })}
          />
        ),
      )}
      <button type="submit" className="btn btn-small btn-primary" disabled={ocupat} title="Salvează (Enter)">✓</button>
      <button type="button" className="btn btn-small btn-outline" disabled={ocupat} onClick={() => onGata(false)} title="Renunță (Esc)">✕</button>
      {eroare && <div className="tl-eroare" role="alert">{eroare}</div>}
    </form>
  )
}

export default function TabelLista({ coloane, randuri, cheie, numeExport, sortInitial, onSalvat, gol = 'Nu există rezultate.' }) {
  const implicite = coloane.filter((c) => c.implicit || c.fixa).map((c) => c.id)
  const [vizibile, setVizibile] = usePreferinta(`cm-coloane-${cheie}`, implicite)
  const [sort, setSort] = useState(sortInitial || { id: coloane[0].id, dir: 1 })
  const [editat, setEditat] = useState(null) // { rand, col }
  const [meniu, setMeniu] = useState(false)
  const refMeniu = useRef(null)

  useEffect(() => {
    if (!meniu) return
    const inchide = (e) => !refMeniu.current?.contains(e.target) && setMeniu(false)
    const esc = (e) => e.key === 'Escape' && setMeniu(false)
    document.addEventListener('mousedown', inchide)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', inchide)
      document.removeEventListener('keydown', esc)
    }
  }, [meniu])

  const colVizibile = coloane.filter((c) => c.fixa || vizibile.includes(c.id))
  const colSort = coloane.find((c) => c.id === sort.id) || coloane[0]

  const sortate = useMemo(
    () => [...randuri].sort((a, b) => compara(textExport(colSort.valoare(a)), textExport(colSort.valoare(b))) * sort.dir),
    [randuri, colSort, sort.dir],
  )

  const comuta = (id) => setVizibile(vizibile.includes(id) ? vizibile.filter((x) => x !== id) : [...vizibile, id])
  const sorteaza = (id) => setSort(sort.id === id ? { id, dir: -sort.dir } : { id, dir: 1 })

  function exporta() {
    descarcaExcel(
      numeExport,
      colVizibile.map((c) => c.eticheta),
      sortate.map((r) => colVizibile.map((c) => textExport(c.valoare(r)) ?? '')),
    )
  }

  return (
    <>
      <div className="tl-unelte">
        <span className="meta">{randuri.length === 1 ? '1 rezultat' : `${randuri.length} rezultate`}</span>
        <span className="tl-spatiu" />
        <label className="tl-sort">
          <span>Sortează după</span>
          <select value={sort.id} onChange={(e) => setSort({ id: e.target.value, dir: 1 })}>
            {coloane.map((c) => (
              <option key={c.id} value={c.id}>{c.eticheta}</option>
            ))}
          </select>
          <button type="button" className="btn btn-small btn-outline" onClick={() => setSort({ ...sort, dir: -sort.dir })} title="Schimbă ordinea">
            {sort.dir === 1 ? '↑ crescător' : '↓ descrescător'}
          </button>
        </label>
        <div className="tl-coloane" ref={refMeniu}>
          <button type="button" className="btn btn-small btn-outline" aria-expanded={meniu} onClick={() => setMeniu(!meniu)}>Coloane ▾</button>
          {meniu && (
            <div className="tl-meniu">
              {coloane.map((c) => (
                <label key={c.id} className={c.fixa ? 'fixa' : ''}>
                  <input type="checkbox" checked={c.fixa || vizibile.includes(c.id)} disabled={c.fixa} onChange={() => comuta(c.id)} />
                  <span>{c.eticheta}</span>
                </label>
              ))}
              <button type="button" className="link-btn" onClick={() => setVizibile(implicite)}>Revino la coloanele inițiale</button>
            </div>
          )}
        </div>
        <button type="button" className="btn btn-small btn-outline" onClick={exporta} disabled={!sortate.length}>Exportă în Excel</button>
      </div>

      {sortate.length === 0 ? (
        <p className="muted">{gol}</p>
      ) : (
        <div className="table-wrap">
          <table className="table tl-tabel">
            <thead>
              <tr>
                {colVizibile.map((c) => (
                  <th key={c.id} className={c.numeric ? 'tl-num' : ''} aria-sort={sort.id === c.id ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                    <button type="button" className="tl-th" onClick={() => sorteaza(c.id)}>
                      {c.eticheta}
                      <span aria-hidden="true" className="tl-sageata">{sort.id === c.id ? (sort.dir === 1 ? '▲' : '▼') : ''}</span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sortate.map((r) => (
                <tr key={r.id} className={r.atentie ? 'tl-atentie' : ''}>
                  {colVizibile.map((c) => {
                    const seEditeaza = editat?.rand === r.id && editat?.col === c.id
                    const poate = c.edit?.poate(r)
                    return (
                      <td key={c.id} className={c.numeric ? 'tl-num' : ''}>
                        {seEditeaza ? (
                          <Editor col={c} rand={r} onGata={(salvat) => { setEditat(null); if (salvat) onSalvat?.() }} />
                        ) : (
                          <span className="tl-cel">
                            <span className="tl-val">{c.afis ? c.afis(r) : textExport(c.valoare(r)) ?? '—'}</span>
                            {poate && (
                              <button type="button" className="tl-creion" title={`Modifică: ${c.eticheta.toLowerCase()}`} aria-label={`Modifică ${c.eticheta.toLowerCase()}`} onClick={() => setEditat({ rand: r.id, col: c.id })}>
                                ✎
                              </button>
                            )}
                          </span>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
