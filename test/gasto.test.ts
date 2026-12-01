import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const g = await import(`../src/logica/${'gasto'}.ts`)

test('Mobile 2.9 · gasto: el saldo en una línea (alcanza, se acaba tal día, agotado, sin fijar)', () => {
  assert.deepEqual(g.lineaSaldo({ limite: null, queda: null, alcanza: null, seAcaba: null }), { texto: 'Fijá el saldo del mes', tono: 'tenue' })
  assert.deepEqual(g.lineaSaldo({ limite: 7000, queda: 3000, alcanza: false, seAcaba: '2026-12-21' }), { texto: 'Se acaba el 21/12', tono: 'mal' })
  assert.deepEqual(g.lineaSaldo({ limite: 7000, queda: 5000, alcanza: true, seAcaba: '2027-01-09' }), { texto: 'Alcanza hasta fin de mes', tono: 'ok' })
  assert.deepEqual(g.lineaSaldo({ limite: 7000, queda: -3, alcanza: false, seAcaba: '2026-12-01' }), { texto: 'Saldo agotado', tono: 'mal' })
})

test('Mobile 2.9 · gasto: créditos y tokens en corto, la pausa hasta mañana a las 8 y su texto', () => {
  assert.equal(g.creditos(1950), (1950).toLocaleString('es-AR', { maximumFractionDigits: 0 }))
  assert.equal(g.creditos(0.034), (0.03).toLocaleString('es-AR'))
  assert.equal(g.tokens(12_340), `${(12.3).toLocaleString('es-AR')} mil`)
  assert.equal(g.tokens(1_200_000), `${(1.2).toLocaleString('es-AR')} M`)
  const ahora = new Date(2026, 11, 1, 22, 15).getTime()
  const h = g.hastaManana(ahora)
  assert.equal(new Date(h).getDate(), 2)
  assert.equal(new Date(h).getHours(), 8)
  assert.equal(g.hastaTexto(h, ahora), 'hasta mañana 08:00')
  assert.equal(g.hastaTexto(new Date(2026, 11, 1, 23, 15).getTime(), ahora), 'hasta 23:15')
  assert.equal(g.hastaTexto(null, ahora), null)
})

test('Mobile 2.9 · gasto: está en el Menú y la app solo pide rutas del contrato', () => {
  const modulos = fs.readFileSync('src/modulos.ts', 'utf8')
  assert.match(modulos, /gasto: \{ nombre: 'Gasto'/)
  assert.match(modulos, /\{ nombre: 'Plata', modulos: \['plata', 'compras', 'gasto'\] \}/)
  const contrato = fs.readFileSync('src/contrato.ts', 'utf8')
  for (const r of ["ruta: 'gasto', metodo: 'GET'", "ruta: 'gasto/modo', metodo: 'POST'", "ruta: 'gasto/ajustes', metodo: 'POST'"]) assert.ok(contrato.includes(r), r)
})
