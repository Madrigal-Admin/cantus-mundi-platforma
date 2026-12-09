import { supabase } from './supabase.js'

// Evenimentele vin din HUB-ul Madrigal (0014): numele, data, locul și tipul se schimbă doar acolo.
// Tot ce adaugă Cantus (setări, înscrieri, juriu, note) stă în tabele separate (0015) și se scrie doar prin funcții.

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

export async function incarcaEveniment(id) {
  return (await incarcaEvenimente()).find((e) => e.id === id) || null
}

export const azi = () => new Date().toISOString().slice(0, 10)

const LUNI = ['ian.', 'feb.', 'mar.', 'apr.', 'mai', 'iun.', 'iul.', 'aug.', 'sept.', 'oct.', 'nov.', 'dec.']
export function dataScurta(d) {
  if (!d) return '—'
  const [a, l, z] = d.slice(0, 10).split('-')
  return `${Number(z)} ${LUNI[Number(l) - 1]} ${a}`
}
export const ore = (e) => [e.ora_inceput, e.ora_sfarsit].filter(Boolean).join('–')
export const loc = (e) => [e.locatie, e.localitate, e.judet].filter(Boolean).join(', ')

export async function stareLegatura() {
  const { data } = await supabase.rpc('stare_legatura_hub')
  return data || null
}

// ============ Etape și moduri ============
// Etapa o văd și dirijorii. „nesetat” și „pregatire” apar doar la Admini.
export const ETAPE = {
  nesetat: { eticheta: 'De setat', clasa: 'st-portocaliu' },
  pregatire: { eticheta: 'În pregătire', clasa: 'st-gri' },
  anuntat: { eticheta: 'Anunțat', clasa: 'st-albastru' },
  inscrieri: { eticheta: 'Înscrieri deschise', clasa: 'st-verde' },
  inscrieri_inchise: { eticheta: 'Înscrieri închise', clasa: 'st-galben' },
  jurizare: { eticheta: 'Jurizare', clasa: 'st-galben' },
  confirmate: { eticheta: 'Coruri confirmate', clasa: 'st-albastru' },
  desfasurare: { eticheta: 'În desfășurare', clasa: 'st-verde' },
  incheiat: { eticheta: 'Încheiat', clasa: 'st-gri' },
  amanat: { eticheta: 'Amânat', clasa: 'st-portocaliu' },
  anulat: { eticheta: 'Anulat', clasa: 'st-portocaliu' },
}
export const etichetaEtapa = (cod, mod) => (cod === 'confirmate' && mod === 'dirijori' ? 'Participanți confirmați' : ETAPE[cod]?.eticheta || cod)

export const MODURI = {
  inscrieri: { eticheta: 'Înscrieri deschise', ic: '✍️', text: 'Corurile din regiunile alese se înscriu singure (dirijorul apasă „Înscrie corul”). La final alegi tu corurile care participă.' },
  asignare: { eticheta: 'Aleg eu corurile', ic: '📌', text: 'Tu alegi direct corurile care participă. Dirijorii primesc o notificare și confirmă sau refuză.' },
  informativ: { eticheta: 'Fără coruri – doar informativ', ic: '📣', text: 'Evenimentul apare în Calendar, fără înscrieri (de exemplu un concert la care nu participă coruri).' },
  dirijori: { eticheta: 'Pentru dirijori', ic: '🎓', text: 'Se înscriu dirijorii, nu corurile (de exemplu Academia de Dirijat, cursuri de formare).' },
}

// Etapele afișate în cronologie, după mod (amânat / anulat apar separat).
export function etapeMod(mod, jurizare) {
  if (mod === 'asignare') return ['anuntat', 'confirmate', 'desfasurare', 'incheiat']
  if (mod === 'informativ') return ['anuntat', 'desfasurare', 'incheiat']
  return ['anuntat', 'inscrieri', jurizare ? 'jurizare' : 'inscrieri_inchise', 'confirmate', 'desfasurare', 'incheiat']
}

