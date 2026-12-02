// Renderuje fikcyjną papierową kartkę planu tygodniowego (stan „przed systemem”) do PNG:
//   weekly-plan-board.png — dwa wydruki przypięte magnesami do tablicy (odręczne ptaszki, zakreślacz),
//   weekly-plan-clean.png — te same arkusze płasko, bez tablicy.
// Dane: weekly-plan-sheet.json (domyślnie) albo plik podany jako argument, np. sports-weekly-plan-sheet.json.
// Nazwy plików wyjściowych biorą się z `outputPrefix` w danych (domyślnie weekly-plan).
// Uruchom: node docs/recording/production-planning/before-paper/render-sheet.cjs [plik-danych.json]
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright')

const DIR = __dirname
const sheetData = JSON.parse(fs.readFileSync(path.resolve(DIR, process.argv[2] || 'weekly-plan-sheet.json'), 'utf8'))
const OUTPUT_PREFIX = sheetData.outputPrefix || 'weekly-plan'
// Kolumny między „Ilość” a dwiema pustymi: pierwsza to nazwa wyrobu (zakreślacz).
const LINE_FIELDS = sheetData.lineFields || ['product', 'ral', 'colour', 'fabric', 'variant', 'extra', 'packing', 'ship']
const escapeHtml = (text) => String(text ?? '').replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char])

function sheetHtml(week, rotation, board) {
  const rows = []
  for (const order of week.orders) {
    order.lines.forEach((line, index) => {
      const ticks = line.ticks ? '<span class="tick">' + '✓'.repeat(Math.min(line.ticks, 3)) + (line.ticks > 3 ? `<small>${line.ticks}</small>` : '') + '</span>' : ''
      const hand = line.hand ? `<span class="hand">${escapeHtml(line.hand)}</span>` : ''
      const first = index === 0
      const span = order.lines.length
      rows.push(`<tr class="${line.highlight ? 'hl' : ''}">
        ${first ? `<td rowspan="${span}" class="client">${escapeHtml(order.client)}</td><td rowspan="${span}">${escapeHtml(order.country)}</td><td rowspan="${span}">${escapeHtml(order.number)}</td>` : ''}
        <td class="qty">${hand}${ticks}<b>${line.qty}</b></td>
        ${LINE_FIELDS.map((field, position) =>
          position === 0
            ? `<td class="prod"><span class="mark">${escapeHtml(line[field])}</span></td>`
            : `<td${field === 'extra' ? ' class="extra"' : ''}>${escapeHtml(line[field])}</td>`).join('')}
        <td></td><td></td></tr>`)
    })
  }
  const head = sheetData.columns.map((column) => `<th>${escapeHtml(column)}</th>`).join('')
  return `<section class="sheet" style="transform: rotate(${rotation}deg)">${board ? '<i class="mag" style="left:-34px;top:-34px"></i><i class="mag" style="right:-34px;top:-34px"></i>' : ''}
    <div class="top"><div class="logo">${escapeHtml(sheetData.brand)}${sheetData.brandTagline ? `<div class="tagline">${escapeHtml(sheetData.brandTagline)}</div>` : ''}</div>
      <div class="title"><div class="form">${escapeHtml(sheetData.form)}</div><div class="h">Plan produkcji</div>
      <div class="h2">Tydzień ${week.number} &nbsp; ${escapeHtml(week.range)}</div></div><div class="valid">Obowiązuje od: ${escapeHtml(sheetData.validFrom || '02.01.2026')}</div></div>
    <table><thead><tr>${head}</tr></thead><tbody>${rows.join('')}</tbody></table></section>`
}

function page(board) {
  const sheets = sheetData.weeks.map((week, index) => sheetHtml(week, board ? (index ? 0.6 : -0.8) : 0, board)).join('')
  return `<!doctype html><html lang="pl"><head><meta charset="utf-8"><style>
  body{margin:0;font-family:Arial,Helvetica,sans-serif;background:${board ? 'linear-gradient(135deg,#e9ecef,#f8f9fa 40%,#dee2e6)' : '#ffffff'}}
  .wrap{position:relative;padding:${board ? '50px 70px' : '30px'};width:1520px}
  ${board ? '.wrap{border:18px solid #b8bec4;border-radius:6px;box-shadow:inset 0 0 30px rgba(0,0,0,.08)}' : ''}
  .sheet{position:relative;background:#fff;margin:0 0 ${board ? '46px' : '30px'};padding:22px 26px 28px;box-shadow:${board ? '0 6px 16px rgba(0,0,0,.25)' : '0 0 0 1px #ccc'}}
  .top{display:flex;align-items:flex-end;justify-content:space-between;margin-bottom:8px}
  .logo{font-weight:900;font-style:italic;font-size:30px;letter-spacing:-1px;color:${sheetData.brandColor || '#1d3557'}}
  .tagline{font-size:11px;font-weight:600;font-style:normal;letter-spacing:.5px;color:#444;text-transform:uppercase}
  .title{text-align:center}.form{font-size:11px;color:#444}.h{font-size:24px;font-weight:700}.h2{font-size:20px;font-weight:700}
  .valid{font-size:10px;color:#555}
  table{border-collapse:collapse;width:100%;font-size:12.5px}
  th{background:#e9e9e9;border:1px solid #555;padding:5px 4px;font-size:11.5px}
  td{border:1px solid #555;padding:6px 5px;text-align:center;height:22px}
  td.client{font-weight:600}td.prod{text-align:left;min-width:190px}td.extra{font-size:11.5px;max-width:160px}
  td.qty{position:relative;min-width:120px;padding-top:14px}td.qty b{font-weight:400}
  .tick{font-family:'Bradley Hand','Segoe Script',cursive;color:#c1121f;font-size:20px;font-weight:700;margin-right:6px}
  .tick small{font-size:13px;margin-left:2px}
  .hand{position:absolute;left:4px;top:0;font-family:'Bradley Hand','Segoe Script',cursive;color:#c1121f;font-size:14px;font-weight:700;white-space:nowrap}
  tr.hl .mark{background:linear-gradient(transparent 18%,rgba(124,252,0,.55) 18%,rgba(124,252,0,.55) 86%,transparent 86%);padding:0 140px 0 4px;margin-right:-140px}
  .mag{position:absolute;width:72px;height:72px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#555,#111 55%);box-shadow:0 6px 10px rgba(0,0,0,.4);z-index:5}
  </style></head><body><div class="wrap">${sheets}</div></body></html>`
}

;(async () => {
  // CHROME_PATH: dowolny Chrome/Chromium, gdy Playwright nie ma pobranej własnej przeglądarki.
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {})
  const pageHandle = await browser.newPage({ viewport: { width: 1700, height: 1000 }, deviceScaleFactor: 1.5 })
  for (const [name, board] of [[`${OUTPUT_PREFIX}-board`, true], [`${OUTPUT_PREFIX}-clean`, false]]) {
    const html = page(board)
    fs.writeFileSync(path.join(DIR, `${name}.html`), html)
    await pageHandle.setContent(html)
    await pageHandle.locator('.wrap').screenshot({ path: path.join(DIR, `${name}.png`) })
    console.log('zapisano', `${name}.png`)
  }
  await browser.close()
})().catch((error) => {
  console.error(error)
  process.exit(1)
})
