/**
 * La llamada en tiempo real (Fragua #457, APK 1.11). El teléfono habla directo con Gemini Live por WebSocket, con el
 * token efímero que da Deprocast (la clave queda en la nube):
 * - el micrófono (módulo llamada-vivo: modo comunicación, cancelación de eco) sale en pedazos de 100 ms, PCM 16 kHz;
 * - la voz del agente llega en pedazos de PCM 24 kHz y suena a medida que llega (~0,5 s hasta la primera palabra);
 * - el modelo decide solo cuándo terminó él de hablar (silencio de silencioMs) y se calla si le hablan encima: llega
 *   «interrupted» y se vacía lo que quedaba por sonar;
 * - los dos lados quedan transcriptos (turnos) y lo gastado (uso), para la pieza y el registro al cortar;
 * - si Gemini avisa que corta (goAway) o se cae la conexión, reconecta con el mismo hilo (sessionResumption) y un token
 *   nuevo, sin cortar el micrófono;
 * - si Gemini no confirma la sesión en ESPERA_MS, se reintenta (y a los 5 intentos se dice por qué): nunca queda colgada
 *   en «Conectando»;
 * - el timbre (Fragua #477): si eligió una voz robótica, cada pedazo de la voz del agente pasa por el mismo efecto que
 *   usa la nube (logica/timbres.ts, copiado del servidor) antes de sonar.
 */
import { llamadaNativa } from '../modules/llamada-vivo'
import { nivelMic, sumarTurno, textoDeFrame, type TurnoVivo } from './logica/llamada'
import { crearProcesador, pcmABase64, pcmDeBase64 } from './logica/timbres'
export type { TurnoVivo }

const ESPERA_MS = 12_000

export type ConfigVivo = { url: string; token: string; modelo: string; voz: string; idioma: string; silencioMs: number; instrucciones: string; timbre?: string; intensidad?: number }
export type EstadoVivo = 'conectando' | 'escuchando' | 'hablando' | 'reconectando'
export type Uso = { entrada: number; salida: number; modelo: string; ms: number }

type Opciones = {
  config: ConfigVivo
  tokenNuevo: () => Promise<string>
  alEstado: (e: EstadoVivo) => void
  alTexto: (t: { dijo?: string; contesto?: string }) => void
  alError: (m: string) => void
  /** Fragua #476: el nivel del micrófono (0 a 5), solo cuando cambia. */
  alNivel?: (n: number) => void
}

