import { test } from 'node:test'
import assert from 'node:assert/strict'
// Con la ruta en una variable: Node los carga (la app no es ESM).
const deLaApp = (m: string): Promise<any> => import(`../src/logica/${m}.ts`)
const { sumarTurno } = await deLaApp('llamada')
type TurnoVivo = { quien: 'el' | 'agente'; texto: string; en: number }

test('#457 en tiempo real: la transcripción por pedazos se junta por lado, en orden', () => {
  const ts: TurnoVivo[] = []
  sumarTurno(ts, 'agente', 'Hola, ', 1)
  sumarTurno(ts, 'agente', '¿cómo venís?', 2)
  sumarTurno(ts, 'el', 'Bien, ', 3)
  sumarTurno(ts, 'el', 'acordate de Juan', 4)
  const ultimo = sumarTurno(ts, 'agente', 'Anotado.', 5)
  assert.deepEqual(ts, [
    { quien: 'agente', texto: 'Hola, ¿cómo venís?', en: 1 },
    { quien: 'el', texto: 'Bien, acordate de Juan', en: 3 },
    { quien: 'agente', texto: 'Anotado.', en: 5 },
  ])
  assert.equal(ultimo, ts[2])
})

test('#457 en tiempo real: los mensajes binarios de Gemini se leen (si no, la llamada queda en «Conectando»)', async () => {
  const { textoDeFrame } = await deLaApp('llamada')
  const json = JSON.stringify({ setupComplete: {}, serverContent: { outputTranscription: { text: '¿Qué tal? Año 🎺' } } })
  const bytes = new TextEncoder().encode(json)
  assert.equal(textoDeFrame(bytes.buffer), json)
  assert.equal(textoDeFrame(bytes), json)
  assert.equal(textoDeFrame(json), json)
  assert.equal(textoDeFrame({}), null)
  assert.ok(JSON.parse(textoDeFrame(bytes.buffer)).setupComplete)
})

test('#477 la voz del agente pasa por el timbre pedazo a pedazo (como llega de Gemini, en base64)', async () => {
  const T = await import('../src/logica/timbres.ts')
  const pcm = Int16Array.from({ length: 24000 }, (_, i) => Math.round(Math.sin(i / 8) * 8000))
  const p = T.crearProcesador('automata', 24000, 1)
  let salio = 0
  for (let i = 0; i < pcm.length; i += 2400) salio += T.pcmDeBase64(T.pcmABase64(p.procesar(pcm.subarray(i, i + 2400)))).length
  salio += p.terminar().length
  assert.ok(salio >= pcm.length, `salió ${salio}`)
  assert.equal(T.crearProcesador('natural', 24000).neutro, true)
})

test('#476 el nivel del micrófono en la llamada: de 0 (sala en silencio) a 5 (voz cerca)', async () => {
  const { nivelMic } = await deLaApp('llamada')
  assert.equal(nivelMic(-160), 0)
  assert.equal(nivelMic(-60), 0)
  assert.equal(nivelMic(-38), 2)
  assert.equal(nivelMic(-15), 5)
  assert.equal(nivelMic(0), 5)
  assert.equal(nivelMic(NaN), 0)
})
