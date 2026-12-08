import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { useAuth, ROLURI } from '../auth/AuthContext.jsx'
import { numeAfisat } from '../lib/nume.js'
import { PageHeader } from './pages.jsx'
import Alege from '../components/Alege.jsx'
import { useDialog } from '../components/Dialog.jsx'
import { SITE_URL } from '../lib/config.js'

const TIPURI_ADMIN = ['admin_general', 'reprezentant_zonal']

function Ajutor() {
  return (
    <details className="pl-help">
      <summary>Cine este Admin și cine este Utilizator?</summary>
      <p><strong>Adminii</strong> sunt angajații care gestionează platforma: <strong>Admin General</strong> (vede și gestionează tot, inclusiv site-ul public) și <strong>Reprezentant Zonal</strong> (confirmă corurile și gestionează dirijorii din regiunile lui). Adminii primesc cont doar prin invitație.</p>
      <p><strong>Utilizatorii</strong> sunt <strong>Dirijorii</strong>: își creează singuri cont pe site și intră imediat, fără aprobare; reprezentantul regiunii confirmă mai târziu corul, împreună cu coriștii. Dirijorii se gestionează din pagina <strong>Dirijori</strong>.</p>
    </details>
  )
}

function useReincarcare(incarca) {
  const { anunta } = useDialog()
  const [ocupat, setOcupat] = useState(false)
  async function ruleaza(promise) {
    setOcupat(true)
    const { error } = await promise
    setOcupat(false)
    if (error) anunta({ titlu: 'Nu s-a putut face modificarea', text: error.message, ton: 'eroare' })
    await incarca()
    return !error
  }
  return { ocupat, ruleaza }
}

