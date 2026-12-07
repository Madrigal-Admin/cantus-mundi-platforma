// Pentru Admini: regiunile și județele, și ce județe gestionează contul curent.
import { supabase } from './supabase.js'
import { colator } from './liste.js'

// Admin General gestionează toate județele; reprezentantul, județele regiunilor lui.
export async function incarcaZone(profil, esteAdmin) {
  const [r, j, rr] = await Promise.all([
    supabase.from('regiuni').select('id, nume'),
    supabase.from('judete').select('id, nume, regiune_id'),
    supabase.from('reprezentanti_regiuni').select('regiune_id').eq('profil_id', profil.id),
  ])
  if (r.error || j.error || rr.error) throw r.error || j.error || rr.error
  const regiuniMele = new Set((rr.data || []).map((x) => x.regiune_id))
  const judete = j.data || []
  return {
    regiuni: (r.data || []).sort((a, b) => colator.compare(a.nume, b.nume)),
    judete,
    regiuniMele,
    judeteMele: new Set(judete.filter((x) => esteAdmin || regiuniMele.has(x.regiune_id)).map((x) => x.id)),
  }
}

// Numărul cererilor în așteptare pe care le poate decide contul curent (pentru meniu și Acasă).
export async function numarCereri(zone, esteAdmin) {
  let q = supabase.from('coruri').select('id', { count: 'exact', head: true }).eq('status', 'in_asteptare')
  if (!esteAdmin) q = q.in('judet_id', [...zone.judeteMele])
  const { count } = await q
  return count || 0
}

export const numeDirijor = (cor) => {
  const p = (cor.coruri_dirijori || []).find((d) => d.principal)?.profile
  return p ? [p.prenume, p.nume].filter(Boolean).join(' ') : '—'
}
