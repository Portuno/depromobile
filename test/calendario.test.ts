import { test } from 'node:test'
import assert from 'node:assert/strict'
import { carriles, grillaMes, lunesDe, mover, rangoDe, tituloRango } from '../src/logica/calendario.ts'

test('Mobile 2.21 · el rango de cada vista y cómo se mueve', () => {
  assert.equal(lunesDe('2026-12-03'), '2026-11-30')
  assert.deepEqual(rangoDe('semana', '2026-12-03'), { desde: '2026-11-30', hasta: '2026-12-06' })
  assert.deepEqual(rangoDe('dia', '2026-12-03'), { desde: '2026-12-03', hasta: '2026-12-03' })
  const g = grillaMes('2026-12-17')
  assert.equal(g.length, 42); assert.equal(g[0], '2026-11-30'); assert.ok(g.includes('2026-12-31'))
  assert.equal(mover('mes', '2026-12-17', 1), '2027-01-01')
  assert.equal(mover('semana', '2026-12-03', -1), '2026-11-26')
  assert.equal(tituloRango('dia', '2026-12-04', '2026-12-03'), 'Mañana')
})

test('Mobile 2.21 · lo que se pisa va en carriles', () => {
  const xs = carriles([
    { hora: '10:00', fin: '11:00' }, { hora: '10:30', fin: '11:30' }, { hora: '12:00', fin: null },
  ])
  assert.deepEqual(xs.map((x) => [x.carril, x.carriles]), [[0, 2], [1, 2], [0, 1]])
  assert.equal(xs[2].dur, 60)
})