function Admini() {
  const { confirma } = useDialog()
  const { user } = useAuth()
  const [rows, setRows] = useState([])
  const [regiuni, setRegiuni] = useState([])
  const [legaturi, setLegaturi] = useState([])
  const [editat, setEditat] = useState(null) // { id, selectate: Set }
  const [invitatii, setInvitatii] = useState([])
  const [inv, setInv] = useState({ nume: '', email: '', rol: 'reprezentant_zonal', functie: '' })
  const [codNou, setCodNou] = useState(null) // { nume, email, cod } — codul se vede o singură dată
  const [copiat, setCopiat] = useState(false)

  const incarca = useCallback(async () => {
    const [p, r, l, i] = await Promise.all([
      supabase.from('profile').select('*').in('rol', TIPURI_ADMIN).eq('status', 'aprobat').order('nume'),
      supabase.from('regiuni').select('id, nume').order('nume'),
      supabase.from('reprezentanti_regiuni').select('*'),
      supabase.from('invitatii_admini').select('id, email, nume, rol, functie, stare, creat_la, expira_la, folosita_la, incercari').order('creat_la', { ascending: false }).limit(50),
    ])
    setInvitatii(i.data || [])
    setRows(p.data || [])
    setRegiuni(r.data || [])
    setLegaturi(l.data || [])
  }, [])
  useEffect(() => {
    incarca()
  }, [incarca])
  const { ocupat, ruleaza } = useReincarcare(incarca)

  const numeRegiuni = (id) =>
    legaturi.filter((l) => l.profil_id === id).map((l) => regiuni.find((r) => r.id === l.regiune_id)?.nume).filter(Boolean)

  async function invita(e) {
    e.preventDefault()
    setCopiat(false)
    setCodNou(null)
    const { data, error } = await supabase.rpc('invita_admin', {
      p_nume: inv.nume, p_email: inv.email, p_rol: inv.rol, p_functie: inv.functie || null,
    })
    if (error) return ruleaza(Promise.resolve({ error }))
    setCodNou({ nume: inv.nume.trim(), email: inv.email.trim().toLowerCase(), cod: data })
    setInv({ nume: '', email: '', rol: inv.rol, functie: '' })
    await incarca()
  }
  async function codNouPentru(i) {
    setCopiat(false)
    setCodNou(null)
    const { data, error } = await supabase.rpc('regenereaza_cod_invitatie', { p_id: i.id })
    if (error) return ruleaza(Promise.resolve({ error }))
    setCodNou({ nume: i.nume, email: i.email, cod: data })
    await incarca()
  }
  const mesajInvitatie = codNou && `Bună, ${codNou.nume}! Ai fost invitat în platforma Cantus Mundi. Intră pe ${SITE_URL}/cont/invitatie, scrie adresa ${codNou.email} și codul ${codNou.cod}, apoi alege-ți parola.`
  async function copiaza() {
    try {
      await navigator.clipboard.writeText(mesajInvitatie)
      setCopiat(true)
    } catch {
      setCopiat(false)
    }
  }
  const stareInvitatie = (i) => {
    if (i.stare === 'folosita') return ['Folosită', 'ok']
    if (i.stare === 'anulata') return ['Anulată', 'off']
    if (new Date(i.expira_la) <= new Date()) return ['Expirată', 'off']
    if (i.incercari >= 5) return ['Blocată (coduri greșite)', 'off']
    return ['În așteptare', 'wait']
  }
  function deschide(a) {
    setEditat({ id: a.id, selectate: new Set(legaturi.filter((l) => l.profil_id === a.id).map((l) => l.regiune_id)) })
  }
  function bifeaza(rid) {
    const s = new Set(editat.selectate)
    s.has(rid) ? s.delete(rid) : s.add(rid)
    setEditat({ ...editat, selectate: s })
  }
  async function salveaza() {
    if (await ruleaza(supabase.rpc('seteaza_regiuni_admin', { p_profil: editat.id, p_regiuni: [...editat.selectate] }))) setEditat(null)
  }

  return (
    <>
      <section className="plx-invitatie">
        <h3>Invită un admin nou</h3>
        <p className="note">Introdu numele și e-mailul. Primești un cod pe care i-l dai persoanei; ea își alege singură parola pe pagina de invitație. Regiunile unui reprezentant le atribui după ce își creează contul, din lista de mai jos.</p>
        <form onSubmit={invita}>
          <div className="plx-invitatie-camp">
            <input value={inv.nume} onChange={(e) => setInv({ ...inv, nume: e.target.value })} required placeholder="Nume și prenume" aria-label="Numele persoanei invitate" />
            <input type="email" required value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} placeholder="E-mail" aria-label="E-mailul persoanei invitate" />
            <Alege value={inv.rol} onChange={(v) => setInv({ ...inv, rol: v })} ariaLabel="Tipul de admin" optiuni={TIPURI_ADMIN.map((t) => ({ valoare: t, eticheta: ROLURI[t] }))} />
            <input value={inv.functie} onChange={(e) => setInv({ ...inv, functie: e.target.value })} placeholder="Funcția (opțional)" aria-label="Funcția în instituție" />
          </div>
          <button className="btn btn-primary btn-small" disabled={ocupat}>Creează invitația</button>
        </form>
        {codNou && (
          <div className="plx-cod" role="status">
            <div className="plx-cod-sus">Invitație pentru <strong>{codNou.nume}</strong> ({codNou.email}). Codul se vede doar acum.</div>
            <div className="plx-cod-val">{codNou.cod}</div>
            <p className="plx-cod-mesaj">{mesajInvitatie}</p>
            <div className="row-actions">
              <button type="button" className="btn btn-small btn-primary" onClick={copiaza}>{copiat ? 'Copiat' : 'Copiază mesajul'}</button>
              <button type="button" className="btn btn-small btn-outline" onClick={() => setCodNou(null)}>Închide</button>
            </div>
          </div>
        )}
      </section>

      {invitatii.length > 0 && (
        <section className="plx-invitatie">
          <h3>Invitații trimise</h3>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Persoana</th><th>Tip</th><th>Stare</th><th>Valabilă până</th><th>Acțiuni</th></tr></thead>
              <tbody>
                {invitatii.map((i) => {
                  const [eticheta, ton] = stareInvitatie(i)
                  const activa = i.stare === 'in_asteptare'
                  return (
                    <tr key={i.id}>
                      <td><strong>{i.nume}</strong><div className="meta">{i.email}</div></td>
                      <td>{ROLURI[i.rol]}</td>
                      <td><span className={`plx-stare plx-stare-${ton}`}>{eticheta}</span></td>
                      <td>{i.stare === 'folosita' ? `folosită pe ${new Date(i.folosita_la).toLocaleDateString('ro-RO')}` : new Date(i.expira_la).toLocaleDateString('ro-RO')}</td>
                      <td className="row-actions">
                        {activa && <button className="btn btn-small btn-outline" disabled={ocupat} onClick={() => codNouPentru(i)}>Cod nou</button>}
                        {activa && (
                          <button className="btn btn-small btn-outline" disabled={ocupat}
                            onClick={async () => (await confirma({ titlu: 'Anulezi invitația?', text: `Invitația pentru ${i.nume} nu va mai putea fi folosită.`, buton: 'Anulează invitația', anuleaza: 'Înapoi', pericol: true })) && ruleaza(supabase.rpc('anuleaza_invitatie', { p_id: i.id }))}>
                            Anulează
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <h3 className="plx-invitatie-titlu">Adminii activi</h3>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Nume</th><th>E-mail</th><th>Tip de admin</th><th>Regiuni</th><th>Acțiuni</th></tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <td><strong>{numeAfisat(a) || '—'}</strong></td>
                <td>{a.email}</td>
                <td>
                  <Alege value={a.rol} disabled={ocupat || a.id === user.id} ariaLabel={`Tipul de admin pentru ${a.nume || a.email}`} className="alege-mic"
                    onChange={(v) => ruleaza(supabase.rpc('schimba_tip_admin', { p_profil: a.id, p_rol: v }))}
                    optiuni={TIPURI_ADMIN.map((t) => ({ valoare: t, eticheta: ROLURI[t] }))} />
                </td>
                <td>
                  {a.rol === 'admin_general' ? 'Toate' : editat?.id === a.id ? (
                    <div className="checks">
                      {regiuni.map((r) => (
                        <label key={r.id} className="check"><input type="checkbox" checked={editat.selectate.has(r.id)} onChange={() => bifeaza(r.id)} />{r.nume}</label>
                      ))}
                      {regiuni.length === 0 && <span className="meta">Nu există regiuni încă.</span>}
                    </div>
                  ) : (numeRegiuni(a.id).join(', ') || <span className="meta">nicio regiune</span>)}
                </td>
                <td className="row-actions">
                  {a.rol === 'reprezentant_zonal' && (editat?.id === a.id ? (
                    <>
                      <button className="btn btn-small btn-primary" disabled={ocupat} onClick={salveaza}>Salvează</button>
                      <button className="btn btn-small btn-outline" onClick={() => setEditat(null)}>Renunță</button>
                    </>
                  ) : (
                    <button className="btn btn-small btn-outline" onClick={() => deschide(a)}>Alege regiuni</button>
                  ))}
                  {a.id !== user.id && (
                    <button className="btn btn-small btn-outline" disabled={ocupat}
                      onClick={async () => (await confirma({ titlu: 'Retragi drepturile de admin?', text: `${a.nume || a.email} nu mai are acces de admin; contul devine inactiv.`, buton: 'Retrage drepturile', pericol: true })) && ruleaza(supabase.rpc('retrage_admin', { p_profil: a.id }))}>
                      Retrage drepturile
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

export function Conturi() {
  return (
    <>
      <PageHeader titlu="Admini și invitații" text="Adminii platformei: invitații, tipul de admin, regiunile reprezentanților și retragerea drepturilor." />
      <Ajutor />
      <Admini />
    </>
  )
}
