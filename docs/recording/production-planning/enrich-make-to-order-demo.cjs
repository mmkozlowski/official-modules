// Rozszerza demo planowania produkcji o przepływ „produkcja na zamówienie klienta”:
// kontrakty z formatką (kraj, kolor stelaża RAL, tkanina, logo, pakowanie), kooperacja
// zewnętrzna jako wąskie gardło (lakiernia proszkowa), haft logo, kontrola jakości ze
// zdjęciami przed pakowaniem, skrzynie eksportowe i zlecenia rozłożone na kilka tygodni.
// Wszystkie nazwy i liczby są zmyślone (fikcyjna marka „Bałtycka Szwalnia”).
//
// Uruchamiaj PO resecie, przy działającej aplikacji:
//   node docs/recording/production-planning/reset-demo.cjs
//   node docs/recording/production-planning/enrich-make-to-order-demo.cjs
// Usunięcie wszystkiego, co ten skrypt dodał:
//   node docs/recording/production-planning/enrich-make-to-order-demo.cjs --remove
//
// Idempotentny: gniazda, materiały i wyroby szuka po kodzie, zlecenia `ZK/…` usuwa i zakłada
// od nowa z terminami liczonymi od dzisiaj (dni robocze, jak reset).
//
// Nie rusza liczb scen nagrania odcinka 15:
// - zlecenia w oknie 10 dni idą WYŁĄCZNIE przez nowe gniazda (żadnej minuty na KRO/SZW/TAP/STO/PAK),
// - nowe gniazda w oknie zostają poniżej progu „prawie pełne” (85%), więc kafelek
//   „Najbardziej obciążone” dalej pokazuje gniazdo z demo,
// - zlecenia przechodzące przez gniazda demo zaczynają się dopiero po oknie 10 dni,
// - numeracja `ZK/…` nie wchodzi w sekwencję `ZP/<rok>/…`, więc pilne dalej dostaje ZP/<rok>/017.
// Na końcu skrypt przelicza wszystkie sceny tym samym kodem planu co ekran i kończy się
// kodem 1, jeśli którakolwiek liczba z plan-nagrania.md by się zmieniła.
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const BASE = process.env.BASE || 'http://localhost:3018'
const LIB = path.resolve(__dirname, '../../../packages/production-planning/dist/modules/production_planning/lib')
const REMOVE = process.argv.includes('--remove')
const WINDOW_DAYS = 10
const SAFE_PERCENT = 84
const ORDER_PREFIX = 'ZK/'

const WORK_CENTERS = [
  { code: 'LAK', name: 'Kooperacja: lakiernia proszkowa (zewnętrzna)', stage: 'other', dailyCapacityMinutes: 480, position: 8,
    notes: 'Przydział u kooperanta: 8 h dziennie na nasze stelaże, pn–pt. Termin obiecuje kooperant — sprawdzaj w poniedziałek, bo od tego zależy cały kontrakt.' },
  { code: 'CNC', name: 'Ploter CNC — krojenie automatyczne', stage: 'cutting', dailyCapacityMinutes: 960, position: 12,
    notes: '1 operator, 2 zmiany × 8 h (6:00–22:00), pn–pt. Tkaniny techniczne z pliku, bez szablonów.' },
  { code: 'HF', name: 'Zgrzewarka HF — szwy wodoodporne', stage: 'sewing', dailyCapacityMinutes: 960, position: 22,
    notes: '2 zgrzewarki × 8 h, pn–pt. Pokrowce i czasze parasoli bez szwów szytych.' },
  { code: 'HAF', name: 'Hafciarka 6-głowicowa — logo klienta', stage: 'finishing', dailyCapacityMinutes: 480, position: 28,
    notes: '1 zmiana × 8 h. Haft z pliku klienta — bez pliku wektorowego zlecenie nie startuje.' },
  { code: 'ALU', name: 'Montaż stelaży aluminiowych', stage: 'assembly', dailyCapacityMinutes: 960, position: 42,
    notes: '2 osoby × 8 h. Skręcanie stelaży po malowaniu, stopki, zaślepki, maszty parasoli.' },
  { code: 'KJ', name: 'Kontrola jakości + zdjęcia przed pakowaniem', stage: 'finishing', dailyCapacityMinutes: 480, position: 48,
    notes: '1 kontroler × 8 h. Lista kontrolna 10 punktów na sztukę, zdjęcia każdej sztuki przed zamknięciem skrzyni (dowód przy reklamacji transportowej).' },
  { code: 'SKR', name: 'Pakowanie eksportowe — skrzynie', stage: 'packing', dailyCapacityMinutes: 480, position: 55,
    notes: '1 osoba × 8 h. Skrzynie ze sklejki ISPM 15, etykiety wysyłkowe, dokumenty do kraju odbiorcy.' },
]
const NEW_CENTRE_CODES = new Set(WORK_CENTERS.map((centre) => centre.code))

