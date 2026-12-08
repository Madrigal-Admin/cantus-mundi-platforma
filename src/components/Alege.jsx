import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { norm } from '../lib/liste.js'

// Listă derulantă în tema site-ului (înlocuiește <select> al browserului).
// optiuni: [{ valoare, eticheta, afis? }] — `afis` e conținutul afișat în listă (de ex. o etichetă colorată).
// gol: textul opțiunii goale (valoare ''); dacă lipsește, nu există opțiune goală.
// Lista se deschide deasupra paginii (nu e tăiată de tabele sau ferestre), cu tastatura: săgeți, Enter, Esc, litere.
export default function Alege({ id, value, onChange, optiuni, gol, disabled, cautare, ariaLabel, className = '', placeholder }) {
  const idGen = useId()
  const idBtn = id || idGen
  const [deschis, setDeschis] = useState(false)
  const [activ, setActiv] = useState(0)
  const [text, setText] = useState('')
  const [poz, setPoz] = useState(null)
  const btn = useRef(null)
  const lista = useRef(null)
  const caut = useRef(null)

  const toate = useMemo(() => (gol !== undefined ? [{ valoare: '', eticheta: gol, gol: true }, ...optiuni] : optiuni), [optiuni, gol])
  const cuCautare = cautare ?? toate.length > 8
  const vizibile = useMemo(() => {
    const q = norm(text.trim())
    return q ? toate.filter((o) => norm(o.eticheta).includes(q)) : toate
  }, [toate, text])
  const ales = toate.find((o) => String(o.valoare) === String(value ?? ''))

  function deschide() {
    if (disabled) return
    setText('')
    setActiv(Math.max(0, toate.findIndex((o) => String(o.valoare) === String(value ?? ''))))
    setDeschis(true)
  }
  function inchide(focus = true) {
    setDeschis(false)
    if (focus) btn.current?.focus()
  }
  function alege(o) {
    if (!o) return
    inchide()
    if (String(o.valoare) !== String(value ?? '')) onChange(o.valoare)
  }

  // Poziția listei: sub buton sau, dacă nu e loc, deasupra.
  useLayoutEffect(() => {
    if (!deschis || !btn.current) return
    const r = btn.current.getBoundingClientRect()
    const inaltime = Math.min(320, 12 + vizibile.length * 36 + (cuCautare ? 44 : 0))
    const jos = window.innerHeight - r.bottom > inaltime + 8 || r.top < inaltime + 8
    setPoz({ left: Math.min(r.left, window.innerWidth - Math.max(r.width, 200) - 8), width: Math.max(r.width, 200), top: jos ? r.bottom + 4 : undefined, bottom: jos ? undefined : window.innerHeight - r.top + 4 })
  }, [deschis, vizibile.length, cuCautare])

  useEffect(() => {
    if (!deschis) return
    if (cuCautare) caut.current?.focus()
    const afara = (e) => !btn.current?.contains(e.target) && !lista.current?.contains(e.target) && inchide(false)
    const derulare = (e) => !(e.target instanceof Node && lista.current?.contains(e.target)) && inchide(false)
    const redimensionare = () => inchide(false)
    document.addEventListener('mousedown', afara)
    window.addEventListener('scroll', derulare, true)
    window.addEventListener('resize', redimensionare)
    return () => {
      document.removeEventListener('mousedown', afara)
      window.removeEventListener('scroll', derulare, true)
      window.removeEventListener('resize', redimensionare)
    }
  }, [deschis, cuCautare])

  useEffect(() => {
    lista.current?.querySelector('[data-activ="1"]')?.scrollIntoView({ block: 'nearest' })
  }, [activ, deschis])

  function taste(e) {
    if (!deschis) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault()
        deschide()
      }
      return
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      inchide()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiv((a) => Math.min(a + 1, vizibile.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiv((a) => Math.max(a - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      alege(vizibile[activ])
    } else if (e.key === 'Tab') {
      inchide(false)
    } else if (!cuCautare && e.key.length === 1) {
      const i = vizibile.findIndex((o) => norm(o.eticheta).startsWith(norm(e.key)))
      if (i >= 0) setActiv(i)
    }
  }

  return (
    <>
      <button
        type="button"
        id={idBtn}
        ref={btn}
        className={`alege ${deschis ? 'deschis' : ''} ${className}`.trim()}
        aria-haspopup="listbox"
        aria-expanded={deschis}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (deschis ? inchide() : deschide())}
        onKeyDown={taste}
      >
        <span className={`alege-val ${!ales || ales.gol ? 'gol' : ''}`}>{ales ? ales.eticheta : placeholder || 'Alege…'}</span>
        <span className="alege-sag" aria-hidden="true">▾</span>
      </button>
      {deschis && poz &&
        createPortal(
          <div className="plx alege-lista" ref={lista} style={{ left: poz.left, width: poz.width, top: poz.top, bottom: poz.bottom }}>
            {cuCautare && (
              <input
                ref={caut}
                className="alege-caut"
                value={text}
                onChange={(e) => {
                  setText(e.target.value)
                  setActiv(0)
                }}
                onKeyDown={taste}
                placeholder="Caută…"
                aria-label="Caută în listă"
              />
            )}
            <ul role="listbox" aria-labelledby={idBtn}>
              {vizibile.length === 0 && <li className="alege-nimic">Nimic găsit</li>}
              {vizibile.map((o, i) => {
                const selectat = String(o.valoare) === String(value ?? '')
                return (
                  <li
                    key={String(o.valoare)}
                    role="option"
                    aria-selected={selectat}
                    data-activ={i === activ ? '1' : undefined}
                    className={`${i === activ ? 'activ' : ''} ${selectat ? 'ales' : ''} ${o.gol ? 'gol' : ''}`.trim()}
                    onMouseEnter={() => setActiv(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => alege(o)}
                  >
                    <span className="alege-et">{o.afis || o.eticheta}</span>
                    {selectat && <span className="alege-bif" aria-hidden="true">✓</span>}
                  </li>
                )
              })}
            </ul>
          </div>,
          document.body,
        )}
    </>
  )
}
