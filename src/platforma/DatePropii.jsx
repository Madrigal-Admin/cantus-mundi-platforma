import { useEffect, useId, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { useAuth, etichetaRol } from '../auth/AuthContext.jsx'
import BaraSus from '../components/BaraSus.jsx'
import Combobox from '../components/Combobox.jsx'
import { colator, detaliuLocalitate, incarcaInstitutii, incarcaJudete, incarcaListe, incarcaLocalitati } from '../lib/liste.js'
import { imparteNumele } from '../lib/nume.js'
import { PageHeader } from './pages.jsx'

const TELEFON = /^[0-9 +().-]{7,20}$/
const ALTA = 'alta'

function Camp({ label, hint, obligatoriu, optional, children }) {
  const id = useId()
  return (
    <div className="camp">
      <label htmlFor={id}>
        {label} {obligatoriu && <span className="req" aria-label="obligatoriu">*</span>}
        {optional && <span className="opt"> · opțional</span>}
      </label>
      {children(id)}
      {hint && <div className="hint">{hint}</div>}
    </div>
  )
}

function Select({ id, value, onChange, optiuni, gol = 'Alege…', disabled }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
      <option value="">{gol}</option>
      {optiuni.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  )
}

const dinListe = (valori = []) => valori.map((v) => ({ value: v, label: v }))

function stareInitiala(profil) {
  const { nume, prenume } = profil.prenume ? { nume: profil.nume, prenume: profil.prenume } : imparteNumele(profil.nume)
  return {
    nume,
    prenume,
    telefon: profil.telefon || '',
    judet: profil.judet_id ? String(profil.judet_id) : '',
    localitate: profil.localitate_siruta ? String(profil.localitate_siruta) : '',
    localitateText: profil.localitate_siruta ? '' : profil.localitate || '',
    institutie: profil.institutie_id || '',
    instDen: '',
    instTip: '',
    functie: profil.functie || '',
    studii: profil.studii || '',
    sursa: profil.sursa || '',
    acordTermeni: false,
    acordDate: false,
  }
}

// Formularul „Datele proprii”. La primul acces (dirijor fără date) este singura pagină accesibilă;
// după aceea este „Profilul meu”. Adminii completează doar numele și telefonul.
function Formular({ prima }) {
  const { profil, user, reincarca } = useAuth()
  const dirijor = profil.rol === 'dirijor'
  const [f, setF] = useState(() => stareInitiala(profil))
  const [judete, setJudete] = useState([])
  const [liste, setListe] = useState({})
  const [localitati, setLocalitati] = useState(null) // null = se încarcă
  const [institutii, setInstitutii] = useState([])
  const [eroare, setEroare] = useState('')
  const [mesaj, setMesaj] = useState('')
  const [ocupat, setOcupat] = useState(false)
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }))

  useEffect(() => {
    if (!dirijor) return
    Promise.all([incarcaJudete(), incarcaListe()])
      .then(([j, l]) => {
        setJudete(j)
        setListe(l)
      })
      .catch(() => setEroare('Listele nu s-au putut încărca. Reîncarcă pagina.'))
  }, [dirijor])

  // Localitățile și instituțiile se încarcă pentru județul ales (cel mult aproximativ 750 de rânduri).
  useEffect(() => {
    if (!f.judet) return
    let activ = true
    Promise.all([incarcaLocalitati(f.judet), incarcaInstitutii(f.judet)])
      .then(([l, i]) => {
        if (!activ) return
        setLocalitati(l)
        setInstitutii(i)
      })
      .catch(() => activ && setEroare('Listele județului nu s-au putut încărca. Reîncarcă pagina.'))
    return () => {
      activ = false
    }
  }, [f.judet])

  function schimbaJudet(v) {
    setLocalitati(null)
    setInstitutii([])
    setF((s) => ({ ...s, judet: v, localitate: '', localitateText: '', institutie: '', instDen: '', instTip: '' }))
  }

  const faraLista = f.judet && localitati && localitati.length === 0 // de exemplu „Internațional”
  const itemeLocalitati = useMemo(
    () => (localitati || []).map((l) => ({ key: String(l.siruta), label: l.nume, sub: detaliuLocalitate(l), search: `${l.nume} ${l.nume_parinte || ''}` })),
    [localitati],
  )
  const itemeInstitutii = useMemo(() => {
    const aleasa = f.localitate
    return institutii
      .map((i) => ({
        key: i.id,
        label: i.denumire,
        sub: [i.localitati?.nume || i.localitate_text, i.statut === 'AR' && i.denumire_pj ? `structură a ${i.denumire_pj}` : '', i.validata ? '' : 'adăugată de tine, în verificare']
          .filter(Boolean)
          .join(' · '),
        search: `${i.denumire} ${i.denumire_scurta || ''} ${i.denumire_pj || ''} ${i.localitati?.nume || ''}`,
        aici: Boolean(aleasa) && String(i.siruta) === aleasa,
      }))
      .sort((a, b) => Number(b.aici) - Number(a.aici) || colator.compare(a.label, b.label))
  }, [institutii, f.localitate])

  async function salveaza(e) {
    e.preventDefault()
    setEroare('')
    setMesaj('')
    const telefon = f.telefon.trim()
    if (!f.nume.trim() || !f.prenume.trim()) return setEroare('Completează numele și prenumele.')
    if (telefon && !TELEFON.test(telefon)) return setEroare('Numărul de telefon nu pare valid.')

    let parametri = { p_nume: f.nume, p_prenume: f.prenume, p_telefon: telefon || null }
    if (dirijor) {
      if (!telefon) return setEroare('Completează numărul de telefon.')
      if (!f.judet) return setEroare('Alege județul.')
      if (faraLista ? !f.localitateText.trim() : !f.localitate) return setEroare(faraLista ? 'Scrie localitatea (oraș, țară).' : 'Alege localitatea din listă.')
      if (!f.institutie) return setEroare('Alege instituția sau „Altă instituție”.')
      if (f.institutie === ALTA && (f.instDen.trim().length < 3 || !f.instTip)) return setEroare('Completează denumirea și tipul instituției.')
      if (!f.functie) return setEroare('Alege funcția.')
      if (!profil.acord_termeni_la && !f.acordTermeni) return setEroare('Trebuie să accepți Termenii de utilizare și Nota de informare.')
      if (!profil.acord_date_la && !f.acordDate) return setEroare('Trebuie să fii de acord cu prelucrarea datelor tale personale.')
      parametri = {
        ...parametri,
        p_judet_id: Number(f.judet),
        p_localitate_siruta: f.localitate ? Number(f.localitate) : null,
        p_localitate: faraLista ? f.localitateText : null,
        p_institutie_id: f.institutie === ALTA ? null : f.institutie,
        p_institutie_denumire: f.institutie === ALTA ? f.instDen : null,
        p_institutie_tip: f.institutie === ALTA ? f.instTip : null,
        p_functie: f.functie,
        p_studii: f.studii || null,
        p_sursa: f.sursa || null,
        p_acord_termeni: f.acordTermeni,
        p_acord_date: f.acordDate,
      }
    }

    setOcupat(true)
    const { error } = await supabase.rpc('salveaza_date_proprii', parametri)
    if (error) {
      setOcupat(false)
      return setEroare(error.message)
    }
    await reincarca()
    setOcupat(false)
    if (!prima) setMesaj('Modificările au fost salvate.')
  }

  const campuriDirijor = dirijor && (
    <>
      <div className="rand">
        <Camp label="Județ" obligatoriu hint="Stabilește reprezentantul tău zonal.">
          {(id) => <Select id={id} value={f.judet} onChange={schimbaJudet} optiuni={judete.map((j) => ({ value: String(j.id), label: j.nume }))} gol="Alege județul" />}
        </Camp>
        {faraLista ? (
          <Camp label="Localitate" obligatoriu hint="Pentru județele fără listă: oraș, țară.">
            {(id) => <input id={id} value={f.localitateText} onChange={(e) => set('localitateText')(e.target.value)} maxLength={100} placeholder="ex: Viena, Austria" />}
          </Camp>
        ) : (
          <Combobox
            label="Localitate"
            obligatoriu
            items={itemeLocalitati}
            value={f.localitate}
            onChange={set('localitate')}
            disabled={!f.judet || localitati === null}
            placeholder={localitati === null && f.judet ? 'Se încarcă lista…' : 'Scrie primele litere'}
            hint={f.judet ? 'Din listă, cu căutare (fără diacritice).' : 'Alege întâi județul.'}
            emptyText="Nicio localitate găsită"
          />
        )}
      </div>
      <Combobox
        label="Instituție / organizație"
        obligatoriu
        items={itemeInstitutii}
        value={f.institutie}
        onChange={set('institutie')}
        extra={{ key: ALTA, label: 'Altă instituție (nu o găsesc în listă)' }}
        disabled={!f.judet || localitati === null}
        placeholder="Scrie o parte din denumire"
        hint="Din lista unităților de învățământ din județ; cele din localitatea aleasă apar primele. Dacă nu o găsești: „Altă instituție”."
        emptyText="Nicio instituție găsită. Alege „Altă instituție”."
      />
      {f.institutie === ALTA && (
        <div className="rand cutie">
          <Camp label="Denumirea instituției" obligatoriu hint="O verifică reprezentantul zonal.">
            {(id) => <input id={id} value={f.instDen} onChange={(e) => set('instDen')(e.target.value)} maxLength={200} />}
          </Camp>
          <Camp label="Tipul instituției" obligatoriu>
            {(id) => <Select id={id} value={f.instTip} onChange={set('instTip')} optiuni={dinListe(liste.tip_institutie)} />}
          </Camp>
        </div>
      )}
      <div className="rand">
        <Camp label="Funcție" obligatoriu hint="Funcția ta la instituția de mai sus.">
          {(id) => <Select id={id} value={f.functie} onChange={set('functie')} optiuni={dinListe(liste.functie)} />}
        </Camp>
        <Camp label="Studii muzicale" optional hint="Doar pentru statistică. Nu limitează accesul la platformă.">
          {(id) => <Select id={id} value={f.studii} onChange={set('studii')} optiuni={dinListe(liste.studii)} gol="Nu doresc să precizez" />}
        </Camp>
      </div>
      <Camp label="Cum ai aflat de Cantus Mundi" optional>
        {(id) => <Select id={id} value={f.sursa} onChange={set('sursa')} optiuni={dinListe(liste.sursa)} gol="Nu doresc să precizez" />}
      </Camp>
    </>
  )

  const acorduri = dirijor && (!profil.acord_termeni_la || !profil.acord_date_la) && (
    <section className="card plx-sectiune">
      <h2>Acord</h2>
      {!profil.acord_termeni_la && (
        <label className="bifa">
          <input type="checkbox" checked={f.acordTermeni} onChange={(e) => set('acordTermeni')(e.target.checked)} />
          <span>
            Am citit <a className="lk" href="/termeni-si-conditii" target="_blank" rel="noopener noreferrer">Termenii de utilizare</a> și{' '}
            <a className="lk" href="/confidentialitate" target="_blank" rel="noopener noreferrer">Nota de informare</a>.
          </span>
        </label>
      )}
      {!profil.acord_date_la && (
        <label className="bifa">
          <input type="checkbox" checked={f.acordDate} onChange={(e) => set('acordDate')(e.target.checked)} />
          <span>
            Sunt de acord cu prelucrarea datelor mele personale de către Cantus Mundi (program al Corului Național de Cameră Madrigal), conform{' '}
            <a className="lk" href="/confidentialitate" target="_blank" rel="noopener noreferrer">notei de informare</a>.{' '}
            <span className="muted">Textul legal definitiv se stabilește cu juristul.</span>
          </span>
        </label>
      )}
    </section>
  )

  return (
    <form className="plx-formular" onSubmit={salveaza}>
      <section className="card plx-sectiune">
        <h2>{dirijor ? 'Datele tale de dirijor' : 'Datele tale'}</h2>
        <p className="sub">
          {dirijor ? 'Le vede reprezentantul zonal din județul tău, ca să confirme cererea.' : 'Telefonul se afișează dirijorilor din regiunile tale, la „Reprezentantul tău zonal”.'}
        </p>
        <div className="rand">
          <Camp label="Nume" obligatoriu>
            {(id) => <input id={id} value={f.nume} onChange={(e) => set('nume')(e.target.value)} maxLength={100} autoComplete="family-name" />}
          </Camp>
          <Camp label="Prenume" obligatoriu>
            {(id) => <input id={id} value={f.prenume} onChange={(e) => set('prenume')(e.target.value)} maxLength={100} autoComplete="given-name" />}
          </Camp>
        </div>
        <div className="rand">
          <Camp label="Telefon" obligatoriu={dirijor} optional={!dirijor} hint={dirijor ? 'Pentru contact rapid de la reprezentant.' : undefined}>
            {(id) => <input id={id} type="tel" value={f.telefon} onChange={(e) => set('telefon')(e.target.value)} autoComplete="tel" placeholder="07xx xxx xxx" />}
          </Camp>
          <Camp label="E-mail" hint="Nu se poate schimba aici.">
            {(id) => <input id={id} value={user.email} disabled />}
          </Camp>
        </div>
        {campuriDirijor}
      </section>
      {acorduri}
      {eroare && <div className="alert alert-err" role="alert">{eroare}</div>}
      {mesaj && <div className="alert alert-ok" role="status">{mesaj}</div>}
      <div>
        <button className="btn btn-primary" disabled={ocupat}>{ocupat ? 'Se salvează…' : prima ? 'Salvează și intră în cont' : 'Salvează'}</button>
      </div>
    </form>
  )
}

