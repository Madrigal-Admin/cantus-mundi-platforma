// Export în Excel (.xlsx) fără bibliotecă externă: un fișier .xlsx este o arhivă ZIP cu câteva fișiere XML.
// Arhiva se face „fără compresie” (metoda STORE), suficient pentru liste de câteva mii de rânduri.
// Folosire: descarcaExcel('dirijori', ['Nume', 'Coruri'], [['Ana', 2], ['Dan', 1]])

const enc = new TextEncoder()

const TABEL_CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(bytes) {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = TABEL_CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

// Arhivă ZIP necomprimată din { nume: text }.
function zip(fisiere) {
  const parti = []
  const central = []
  let pozitie = 0
  for (const [nume, text] of Object.entries(fisiere)) {
    const numeB = enc.encode(nume)
    const date = enc.encode(text)
    const crc = crc32(date)
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(4, 20, true)
    local.setUint16(6, 0x0800, true) // nume în UTF-8
    local.setUint32(14, crc, true)
    local.setUint32(18, date.length, true)
    local.setUint32(22, date.length, true)
    local.setUint16(26, numeB.length, true)
    parti.push(new Uint8Array(local.buffer), numeB, date)

    const cd = new DataView(new ArrayBuffer(46))
    cd.setUint32(0, 0x02014b50, true)
    cd.setUint16(4, 20, true)
    cd.setUint16(6, 20, true)
    cd.setUint16(8, 0x0800, true)
    cd.setUint32(16, crc, true)
    cd.setUint32(20, date.length, true)
    cd.setUint32(24, date.length, true)
    cd.setUint16(28, numeB.length, true)
    cd.setUint32(42, pozitie, true)
    central.push(new Uint8Array(cd.buffer), numeB)
    pozitie += 30 + numeB.length + date.length
  }
  const marimeCentral = central.reduce((s, p) => s + p.length, 0)
  const sfarsit = new DataView(new ArrayBuffer(22))
  sfarsit.setUint32(0, 0x06054b50, true)
  sfarsit.setUint16(8, Object.keys(fisiere).length, true)
  sfarsit.setUint16(10, Object.keys(fisiere).length, true)
  sfarsit.setUint32(12, marimeCentral, true)
  sfarsit.setUint32(16, pozitie, true)
  return new Blob([...parti, ...central, new Uint8Array(sfarsit.buffer)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
}

// Caracterele de control (cod sub 32, în afară de Tab și rânduri noi) sunt interzise în XML.
const faraControl = (s) => [...s].filter((ch) => ch.charCodeAt(0) >= 32 || ch === '\t' || ch === '\n' || ch === '\r').join('')
const xml = (s) =>
  faraControl(String(s))
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

function coloana(i) {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

function celula(v, ref, stil) {
  const s = stil ? ` s="${stil}"` : ''
  if (v === null || v === undefined || v === '') return ''
  if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}"${s}><v>${v}</v></c>`
  return `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${xml(v)}</t></is></c>`
}

export function construiesteExcel(titluFoaie, capete, randuri) {
  const latimi = capete.map((c, i) =>
    Math.min(60, Math.max(10, String(c).length + 2, ...randuri.slice(0, 500).map((r) => String(r[i] ?? '').length + 2))),
  )
  const cols = latimi.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')
  const rows = [capete, ...randuri]
    .map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => celula(v, `${coloana(ci)}${ri + 1}`, ri === 0 ? 1 : 0)).join('')}</row>`)
    .join('')
  const ultima = `${coloana(Math.max(capete.length - 1, 0))}${randuri.length + 1}`
  const foaie =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    `<cols>${cols}</cols><sheetData>${rows}</sheetData><autoFilter ref="A1:${ultima}"/></worksheet>`
  const nume = xml(titluFoaie.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Foaie')
  return zip({
    '[Content_Types].xml':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    '_rels/.rels':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      `<sheets><sheet name="${nume}" sheetId="1" r:id="rId1"/></sheets>` +
      `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${nume.replace(/'/g, "''")}'!$A$1:$${coloana(Math.max(capete.length - 1, 0))}$${randuri.length + 1}</definedName></definedNames></workbook>`,
    'xl/_rels/workbook.xml.rels':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    'xl/styles.xml':
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
      '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>',
    'xl/worksheets/sheet1.xml': foaie,
  })
}

export function descarcaExcel(numeFisier, capete, randuri) {
  const blob = construiesteExcel(numeFisier, capete, randuri)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${numeFisier}-${new Date().toISOString().slice(0, 10)}.xlsx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