const MATERIALS = [
  { code: 'ME-ALU-SOF', name: 'Stelaż sofy aluminiowy 3-os. (surowy)', materialType: 'other', unit: 'pcs', unitPrice: 690 },
  { code: 'ME-ALU-FOT', name: 'Stelaż fotela aluminiowy (surowy)', materialType: 'other', unit: 'pcs', unitPrice: 310 },
  { code: 'ME-ALU-LEZ', name: 'Stelaż leżaka aluminiowy (surowy)', materialType: 'other', unit: 'pcs', unitPrice: 240 },
  { code: 'US-MAL-PR', name: 'Malowanie proszkowe stelaża — usługa kooperanta', materialType: 'other', unit: 'pcs', unitPrice: 45 },
  { code: 'ME-MASZT-3', name: 'Maszt parasola 3 m z korbą i podstawą', materialType: 'other', unit: 'pcs', unitPrice: 260 },
  { code: 'GA-QD-60', name: 'Gąbka szybkoschnąca 60×60×10 cm', materialType: 'foam', unit: 'pcs', unitPrice: 58 },
  { code: 'AK-NICI-UV', name: 'Nici PTFE odporne na UV', materialType: 'accessory', unit: 'kg', unitPrice: 210 },
  { code: 'AK-NICI-HAF', name: 'Nici do haftu poliestrowe', materialType: 'accessory', unit: 'kg', unitPrice: 120 },
  { code: 'AK-TAS-HF', name: 'Taśma do zgrzewania szwów HF 20 mm', materialType: 'accessory', unit: 'm', unitPrice: 2.8 },
  { code: 'AK-RZEP-50', name: 'Rzep 50 mm', materialType: 'accessory', unit: 'm', unitPrice: 5.2 },
  { code: 'OP-SKRZ-EXP', name: 'Skrzynia eksportowa ze sklejki (ISPM 15)', materialType: 'packaging', unit: 'pcs', unitPrice: 180 },
  { code: 'OP-KAR-PAR', name: 'Karton na parasol 180×25×25 cm', materialType: 'packaging', unit: 'pcs', unitPrice: 16 },
  { code: 'OP-WOR-PKW', name: 'Worek foliowy 80×60 cm', materialType: 'packaging', unit: 'pcs', unitPrice: 0.6 },
  { code: 'TK-AKR-ANT', name: 'Tkanina akrylowa barwiona w masie, antracyt', materialType: 'fabric', unit: 'm', unitPrice: 62, wastePercent: 8 },
  { code: 'TK-PVC-GRA', name: 'Tkanina poliestrowa z powłoką PVC, grafit', materialType: 'fabric', unit: 'm', unitPrice: 34, wastePercent: 6 },
]