export function abrirLlamadaVivo(o: Opciones) {
  const n = llamadaNativa
  if (!n) throw new Error('Este APK no tiene la llamada en tiempo real')
  const c = o.config
  const desde = Date.now()
  let ws: WebSocket | null = null
  let token = c.token
  let handle: string | null = null
  let listo = false
  let micPrendido = false
  let cerrando = false
  let intentos = 0
  let hablando = false
  let espera: ReturnType<typeof setTimeout> | null = null
  const turnos: TurnoVivo[] = []
  const uso = { entrada: 0, salida: 0 }
  const subs: { remove(): void }[] = []
  const timbre = crearProcesador(c.timbre ?? 'natural', 24000, c.intensidad ?? 1)
  const sonar = (b64: string) => {
    if (timbre.neutro) return n!.reproducir(b64)
    try { const y = timbre.procesar(pcmDeBase64(b64)); if (y.length) n!.reproducir(pcmABase64(y)) } catch { n!.reproducir(b64) }
  }

  const setup = () => ({
    setup: {
      model: `models/${c.modelo}`,
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: c.voz } }, languageCode: c.idioma } },
      systemInstruction: { parts: [{ text: c.instrucciones }] },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      realtimeInputConfig: { automaticActivityDetection: { endOfSpeechSensitivity: 'END_SENSITIVITY_LOW', silenceDurationMs: c.silencioMs, prefixPaddingMs: 100 } },
      contextWindowCompression: { slidingWindow: {} },
      sessionResumption: handle ? { handle } : {},
    },
  })

  const estado = (e: EstadoVivo) => o.alEstado(e)

  async function prenderMic() {
    if (micPrendido) return
    micPrendido = true
    let nivel = -1
    subs.push(n!.addListener('audio', (e) => {
      const x = nivelMic(e.db)
      if (x !== nivel) { nivel = x; o.alNivel?.(x) }
      if (!listo || ws?.readyState !== WebSocket.OPEN) return // reconectando: ese pedazo se pierde (100 ms)
      ws.send(JSON.stringify({ realtimeInput: { audio: { data: e.data, mimeType: 'audio/pcm;rate=16000' } } }))
    }))
    subs.push(n!.addListener('salida', (e) => {
      hablando = e.hablando
      if (!cerrando) estado(e.hablando ? 'hablando' : 'escuchando')
    }))
    await n!.empezar(16000, 24000)
  }

  function alMensaje(m: any) {
    if (m.setupComplete) {
      if (espera) { clearTimeout(espera); espera = null }
      listo = true
      intentos = 0
      void prenderMic().then(() => estado(hablando ? 'hablando' : 'escuchando')).catch((e) => o.alError(`No pude abrir el micrófono: ${e instanceof Error ? e.message : String(e)}`))
      return
    }
    const sc = m.serverContent
    if (sc) {
      for (const p of sc.modelTurn?.parts ?? []) if (p.inlineData?.data) sonar(p.inlineData.data)
      if (sc.interrupted) { n!.vaciar(); timbre.vaciar(); estado('escuchando') }
      // Lo que quedó adentro del efecto (unos milisegundos) sale al terminar su turno.
      if (sc.turnComplete && !timbre.neutro) { const y = timbre.terminar(); if (y.length) n!.reproducir(pcmABase64(y)); timbre.vaciar() }
      if (sc.inputTranscription?.text) o.alTexto({ dijo: sumarTurno(turnos, 'el', sc.inputTranscription.text, Date.now()).texto.trim() })
      if (sc.outputTranscription?.text) o.alTexto({ contesto: sumarTurno(turnos, 'agente', sc.outputTranscription.text, Date.now()).texto.trim() })
    }
    // Por turno: se suma (lo que entra crece porque se cuenta el contexto en cada turno).
    if (m.usageMetadata) { uso.entrada += m.usageMetadata.promptTokenCount ?? 0; uso.salida += m.usageMetadata.responseTokenCount ?? 0 }
    if (m.sessionResumptionUpdate?.resumable && m.sessionResumptionUpdate.newHandle) handle = m.sessionResumptionUpdate.newHandle
    if (m.goAway) reconectar('Gemini avisó que corta la conexión')
  }

  function conectar() {
    listo = false
    const s = new WebSocket(`${c.url}?access_token=${encodeURIComponent(token)}`)
    s.binaryType = 'arraybuffer' // Gemini manda JSON en frames binarios: textoDeFrame los lee
    ws = s
    if (espera) clearTimeout(espera)
    espera = setTimeout(() => { espera = null; if (!cerrando && ws === s && !listo) reconectar('Gemini no contestó') }, ESPERA_MS)
    s.onopen = () => s.send(JSON.stringify(setup()))
    s.onmessage = (ev) => {
      const texto = textoDeFrame(ev.data)
      if (texto == null) return
      try { alMensaje(JSON.parse(texto)) } catch { /* un mensaje raro no corta la llamada */ }
    }
    s.onclose = (e) => {
      if (cerrando || ws !== s) return
      if (espera) { clearTimeout(espera); espera = null }
      // 1007: algo del setup no le gustó (la voz o el idioma): reintentar no sirve.
      if (e.code === 1007) { o.alError(`Gemini no aceptó la llamada: ${e.reason || 'voz o idioma no válidos'}`); return }
      reconectar(e.reason || `se cortó (${e.code})`)
    }
  }

  async function reconectar(porQue: string) {
    if (cerrando) return
    if (++intentos > 5) { o.alError(`Se cortó la llamada: ${porQue}`); return }
    const viejo = ws
    ws = null
    listo = false
    if (viejo) { viejo.onclose = null; try { viejo.close() } catch { /* ya cerrado */ } }
    estado('reconectando')
    try { token = await o.tokenNuevo() } catch { /* sin red: prueba con el que tenía */ }
    if (!cerrando) setTimeout(conectar, Math.min(4000, 300 * intentos))
  }

  conectar()
  estado('conectando')

  return {
    /** Corta al agente en seco (además del barge-in solo). */
    callar() { n.vaciar(); timbre.vaciar() },
    /** Silencia el micrófono sin cortar. */
    callarMic(si: boolean) { n.callarMic(si) },
    /** Corta: devuelve lo transcripto (los dos lados) y lo gastado. */
    async terminar(): Promise<{ turnos: TurnoVivo[]; uso: Uso }> {
      cerrando = true
      if (espera) { clearTimeout(espera); espera = null }
      try { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } })) } catch { /* ya cerrado */ }
      try { ws?.close() } catch { /* ya cerrado */ }
      ws = null
      for (const s of subs) s.remove()
      await n.terminar().catch(() => {})
      return { turnos: turnos.map((t) => ({ ...t, texto: t.texto.trim() })).filter((t) => t.texto), uso: { ...uso, modelo: c.modelo, ms: Date.now() - desde } }
    },
  }
}
export type LlamadaVivo = ReturnType<typeof abrirLlamadaVivo>
