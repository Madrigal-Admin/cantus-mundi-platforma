import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'

// Ferestrele de confirmare și mesajele, în tema site-ului (înlocuiesc confirm() și alert() ale browserului).
//   const { confirma, anunta } = useDialog()
//   if (!(await confirma({ titlu: 'Ștergi?', text: '…', buton: 'Șterge', pericol: true }))) return
//   anunta({ titlu: 'Gata', text: 'Modificările au fost salvate.' })        // succes
//   anunta({ titlu: 'Nu s-a putut salva', text: eroare, ton: 'eroare' })    // eroare
// Se închid cu butoanele, cu Esc sau cu click în afara ferestrei (care înseamnă „Renunță”).

const DialogCtx = createContext(null)
export const useDialog = () => useContext(DialogCtx)

const ICON = { intrebare: '?', ok: '✓', eroare: '!', pericol: '!' }

function Fereastra({ d, onInchide }) {
  const principal = useRef(null)
  const ton = d.tip === 'confirma' ? (d.pericol ? 'pericol' : 'intrebare') : d.ton || 'ok'

  useEffect(() => {
    principal.current?.focus()
    const taste = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        onInchide(false)
      }
    }
    window.addEventListener('keydown', taste, true)
    return () => window.removeEventListener('keydown', taste, true)
  }, [onInchide])

  return createPortal(
    <div className="plx dlg-fundal" onMouseDown={(e) => e.target === e.currentTarget && onInchide(false)}>
      <div className={`dlg dlg-${ton}`} role={d.tip === 'confirma' ? 'alertdialog' : 'dialog'} aria-modal="true" aria-labelledby="dlg-titlu" aria-describedby="dlg-text">
        <span className="dlg-ic" aria-hidden="true">{ICON[ton]}</span>
        <div className="dlg-corp">
          <h2 id="dlg-titlu">{d.titlu || (d.tip === 'confirma' ? 'Confirmi?' : ton === 'eroare' ? 'Atenție' : 'Gata')}</h2>
          {d.text && <p id="dlg-text">{d.text}</p>}
          <div className="dlg-butoane">
            {d.tip === 'confirma' && (
              <button type="button" className="dlg-btn" onClick={() => onInchide(false)}>{d.anuleaza || 'Renunță'}</button>
            )}
            <button type="button" ref={principal} className={`dlg-btn dlg-btn-principal ${d.pericol ? 'pericol' : ''}`} onClick={() => onInchide(true)}>
              {d.buton || (d.tip === 'confirma' ? 'Confirmă' : 'Am înțeles')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function DialogProvider({ children }) {
  const [coada, setCoada] = useState([])
  const deschide = useCallback((d) => new Promise((res) => setCoada((c) => [...c, { ...d, res }])), [])
  const api = useMemo(
    () => ({
      confirma: (o) => deschide({ tip: 'confirma', ...(typeof o === 'string' ? { text: o } : o) }),
      anunta: (o) => deschide({ tip: 'anunta', ...(typeof o === 'string' ? { text: o } : o) }),
    }),
    [deschide],
  )
  const curent = coada[0]
  const inchide = useCallback(
    (v) => {
      curent?.res(v)
      setCoada((c) => c.slice(1))
    },
    [curent],
  )
  return (
    <DialogCtx.Provider value={api}>
      {children}
      {curent && <Fereastra key={coada.length + (curent.titlu || '') + (curent.text || '')} d={curent} onInchide={inchide} />}
    </DialogCtx.Provider>
  )
}

// Fereastră mare peste pagină (fișe): ✕ în dreapta sus, Esc sau click în afară o închid.
export function Fisa({ eticheta, titlu, sub, dreapta, onInchide, children, latime = 980 }) {
  useEffect(() => {
    const taste = (e) => e.key === 'Escape' && onInchide()
    document.addEventListener('keydown', taste)
    const vechi = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', taste)
      document.body.style.overflow = vechi
    }
  }, [onInchide])

  return createPortal(
    <div className="plx fisa-fundal" onMouseDown={(e) => e.target === e.currentTarget && onInchide()}>
      <div className="fisa" role="dialog" aria-modal="true" aria-labelledby="fisa-titlu" style={{ maxWidth: latime }}>
        <header className="fisa-cap">
          <div className="fisa-cap-text">
            {eticheta && <div className="fisa-eticheta">{eticheta}</div>}
            <h2 id="fisa-titlu">{titlu}</h2>
            {sub && <div className="fisa-sub">{sub}</div>}
          </div>
          <div className="fisa-cap-dr">
            {dreapta}
            <button type="button" className="fisa-x" onClick={onInchide} aria-label="Închide fișa" title="Închide (Esc)">✕</button>
          </div>
        </header>
        <div className="fisa-corp">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

// Mesajul trimis la navigare (navigate(adresa, { state: { mesaj } })) apare o singură dată, ca fereastră.
export function useMesajDinNavigare() {
  const { state, pathname, search } = useLocation()
  const navigate = useNavigate()
  const { anunta } = useDialog()
  const mesaj = state?.mesaj
  useEffect(() => {
    if (!mesaj) return
    anunta({ titlu: 'Gata', text: mesaj })
    navigate(pathname + search, { replace: true, state: { ...state, mesaj: undefined } })
  }, [mesaj]) // eslint-disable-line react-hooks/exhaustive-deps
}