// Starea unei înscrieri.
export const STARE_INSCRIERE = {
  inscris: { eticheta: 'Înscris', clasa: 'st-galben' },
  asignat: { eticheta: 'Așteaptă confirmarea', clasa: 'st-albastru' },
  acceptat: { eticheta: 'Confirmat de dirijor', clasa: 'st-verde' },
  refuzat: { eticheta: 'Refuzat de dirijor', clasa: 'st-portocaliu' },
  retras: { eticheta: 'Retras', clasa: 'st-gri' },
  selectat: { eticheta: 'Selectat', clasa: 'st-verde' },
  neselectat: { eticheta: 'Neselectat', clasa: 'st-gri' },
}
export const ACTIVE = ['inscris', 'asignat', 'acceptat', 'selectat']

// ============ Citiri ============
const rpc = async (nume, args) => {
  const { data, error } = await supabase.rpc(nume, args)
  if (error) throw error
  return data
}

// Pe scurt, pentru fiecare eveniment (doar Admini): etapă, cine setează, câte înscrieri. Ca obiect { id: rezumat }.
export async function incarcaRezumat() {
  const r = (await rpc('rezumat_evenimente')) || []
  return Object.fromEntries(r.map((x) => [x.eveniment_id, x]))
}

export async function incarcaSetari(id) {
  const [s, j] = await Promise.all([
    supabase.from('evenimente_setari').select('*').eq('eveniment_id', id).maybeSingle(),
    supabase.from('evenimente_juriu').select('profil_id').eq('eveniment_id', id),
  ])
  if (s.error) throw s.error
  if (j.error) throw j.error
  return s.data ? { ...s.data, juriu: (j.data || []).map((x) => x.profil_id) } : null
}

export const incarcaInscrieri = async (id) => (await rpc('inscrieri_eveniment', { p_ev: id })) || []
export const incarcaNote = async (id) => (await rpc('note_eveniment', { p_ev: id })) || []
export const incarcaReprezentanti = async () => (await rpc('lista_reprezentanti')) || []
export const estimeaza = async (criterii) => (await rpc('estimeaza_coruri', { p_criterii: criterii })) || []
export const evenimenteleMele = async () => (await rpc('evenimentele_mele')) || []

// Coriștii confirmați ai unui cor (dirijorul îi citește prin regulile corului).
export async function incarcaCoristiConfirmati(corId) {
  const { data, error } = await supabase.from('coristi').select('id, nume, prenume, data_nasterii').eq('cor_id', corId).eq('stare', 'confirmat')
  if (error) throw error
  return (data || []).sort((a, b) => `${a.nume} ${a.prenume}`.localeCompare(`${b.nume} ${b.prenume}`, 'ro'))
}

// ============ Video (TEMPORAR: link YouTube / Vimeo, doar pentru teste) ============
// Varianta finală: fișier încărcat în platformă, păstrat în Drive-ul organizației și redat tot din platformă.
export const linkVideoValid = (l) => /^https:\/\/(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/|embed\/)|youtu\.be\/|vimeo\.com\/|player\.vimeo\.com\/video\/)[A-Za-z0-9_-]+/i.test((l || '').trim())

export function adresaRedare(link) {
  const l = (link || '').trim()
  let m = l.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i)
  if (m) return `https://www.youtube-nocookie.com/embed/${m[1]}`
  m = l.match(/vimeo\.com\/(?:video\/)?(\d+)/i)
  if (m) return `https://player.vimeo.com/video/${m[1]}`
  return null
}

// Note: „8,4” sau „8.4” → 8.4 (cel mult două zecimale).
export function citesteNota(text) {
  const t = String(text ?? '').trim().replace(',', '.')
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(t)) return null
  const n = Number(t)
  return n >= 0 && n <= 10 ? n : null
}
export const notaText = (n) =>
  n === null || n === undefined ? '—' : Number(n).toLocaleString('ro-RO', { minimumFractionDigits: 1, maximumFractionDigits: 2 })
