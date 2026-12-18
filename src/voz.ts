/**
 * Contestar en voz (Mobile 1.1, Fragua #285): en la charla en vivo desde Hoy y en la llamada (Fragua #457), lo que
 * responde el agente se dice en voz alta (el motor de voz del teléfono, sin red). Mientras habla, la escucha no empieza a
 * grabar: si no, se oiría a sí mismo. Las respuestas se dicen de a una, en orden; sin Markdown ni links.
 * Fragua #458: cada agente con su voz (la asignada en la nube, guardada también acá): la misma voz, el mismo ritmo.
 */
import * as Speech from 'expo-speech'
import { paraDecir } from './logica/decir'
import { fijarAjuste, leerAjuste } from './almacen'
import type { VozAgente } from './api'

let cola: Promise<void> = Promise.resolve()
// callar() sube la generación: lo que estaba en la cola ya no se dice (si él interrumpe, no sigue la respuesta siguiente).
let generacion = 0
let voces: Record<string, VozAgente> = {}
void leerAjuste('voces_agentes').then((v) => { try { if (v) voces = JSON.parse(v) } catch { /* nada guardado */ } })

export function guardarVoces(v: Record<string, VozAgente>) { voces = v; void fijarAjuste('voces_agentes', JSON.stringify(v)) }
export const vozDe = (agente = 'mastropiero'): VozAgente | null => voces[agente] ?? null
export const opcionesDe = (v: VozAgente | null): Speech.SpeechOptions => ({ language: v?.idioma ?? 'es-AR', rate: v?.velocidad ?? 1.02, pitch: v?.tono ?? 1, ...(v?.telefono ? { voice: v.telefono } : {}) })

/** Dice el texto (después de lo que ya se estaba diciendo). alHablar(true) al empezar, alHablar(false) al terminar. */
export function decir(texto: string, alHablar: (si: boolean) => void, agente = 'mastropiero'): Promise<void> {
  const v = vozDe(agente)
  const t = paraDecir(texto, !!v?.citas)
  if (!t) return cola
  const mia = generacion
  cola = cola.then(() => (mia !== generacion ? undefined : new Promise<void>((listo) => {
    const fin = () => { setTimeout(() => alHablar(false), 600); listo() } // un respiro antes de volver a escuchar
    alHablar(true)
    Speech.speak(t, { ...opcionesDe(v), onDone: fin, onStopped: fin, onError: fin })
  })))
  return cola
}

export function callar() {
  generacion++
  void Speech.stop()
}

/** Probar una voz antes de asignarla (Fragua #458). */
export function probarVoz(v: VozAgente, texto = 'Hola. Así sueno cuando te contesto.') {
  callar()
  Speech.speak(paraDecir(texto, v.citas), opcionesDe(v))
}

/** Las voces del teléfono en castellano (las que sirven para un agente). */
export async function vocesDelTelefono(): Promise<{ id: string; nombre: string; idioma: string; calidad: string }[]> {
  try {
    const xs = await Speech.getAvailableVoicesAsync()
    return xs.filter((x) => /^es/i.test(x.language)).map((x) => ({ id: x.identifier, nombre: x.name, idioma: x.language, calidad: String(x.quality ?? '') }))
      .sort((a, b) => (a.idioma === 'es-AR' ? -1 : 0) - (b.idioma === 'es-AR' ? -1 : 0) || a.idioma.localeCompare(b.idioma) || a.nombre.localeCompare(b.nombre))
  } catch { return [] }
}