// routing: [kod gniazda, minuty na sztukę, minuty przezbrojenia na zlecenie]
const PRODUCTS = [
  { code: 'ZW-ALU', name: 'Zestaw wypoczynkowy aluminiowy: sofa + 2 fotele', productType: 'furniture', fabricConsumption: 12.5,
    description: 'Wyrób kontraktowy na zamówienie: kolor stelaża (RAL), tkanina i logo wybierane per zlecenie.',
    bom: [['ME-ALU-SOF', 1], ['ME-ALU-FOT', 2], ['US-MAL-PR', 3], ['GA-QD-60', 7], ['AK-NICI-UV', 0.05], ['AK-NICI-HAF', 0.01], ['OP-SKRZ-EXP', 1]],
    routing: [['LAK', 20, 60], ['ALU', 90, 0], ['CNC', 12, 20], ['SZW', 45, 0], ['TAP', 30, 0], ['HAF', 10, 20], ['KJ', 25, 0], ['SKR', 30, 0]] },
  { code: 'LEZ-ALU', name: 'Leżak aluminiowy z materacem', productType: 'furniture', fabricConsumption: 3.2,
    description: 'Wyrób kontraktowy: kolor stelaża i tkanina per zlecenie, 4 leżaki w skrzyni.',
    bom: [['ME-ALU-LEZ', 1], ['US-MAL-PR', 1], ['GA-QD-60', 2], ['AK-NICI-UV', 0.02], ['OP-SKRZ-EXP', 0.25]],
    routing: [['LAK', 10, 60], ['ALU', 35, 0], ['CNC', 5, 20], ['SZW', 14, 0], ['TAP', 8, 0], ['KJ', 10, 0], ['SKR', 8, 0]] },
  { code: 'PAR-300', name: 'Parasol ogrodowy 3×3 m z haftem logo', productType: 'other', fabricConsumption: 9.5,
    description: 'Czasza zgrzewana HF, logo klienta haftowane na lambrekinie.',
    bom: [['ME-MASZT-3', 1], ['AK-TAS-HF', 12], ['AK-NICI-HAF', 0.01], ['OP-KAR-PAR', 1]],
    routing: [['CNC', 8, 30], ['HF', 12, 0], ['HAF', 10, 20], ['ALU', 15, 0], ['KJ', 6, 0], ['SKR', 8, 0]] },
  { code: 'PKW-200', name: 'Pokrowiec wodoodporny na zestaw mebli 200×100', productType: 'cover', fabricConsumption: 4.2,
    description: 'Szwy zgrzewane HF, bez szycia — nie przecieka na szwach.',
    bom: [['AK-TAS-HF', 9], ['AK-RZEP-50', 1.5], ['OP-WOR-PKW', 1]],
    routing: [['CNC', 6, 20], ['HF', 14, 0], ['KJ', 3, 0], ['SKR', 4, 0]] },
]
const NEW_PRODUCT_CODES = new Set(PRODUCTS.map((product) => product.code))

// Formatka zlecenia na wzór papierowego planu produkcji: kolumny, które planista ma na kartce.
const spec = (fields) => Object.entries(fields).map(([label, value]) => `${label}: ${value}`).join('\n')