// Primul acces al unui dirijor: pagină separată, fără meniul platformei.
export function DatePropiiPrima() {
  const { user, iesire } = useAuth()
  useEffect(() => {
    document.title = 'Datele tale de dirijor · Cantus Mundi'
  }, [])
  return (
    <div className="plx">
      <BaraSus>
        <span className="muted">{user.email}</span> · <button className="link-btn" onClick={iesire}>Ieși din cont</button>
      </BaraSus>
      <main className="plx-prima">
        <div>
          <div className="eyebrow">Dirijor · cont nou</div>
          <h1>Completează datele tale de dirijor</h1>
          <p className="sub">Contul se activează imediat, fără aprobare. Corurile și coriștii le adaugi după ce intri, din contul tău.</p>
        </div>
        <ol className="card plx-pasi" aria-label="Pașii">
          <li className="gata"><span className="nr" aria-hidden="true">✓</span>Cont nou</li>
          <li className="curent" aria-current="step"><span className="nr" aria-hidden="true">2</span>Datele tale</li>
          <li><span className="nr" aria-hidden="true">3</span>Intri în contul tău</li>
        </ol>
        <div className="plx-prima-rand">
          <Formular prima />
          <aside className="card plx-urmeaza" aria-label="Ce urmează">
            <div className="th">Ce urmează</div>
            <ul>
              <li><span className="nr ok" aria-hidden="true">✓</span>Cont creat, e-mail confirmat</li>
              <li><span className="nr cur" aria-hidden="true">2</span>Completezi datele tale</li>
              <li><span className="nr" aria-hidden="true">3</span>Intri imediat în contul de dirijor, fără aprobare</li>
            </ul>
            <p className="nota"><strong>Nu introduci niciun cor aici.</strong> Din contul tău vei apăsa „Adaugă cor”, vei completa corul și coriștii, iar reprezentantul zonal le confirmă împreună.</p>
          </aside>
        </div>
      </main>
    </div>
  )
}

// „Profilul meu”, în cadrul platformei.
export function Profil() {
  const { profil } = useAuth()
  return (
    <>
      <PageHeader titlu="Profilul meu" text={etichetaRol(profil.rol)} />
      <Formular prima={false} />
    </>
  )
}
