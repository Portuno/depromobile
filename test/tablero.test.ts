import { test } from 'node:test'
import assert from 'node:assert/strict'

const tb: any = await import('../src/logica/tablero.ts')
const AHORA = new Date('2026-12-01T10:00:00').getTime() // martes

test('Mobile 2.13 · tablero: cuándo es un evento, corto', () => {
  assert.equal(tb.cuandoEs({ fecha: '2026-12-01', hora: '10:20' }, AHORA), 'en 20 min')
  assert.equal(tb.cuandoEs({ fecha: '2026-12-01', hora: '09:55' }, AHORA), 'ahora')
  assert.equal(tb.cuandoEs({ fecha: '2026-12-01', hora: '15:00' }, AHORA), '15:00')
  assert.equal(tb.cuandoEs({ fecha: '2026-12-02', hora: '09:00' }, AHORA), 'mañana 09:00')
  assert.equal(tb.cuandoEs({ fecha: '2026-12-03', hora: '18:30' }, AHORA), 'jue 18:30')
  assert.equal(tb.cuandoEs({ fecha: '2026-12-01', hora: null }, AHORA), 'hoy')
})

test('Mobile 2.13 · tablero: la barra de la banda se llena con la hora', () => {
  assert.equal(tb.avanceDeBanda('2026-12-01', '09:00', '11:00', AHORA), 0.5)
  assert.equal(tb.avanceDeBanda('2026-12-01', '11:00', '12:00', AHORA), 0)
  assert.equal(tb.avanceDeBanda('2026-12-01', '08:00', '09:00', AHORA), 1)
})

test('Mobile 2.13 · acciones rápidas: un gasto y compras en una línea', () => {
  assert.deepEqual(tb.gastoDe('12,50 café'), { monto: 12.5, descripcion: 'café' })
  assert.deepEqual(tb.gastoDe('farmacia 8'), { monto: 8, descripcion: 'farmacia' })
  assert.deepEqual(tb.gastoDe('bus €4.5'), { monto: 4.5, descripcion: 'bus' })
  assert.equal(tb.gastoDe('café'), null)
  assert.deepEqual(tb.itemsDeCompra('pan, leche y huevos'), ['pan', 'leche', 'huevos'])
  assert.deepEqual(tb.itemsDeCompra(' yogur '), ['yogur'])
})

test('Mobile 2.18 · el Menú lista lo que se hace en cada módulo, La Fragua y lo de la web', async () => {
  const { ACCIONES, EN_MENU, FRAGUA, WEB, urlWeb } = await import('../src/modulos.ts')
  const { mensajeRapido } = await import('../src/logica/tablero.ts')
  for (const m of EN_MENU) assert.ok(ACCIONES[m].length > 0, `${m} sin acciones`)
  assert.equal(FRAGUA.vista, 'fragua')
  assert.deepEqual(WEB.map((w) => w.id), ['corpus', 'liga', 'plan', 'salud', 'aprender', 'mente', 'crear', 'clientes', 'informe'])
  assert.equal(urlWeb('https://deprocast.ejemplo.app/', 'fragua'), 'https://deprocast.ejemplo.app/#fragua')
  assert.equal(mensajeRapido('comida', ' milanesa '), 'Comí: milanesa')
  assert.equal(mensajeRapido('nota', '  '), null)
  assert.match(mensajeRapido('informe')!, /^Informe del día/)
})

test('Mobile 2.19 · ir a un lugar: estimado, link de navegación, lo cercano y las zonas en metros', async () => {
  const m = await import('../src/logica/mapa.ts')
  const a = { lat: 39.47, lon: -0.376 }, b = { lat: 39.48, lon: -0.376 } // ~1,1 km
  const pie = m.estimado(a, b, 'pie', new Date('2026-12-02T18:00:00').getTime())
  assert.equal(pie.km, 1.4)
  assert.equal(pie.minutos, 19)
  assert.equal(pie.llegada, '18:19')
  assert.ok(m.estimado(a, b, 'bus').minutos > m.estimado(a, b, 'auto').minutos)
  assert.equal(m.urlNavegar(b, 'bus'), 'https://www.google.com/maps/dir/?api=1&destination=39.480000,-0.376000&travelmode=transit')
  assert.match(m.urlNavegar('Vicente Mortes 3, Paterna', 'pie'), /destination=Vicente%20Mortes%203%2C%20Paterna&travelmode=walking$/)
  assert.deepEqual(m.cercanos([{ n: 'lejos', ...b }, { n: 'cerca', lat: 39.4701, lon: -0.376 }], a).map((x) => x.n), ['cerca', 'lejos'])
  const r = m.radioEnPixeles(0, 156_543.03)
  assert.ok(Math.abs(r.p0 - 1) < 1e-9 && Math.abs(r.p22 - 2 ** 22) < 1e-3)
  assert.equal(m.haceCuanto(1000, 6000), 'hace 5 s')
  assert.equal(m.haceCuanto(null), 'sin dato')
})

test('Mobile 2.19 · la tarjeta del Soñador: las piezas A y B como bloques y el resto aparte', async () => {
  const { piezasDeTarjeta } = await import('../src/logica/validar.ts')
  const r = piezasDeTarjeta('Entre la huerta y el código · A: «Sembrar en otoño, notas largas de un título muy largo» [#123] · B: «El refactor de La Fragua» [#456]')
  assert.deepEqual(r.piezas, [{ lado: 'A', titulo: 'Sembrar en otoño, notas largas de un título muy largo', id: 123 }, { lado: 'B', titulo: 'El refactor de La Fragua', id: 456 }])
  assert.equal(r.resto, 'Entre la huerta y el código')
  assert.deepEqual(piezasDeTarjeta(null), { resto: '', piezas: [] })
  assert.equal(piezasDeTarjeta('Solo un motivo').resto, 'Solo un motivo')
})