// due: dni robocze od pierwszego dnia planu (jak w reset-demo.cjs). Ujemne = już wysłane.
const ORDERS = [
  { number: 'ZK/2026/024', product: 'ZW-ALU', quantity: 6, due: -8, status: 'done', fabric: 'TK-AKR-ANT',
    reference: 'Pensjonat nad jeziorem — Polska · zestawy na taras',
    notes: spec({ Kraj: 'Polska', Stelaż: 'RAL 7016 antracyt', Tkanina: 'akryl antracyt', Logo: 'nie dotyczy', Pakowanie: 'skrzynia', Wysyłka: 'wysłane, zdjęcia sztuk w archiwum' }) },
  { number: 'ZK/2026/031', product: 'PKW-200', quantity: 40, due: 3, status: 'in_progress', fabric: 'TK-PVC-GRA',
    reference: 'Sieć kawiarni — Niemcy · pokrowce na ogródki',
    notes: spec({ Kraj: 'Niemcy', Tkanina: 'PVC grafit', Logo: 'nie dotyczy', Pakowanie: 'worek + karton zbiorczy', Uwagi: 'wysyłka razem z parasolami z kolejnego kontraktu, jeśli zdążą' }) },
  { number: 'ZK/2026/032', product: 'PAR-300', quantity: 24, due: 6, fabric: 'TK-AKR-ANT',
    reference: 'Hotel butikowy — Chorwacja · parasole z logo',
    notes: spec({ Kraj: 'Chorwacja', Maszt: 'RAL 9016 biały', Tkanina: 'akryl antracyt', Logo: 'haft 30 cm na lambrekinie — plik wektorowy otrzymany', Pakowanie: 'karton', Uwagi: 'pierwsza dostawa kontraktu, zestawy wypoczynkowe w kolejnym tygodniu' }) },
  { number: 'ZK/2026/033', product: 'PKW-200', quantity: 50, due: 8, fabric: 'TK-PVC-GRA',
    reference: 'Ośrodek wypoczynkowy — Szwecja · pokrowce',
    notes: spec({ Kraj: 'Szwecja', Tkanina: 'PVC grafit', Logo: 'nie dotyczy', Pakowanie: 'skrzynia zbiorcza', Uwagi: 'etykiety po angielsku' }) },
  { number: 'ZK/2026/034', product: 'ZW-ALU', quantity: 12, due: 25, fabric: 'TK-AKR-ANT',
    reference: 'Hotel butikowy — Chorwacja · zestawy na taras',
    notes: spec({ Kraj: 'Chorwacja', Stelaż: 'RAL 7016 antracyt', Tkanina: 'akryl antracyt', Logo: 'haft 12 cm na oparciu sofy — plik otrzymany', Pakowanie: 'skrzynia eksportowa', Uwagi: 'stelaże u kooperanta — termin obiecany do potwierdzenia w poniedziałek' }) },
  { number: 'ZK/2026/035', product: 'LEZ-ALU', quantity: 30, due: 28, fabric: 'TK-PVC-GRA',
    reference: 'Ośrodek wypoczynkowy — Szwecja · leżaki przy basenie',
    notes: spec({ Kraj: 'Szwecja', Stelaż: 'RAL 9016 biały', Tkanina: 'PVC grafit', Logo: 'nie dotyczy', Pakowanie: 'skrzynia (4 leżaki)', Uwagi: 'dwie wysyłki po 15 szt.' }) },
  { number: 'ZK/2026/036', product: 'PAR-300', quantity: 40, due: 30, fabric: 'TK-AKR-ANT',
    reference: 'Sieć kawiarni — Niemcy · parasole z logo sieci',
    notes: spec({ Kraj: 'Niemcy', Maszt: 'RAL 7016 antracyt', Tkanina: 'akryl antracyt', Logo: 'BRAK pliku wektorowego — haft wstrzymany, biuro dopytuje klienta', Pakowanie: 'karton', Uwagi: 'nie pakować bez rozstrzygniętego logo' }) },
  { number: 'ZK/2026/037', product: 'ZW-ALU', quantity: 8, due: 33, fabric: 'TK-PVC-GRA',
    reference: 'Restauracja w górach — Austria · ogródek zimowy',
    notes: spec({ Kraj: 'Austria', Stelaż: 'RAL 9005 czarny', Tkanina: 'PVC grafit', Logo: 'nie dotyczy', Pakowanie: 'skrzynia eksportowa', Uwagi: 'zamówienie z pro formy z października — czeka na kolejkę u kooperanta' }) },
  { number: 'ZK/2026/038', product: 'LEZ-ALU', quantity: 20, due: 38, fabric: 'TK-AKR-ANT',
    reference: 'Hotel spa — Dania · leżaki na taras',
    notes: spec({ Kraj: 'Dania', Stelaż: 'RAL 7016 antracyt', Tkanina: 'akryl antracyt', Logo: 'haft 8 cm na zagłówku — plik otrzymany', Pakowanie: 'skrzynia (4 leżaki)', Uwagi: '—' }) },
]

