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
