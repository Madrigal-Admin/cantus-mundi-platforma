import { supabase } from './supabase.js'

// Evenimentele vin din HUB-ul Madrigal (vezi supabase/migrations/0014_evenimente_din_hub.sql).
// Aici doar se citesc; orice modificare se face în HUB și ajunge singură în câteva secunde.

export async function incarcaEvenimente() {
  const { data, error } = await supabase
    .from('evenimente')
    .select('id, hub_id, nume, data, ora_inceput, ora_sfarsit, locatie, localitate, judet, judet_id, organizator, tipuri, status_nume, anulat, anulat_la, actualizat_la, judete(nume, regiune_id, regiuni(nume))')
    .order('data', { ascending: true, nullsFirst: false })
  if (error) throw error
  return (data || []).map((e) => ({
    ...e,
    judet: e.judete?.nume || e.judet,
    regiune_id: e.judete?.regiune_id || null,
    regiune: e.judete?.regiuni?.nume || null,
  }))
}

export const azi = () => new Date().toISOString().slice(0, 10)

// Starea afișată: anulat (în HUB) / încheiat (data a trecut) / statusul din HUB.
export function stareEveniment(e) {
  if (e.anulat) return { eticheta: e.status_nume === 'Scos din HUB' ? 'Scos din HUB' : 'Anulat în HUB', clasa: 'st-portocaliu', cod: 'anulat' }
  if (e.data && e.data < azi()) return { eticheta: 'Încheiat', clasa: 'st-gri', cod: 'incheiat' }
  return { eticheta: e.status_nume || 'Programat', clasa: 'st-albastru', cod: 'viitor' }
}

const LUNI = ['ian.', 'feb.', 'mar.', 'apr.', 'mai', 'iun.', 'iul.', 'aug.', 'sept.', 'oct.', 'nov.', 'dec.']
export function dataScurta(d) {
  if (!d) return '—'
  const [a, l, z] = d.split('-')
  return `${Number(z)} ${LUNI[Number(l) - 1]} ${a}`
}
export const ore = (e) => [e.ora_inceput, e.ora_sfarsit].filter(Boolean).join('–')
export const loc = (e) => [e.locatie, e.localitate, e.judet].filter(Boolean).join(', ')

export async function stareLegatura() {
  const { data } = await supabase.rpc('stare_legatura_hub')
  return data || null
}