function localIsoDate(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

async function login() {
  const form = new FormData()
  form.set('email', process.env.DEMO_EMAIL || 'superadmin@acme.com')
  form.set('password', process.env.DEMO_PASSWORD || 'secret')
  const response = await fetch(BASE + '/api/auth/login', { method: 'POST', body: form, redirect: 'manual' })
  const cookies = response.headers.getSetCookie().map((cookie) => cookie.split(';')[0])
  if (!cookies.some((cookie) => cookie.startsWith('auth_token='))) throw new Error(`Logowanie nieudane (${response.status})`)
  return cookies.join('; ')
}

;(async () => {
  const schedule = await import(pathToFileURL(path.join(LIB, 'schedule.js')).href)
  const { demoData } = await import(pathToFileURL(path.join(LIB, 'demo-data.js')).href)
  const { formatOrderNumber } = await import(pathToFileURL(path.join(LIB, 'order-number-format.js')).href)
  let cookie = await login()
  const api = async (url, init = {}) => {
    const response = await fetch(BASE + url, { ...init, headers: { cookie, ...(init.headers || {}) } })
    const body = await response.json().catch(() => null)
    if (response.status >= 400) throw new Error(`${init.method || 'GET'} ${url} → ${response.status} ${JSON.stringify(body)}`)
    return body
  }
  const json = (method, data) => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) })
  const list = async (url) => (await api(url + (url.includes('?') ? '&' : '?') + 'pageSize=100')).items

  // Superadmin nie ma własnej organizacji: zapisy wymagają wybranej w przełączniku (jak w reset-demo.cjs).
  const anyCentre = (await list('/api/production_planning/work-centers'))[0]
  if (!anyCentre) throw new Error('Brak gniazd demo — najpierw reset-demo.cjs')
  cookie += `; om_selected_org=${anyCentre.organization_id}`

  // 1. Zlecenia ZK/… zawsze od nowa (terminy względem dzisiaj).
  const orders = await list('/api/production_planning/orders')
  let removedOrders = 0
  for (const order of orders.filter((entry) => entry.number.startsWith(ORDER_PREFIX))) {
    await api(`/api/production_planning/orders?id=${order.id}`, { method: 'DELETE' })
    removedOrders += 1
  }

  const centres = await list('/api/production_planning/work-centers')
  const materials = await list('/api/production_bom/materials')
  const products = (await list('/api/production_bom/products')).filter((product) => !product.source_product_id)

  if (REMOVE) {
    for (const product of products.filter((entry) => NEW_PRODUCT_CODES.has(entry.code))) {
      await api(`/api/production_planning/routings/${product.id}`, json('PUT', { steps: [] }))
      await api(`/api/production_bom/products/${product.id}/bom`, json('PUT', { lines: [] }))
      await api(`/api/production_bom/products?id=${product.id}`, { method: 'DELETE' })
    }
    for (const material of materials.filter((entry) => MATERIALS.some((seed) => seed.code === entry.code))) {
      await api(`/api/production_bom/materials?id=${material.id}`, { method: 'DELETE' })
    }
    for (const centre of centres.filter((entry) => NEW_CENTRE_CODES.has(entry.code))) {
      await api(`/api/production_planning/work-centers?id=${centre.id}`, { method: 'DELETE' })
    }
    console.log(`usunięte: zlecenia ZK ${removedOrders}, wyroby, materiały i gniazda z rozszerzenia`)
    return
  }

  // 2. Gniazda (upsert po kodzie).
  const centreIdByCode = new Map(centres.map((centre) => [centre.code, centre.id]))
  for (const seed of WORK_CENTERS) {
    const payload = { ...seed, isActive: true }
    if (centreIdByCode.has(seed.code)) {
      await api('/api/production_planning/work-centers', json('PUT', { id: centreIdByCode.get(seed.code), ...payload }))
    } else {
      const created = await api('/api/production_planning/work-centers', json('POST', payload))
      centreIdByCode.set(seed.code, created.id)
    }
  }

  // 3. Materiały (upsert po kodzie).
  const materialIdByCode = new Map(materials.map((material) => [material.code, material.id]))
  for (const seed of MATERIALS) {
    const payload = { wastePercent: 0, currencyCode: 'PLN', isActive: true, ...seed }
    if (materialIdByCode.has(seed.code)) {
      await api('/api/production_bom/materials', json('PUT', { id: materialIdByCode.get(seed.code), ...payload }))
    } else {
      const created = await api('/api/production_bom/materials', json('POST', payload))
      materialIdByCode.set(seed.code, created.id)
    }
  }

  // 4. Wyroby + BOM + marszruty. Robocizna wyrobu = suma minut na sztukę z marszruty.
  const productIdByCode = new Map(products.map((product) => [product.code, product.id]))
  for (const seed of PRODUCTS) {
    const payload = {
      name: seed.name,
      code: seed.code,
      productType: seed.productType,
      laborMinutes: seed.routing.reduce((sum, [, minutes]) => sum + minutes, 0),
      fabricConsumption: seed.fabricConsumption,
      description: seed.description,
      isActive: true,
    }
    if (productIdByCode.has(seed.code)) {
      await api('/api/production_bom/products', json('PUT', { id: productIdByCode.get(seed.code), ...payload }))
    } else {
      const created = await api('/api/production_bom/products', json('POST', payload))
      productIdByCode.set(seed.code, created.id)
    }
    const productId = productIdByCode.get(seed.code)
    await api(`/api/production_bom/products/${productId}/bom`, json('PUT', {
      lines: seed.bom.map(([code, quantity]) => ({ materialId: materialIdByCode.get(code), quantity })),
    }))
    await api(`/api/production_planning/routings/${productId}`, json('PUT', {
      steps: seed.routing.map(([code, minutesPerUnit, setupMinutes]) => {
        const workCenterId = centreIdByCode.get(code)
        if (!workCenterId) throw new Error(`Brak gniazda ${code}`)
        return { workCenterId, minutesPerUnit, setupMinutes }
      }),
    }))
  }

  // 5. Zlecenia kontraktowe.
  const firstDay = schedule.workingDayOnOrAfter(localIsoDate())
  for (const order of ORDERS) {
    await api('/api/production_planning/orders', json('POST', {
      number: order.number,
      productId: productIdByCode.get(order.product),
      quantity: order.quantity,
      dueDate: schedule.shiftWorkingDays(firstDay, order.due),
      priority: 'normal',
      status: order.status || 'planned',
      fabricMaterialId: materialIdByCode.get(order.fabric) || null,
      reference: order.reference,
      notes: order.notes,
    }))
  }

  // 6. Kontrola scen nagrania — ten sam kod planu, którym liczy ekran.
  const { input, plan } = await api(`/api/production_planning/plan?days=${WINDOW_DAYS}`)
  const codeById = new Map(input.workCenters.map((centre) => [centre.id, centre.code]))
  const live = input.orders.map((order) => ({ id: order.id, number: order.number, productId: order.productId, quantity: order.quantity, dueDate: order.dueDate }))
  const compute = (scenarioOrders) => schedule.computePlan({
    workCenters: input.workCenters, routings: new Map(Object.entries(input.routings)), orders: scenarioOrders,
    from: input.from, dayCount: WINDOW_DAYS, today: input.today,
  })
  const percentAt = (result, code, dayIndex) => {
    const row = result.load.find((entry) => codeById.get(entry.workCenterId) === code)
    return row ? row.cells[dayIndex].percent : null
  }
  const busiest = (result) => result.load.reduce((best, row) => (!best || row.peakPercent > best.peakPercent ? row : best), null)
  const year = input.from.slice(0, 4)
  const byNumber = (number) => live.find((order) => order.number === number)
  const moveOrder = byNumber(formatOrderNumber(year, 13))
  const fixOrder = byNumber(formatOrderNumber(year, 10))
  if (!moveOrder || !fixOrder) throw new Error('Brak ZP/…/013 albo ZP/…/010 — najpierw reset-demo.cjs')
  const shift = (orderList, target, days) => orderList.map((order) => (order === target ? { ...order, dueDate: schedule.shiftWorkingDays(order.dueDate, days) } : order))
  const poId = input.products.find((product) => product.code === demoData.rehearsal.urgent.product).id
  const urgent = { id: 'urgent', productId: poId, quantity: demoData.rehearsal.urgent.quantity, dueDate: schedule.shiftWorkingDays(firstDay, demoData.rehearsal.urgent.dueInWorkingDays) }
  const highestZp = live.filter((order) => order.number.startsWith(`ZP/${year}/`)).reduce((max, order) => Math.max(max, Number(order.number.split('/')[2]) || 0), 0)

  const start = compute(live)
  const scene5 = compute(shift(live, moveOrder, -3))
  const scene6 = compute([...live, urgent])
  const scene7 = compute([...shift(live, fixOrder, 3), urgent])
  const checks = [
    ['start: przeciążone dni gniazd 0', start.overloadedCells === 0 && plan.overloadedCells === 0],
    ['start: najbardziej obciążone Tapicernia 88% (pt)', codeById.get(busiest(start).workCenterId) === 'TAP' && percentAt(start, 'TAP', 4) === 88 && busiest(start).peakPercent === 88],
    ['scena 5: Krojownia 122% (wt), Szwalnia 124% (śr), kafelek 2', percentAt(scene5, 'KRO', 1) === 122 && percentAt(scene5, 'SZW', 2) === 124 && scene5.overloadedCells === 2],
    [`scena 6: pilne = ${formatOrderNumber(year, 17)}`, highestZp + 1 === 17],
    ['scena 6: Tapicernia 113% (pt), kafelek 1', percentAt(scene6, 'TAP', 4) === 113 && scene6.overloadedCells === 1],
    ['scena 7: kafelek 0, Tapicernia 92% (śr 2. tyg.)', scene7.overloadedCells === 0 && percentAt(scene7, 'TAP', 7) === 92],
  ]
  for (const [label, scenario] of [['start', start], ['scena 5', scene5], ['scena 6', scene6], ['scena 7', scene7]]) {
    const newPeak = Math.max(0, ...scenario.load.filter((row) => NEW_CENTRE_CODES.has(codeById.get(row.workCenterId))).map((row) => row.peakPercent))
    checks.push([`${label}: nowe gniazda w oknie ≤ ${SAFE_PERCENT}% (jest ${newPeak}%)`, newPeak <= SAFE_PERCENT])
    checks.push([`${label}: kafelek „najbardziej obciążone” = gniazdo z demo`, !NEW_CENTRE_CODES.has(codeById.get(busiest(scenario).workCenterId))])
  }
  // Zlecenia przechodzące przez gniazda demo muszą zaczynać się po oknie nagrania.
  const demoCentreIds = new Set(input.workCenters.filter((centre) => !NEW_CENTRE_CODES.has(centre.code)).map((centre) => centre.id))
  const lastDay = start.days[start.days.length - 1]
  const intruders = start.orders.filter((scheduled) => {
    const order = live.find((entry) => entry.id === scheduled.orderId)
    return order.number.startsWith(ORDER_PREFIX) && scheduled.operations.some((op) => demoCentreIds.has(op.workCenterId) && op.start <= lastDay)
  })
  checks.push(['zlecenia ZK nie dotykają gniazd demo w oknie', intruders.length === 0])
  // Dalszy horyzont (60 dni): żadnego przeciążenia na nowych gniazdach.
  const horizon = schedule.computePlan({ workCenters: input.workCenters, routings: new Map(Object.entries(input.routings)), orders: live, from: input.from, dayCount: 60, today: input.today })
  const overNew = horizon.load.filter((row) => NEW_CENTRE_CODES.has(codeById.get(row.workCenterId))).reduce((sum, row) => sum + row.overloadedDays, 0)
  checks.push(['horyzont 60 dni: nowe gniazda bez przeciążeń', overNew === 0])

  const inWindow = (result) => new Set(result.load.flatMap((row) => row.cells.flatMap((cell) => cell.orderIds))).size
  console.log(`zlecenia ZK: usunięte ${removedOrders}, założone ${ORDERS.length}; gniazda +${WORK_CENTERS.length}, wyroby +${PRODUCTS.length}, materiały +${MATERIALS.length}`)
  console.log(`okno planu od ${input.from}; zleceń w oknie: ${inWindow(start)}`)
  for (const [label, ok] of checks) console.log(`${ok ? 'OK ' : 'BŁĄD'} ${label}`)
  console.log(`przeciążone dni gniazd: ${plan.overloadedCells}`)
  if (checks.some(([, ok]) => !ok)) {
    console.log('UWAGA: rozszerzenie zmienia liczby scen — nie nagrywaj na tym stanie, uruchom --remove albo reset-demo.cjs')
    process.exitCode = 1
  }
})().catch((error) => {
  console.error(error)
  process.exit(1)
})
