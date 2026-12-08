// Pentru Admini: listele de coruri și dirijori, statusul de activitate, ce cere acțiune.
import { useEffect, useState } from 'react'
import { supabase } from './supabase.js'
import { colator } from './liste.js'

// Statusul de activitate (coruri și dirijori). Până la calendar, „activ” și „pasiv” se pun manual la cor;
// după calendar se vor calcula din participările la evenimente. „Inactiv” rămâne manual.
export const ACTIVITATE = {
  activ: { eticheta: 'Activ', clasa: 'st-verde', culoare: '#2f8f5b', text: 'A participat la cel puțin un eveniment în ultimul an.' },
  pasiv: { eticheta: 'Pasiv', clasa: 'st-galben', culoare: '#e0a526', text: 'A participat în trecut, dar nu în ultimul an.' },
  inactiv: { eticheta: 'Inactiv', clasa: 'st-gri', culoare: '#b9b2ac', text: 'Scos din activitate manual sau la cerere.' },
}

// Ce așteaptă acțiunea contului curent la un cor (doar în regiunile lui).
export const DE_REZOLVAT = {
  cerere: { eticheta: 'Cerere nouă', clasa: 'st-galben' },
  coristi: { eticheta: 'Coriști noi', clasa: 'st-albastru' },
  fara_dirijor: { eticheta: 'Fără dirijor', clasa: 'st-portocaliu' },
}

export async function numarDeRezolvat() {
  const { data, error } = await supabase.rpc('numar_de_rezolvat')
  if (error) throw error
  return data || 0
}

export async function incarcaListaCoruri() {
  const { data, error } = await supabase.rpc('lista_coruri')
  if (error) throw error
  return data || []
}

export async function incarcaListaDirijori() {
  const { data, error } = await supabase.rpc('lista_dirijori')
  if (error) throw error
  return data || []
}

export async function incarcaRegiuni() {
  const { data, error } = await supabase.from('regiuni').select('id, nume')
  if (error) throw error
  return (data || []).sort((a, b) => colator.compare(a.nume, b.nume))
}

// Regiunile reprezentantului, [{ id, nume }] (pentru comutatorul „Regiunea mea / Toată țara”, Acasă și Dashboard).
export async function incarcaRegiuniMele(profilId) {
  const { data, error } = await supabase.from('reprezentanti_regiuni').select('regiune_id, regiuni(nume)').eq('profil_id', profilId)
  if (error) throw error
  return (data || [])
    .filter((x) => x.regiuni?.nume)
    .map((x) => ({ id: x.regiune_id, nume: x.regiuni.nume }))
    .sort((a, b) => colator.compare(a.nume, b.nume))
}

// Zona listelor pentru reprezentant: 'mele' (implicit) sau 'tara'. Aceeași alegere la Coruri și Dirijori,
// ținută minte în browser. Adminul General vede mereu toată țara.
export function useZona(profil, esteAdmin) {
  const [zona, setZona] = usePreferinta(`cm-zona-${profil.id}`, 'mele')
  const [regiuniMele, setRegiuniMele] = useState([])
  useEffect(() => {
    if (esteAdmin) return
    incarcaRegiuniMele(profil.id).then(setRegiuniMele).catch(() => setRegiuniMele([]))
  }, [profil.id, esteAdmin])
  return { zona: esteAdmin ? 'tara' : zona, setZona, regiuniMele: regiuniMele.map((r) => r.nume), regiuniMeleIds: regiuniMele.map((r) => r.id), comutator: !esteAdmin }
}

// Mesajele din baza de date sunt deja în română; erorile tehnice primesc un text simplu.
export const mesajEroare = (error) =>
  !error ? '' : /fetch|network/i.test(error.message || '') ? 'Nu există conexiune. Încearcă din nou.' : error.message

// Preferințe de afișare păstrate în browser (coloanele alese). Pot lipsi sau da eroare: atunci se folosesc cele implicite.
export function usePreferinta(cheie, implicit) {
  const [val, setVal] = useState(() => {
    try {
      const s = window.localStorage.getItem(cheie)
      return s ? JSON.parse(s) : implicit
    } catch {
      return implicit
    }
  })
  useEffect(() => {
    try {
      window.localStorage.setItem(cheie, JSON.stringify(val))
    } catch {
      // fără salvare: preferința ține doar până la reîncărcarea paginii
    }
  }, [cheie, val])
  return [val, setVal]
}
