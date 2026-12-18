import { test } from 'node:test'
import assert from 'node:assert/strict'

// Con la ruta en una variable: Node los carga (la app no es ESM).
const deLaApp = (m: string): Promise<any> => import(`../src/logica/${m}.ts`)
const g = await deLaApp('grabadora')
const v = await deLaApp('vigia')
const ll = await deLaApp('llamada')
const decir = await deLaApp('decir')

const T = new Date(2026, 11, 17, 10, 0).getTime()

test('Fragua #456: un minuto plano (ceros) es micrófono tomado; tres segundos con sonido, volvió', () => {
  const w = g.crearVigiaMicrofono()
  let t = T
  // Silencio de verdad: el nivel baila, nunca es plano.
  for (let i = 0; i < 900; i++, t += 100) assert.equal(w.cuadro(t, -62 + Math.sin(i) * 1.5), null)
  assert.equal(w.estado.tomado, false)
  // Una llamada le toma el micrófono: llegan ceros.
  const desde = t
  let cambio = null
  for (let i = 0; i < 610 && !cambio; i++, t += 100) cambio = w.cuadro(t, -Infinity)
  assert.equal(cambio, 'tomado')
  assert.equal(w.estado.desde, desde)
  assert.ok(t - desde >= g.PLANO_MS)
  // Vuelve el sonido: a los 3 s.
  const vuelta = t
  for (cambio = null; !cambio; t += 100) cambio = w.cuadro(t, -55 + Math.cos(t) * 2)
  assert.equal(cambio, 'volvio')
  assert.ok(t - vuelta >= g.VUELTA_MS)
})

test('Fragua #456: si el teléfono dice que silenció el micrófono, alcanza con 3 s; la llamada sola no alcanza', () => {
  const w = g.crearVigiaMicrofono()
  let t = T, cambio = null
  for (let i = 0; i < 100; i++, t += 100) assert.equal(w.cuadro(t, -50 + (i % 7), { llamada: true, silenciado: false }), null, 'una llamada con el micrófono libre no es tomado')
  const desde = t
  for (; !cambio; t += 100) cambio = w.cuadro(t, -50 + (t % 7), { llamada: true, silenciado: true })
  assert.equal(cambio, 'tomado')
  assert.ok(t - desde <= g.LLAMADA_MS + 200)
  // Con el APK que sabe decirlo: un silencio total (ceros) sin llamada no es tomado.
  const w2 = g.crearVigiaMicrofono()
  for (let i = 0; i < 1300; i++) assert.equal(w2.cuadro(T + i * 100, -Infinity, { llamada: false, silenciado: false }), null)
  const w3 = g.crearVigiaMicrofono()
  let c3 = null
  for (let i = 0; i < 700 && !c3; i++) c3 = w3.cuadro(T + i * 100, -Infinity, { llamada: true, silenciado: false })
  assert.equal(c3, 'tomado', 'ceros con una llamada en curso, sí')
  assert.ok(g.cuadroPlano(-120, null) && g.cuadroPlano(-40.5, -40.5) && !g.cuadroPlano(-40.5, -40.7))
})

test('Fragua #460: por hora, cuánto se rescató; el aviso dice si de verdad graba y hace cuánto; el cierre lo cuenta', () => {
  const h = {}
  v.sumarHora(h, T, true, 52 * 60)
  v.sumarHora(h, T + 30 * 60_000, false, 8 * 60)
  v.sumarHora(h, T + 60 * 60_000, true, 60 * 60)
  assert.deepEqual(v.rescatePorHora(h), ['10 h: 52 de 60 min'], 'las horas enteras no se dicen')
  assert.deepEqual(g.textoDelAviso({ pausada: false, tomado: null, grabando: true, llamada: false, desde: T, ahora: T + 34 * 60_000 }), { titulo: '● Grabando', cuerpo: 'Hace 34 min, con sonido.' })
  assert.match(g.textoDelAviso({ pausada: false, tomado: { desde: T }, grabando: false, llamada: false, desde: T, ahora: T + 5 * 60_000 }).cuerpo, /^5 min sin sonido/)
  assert.equal(g.textoDelAviso({ pausada: true, tomado: null, grabando: false, llamada: false, desde: T, ahora: T }).titulo, 'Escucha en pausa')

  const s = v.sesionNueva(T)
  s.notas = 2
  s.tomas = [{ desde: T + 10 * 60_000, hasta: T + 18 * 60_000 }]
  s.horas = h
  s.marcas = 1
  s.pausas = [{ desde: T + 40 * 60_000, hasta: T + 43 * 60_000 }]
  const tx = v.textoDeCierre(s, T + 120 * 60_000)
  assert.match(tx, /Sin sonido 8 min: el micrófono quedó tomado \(10:10–10:18\)\./)
  assert.match(tx, /Rescató 10 h: 52 de 60 min\./)
  assert.match(tx, /1 marca · 3 min en pausa\./)
  assert.doesNotMatch(v.textoDeCierre(v.sesionNueva(T), T + 60_000), /Sin sonido|Rescató/, 'sin tomas no dice nada de más')
})

test('Fragua #457: el agente se calla solo si le hablan encima (más fuerte que su eco, 400 ms); las pausas cortas no cortan el turno', () => {
  assert.ok(ll.FIN_TURNO_MS >= 1500, 'una pausa de menos de 1,5 s es para respirar')
  const x = ll.crearInterrupcion()
  x.empezar(T)
  let t = T
  // Los primeros 800 ms: el eco del agente (su voz por el parlante).
  for (; t < T + ll.ECO_MS; t += 100) assert.equal(x.cuadro(t, -30, 0.9), false)
  // Su propia voz por el parlante sigue: no se interrumpe sola.
  for (let i = 0; i < 20; i++, t += 100) assert.equal(x.cuadro(t, -29, 0.9), false)
  // Él habla encima, fuerte y sostenido.
  const r = [x.cuadro(t, -15, 0.9), x.cuadro(t + 100, -14, 0.9), x.cuadro(t + 200, -16, 0.9), x.cuadro(t + 300, -15, 0.9)]
  assert.deepEqual(r, [false, false, false, true])
  assert.deepEqual(ll.respuestasNuevas([{ id: 5, rol: 'asistente', texto: 'vieja' }, { id: 7, rol: 'operador', texto: 'yo' }, { id: 9, rol: 'asistente', texto: 'nueva' }, { id: 8, rol: 'asistente', texto: ' ' }], 5).map((m: { id: number }) => m.id), [9])
  assert.equal(ll.duracion(T, T + 125_000), '2:05')
})

test('Fragua #458: el agente que lee las citas dice «pieza N»; si no, se saltean', () => {
  assert.equal(decir.paraDecir('Mirá esto [#12].'), 'Mirá esto .')
  assert.equal(decir.paraDecir('Mirá esto [#12, #40].', true), 'Mirá esto (pieza 12, 40).')
})
