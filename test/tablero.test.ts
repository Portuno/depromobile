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
