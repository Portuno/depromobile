/**
 * El tema de Deprocast en el teléfono y, desde Mobile 1.0 (bloque 3), un solo sistema para todo lo demás:
 * - LETRA: cuatro tamaños y ninguno más (con su interlineado);
 * - ESP: el espaciado, siempre en múltiplos de 4;
 * - TOQUE: nada que se toca mide menos de 44 px (o se le agranda el área con hitSlop).
 *
 * Mobile 2.15 (temas): siempre oscuro, y tres para elegir en el Menú. Un tema nuevo es una entrada más en TEMAS.
 * - Deprocast: el de siempre (los colores de web/estilo.css).
 * - General romano: púrpura imperial y oro, mármol en el texto; títulos en Cinzel (capitales de inscripción) y el
 *   cuerpo en EB Garamond.
 * - Frutiger Aero: agua y cielo de noche, aqua brillante; Istok Web, una sans humanista parecida a Frutiger (que es paga).
 * El tema elegido se guarda en el teléfono; cambiarlo redibuja todo al instante (useTema se suscribe).
 */
import { useSyncExternalStore } from 'react'

const DEPROCAST = { fondo: '#0f1012', panel: '#16171a', linea: '#2e3036', texto: '#ececee', tenue: '#a3a5ad', acento: '#c9a566', sobreAcento: '#0f1012', mal: '#e08080', ok: '#6fbb8c' }
export type Tema = typeof DEPROCAST

export type NombreTema = 'deprocast' | 'romano' | 'aero'
export const TEMAS: Record<NombreTema, { nombre: string; colores: Tema; titulo?: string; cuerpo?: string; negrita?: string }> = {
  deprocast: { nombre: 'Deprocast', colores: DEPROCAST },
  romano: {
    nombre: 'General romano',
    colores: { fondo: '#160c1a', panel: '#24142b', linea: '#47294f', texto: '#f3ead6', tenue: '#bfae8e', acento: '#d4af37', sobreAcento: '#160c1a', mal: '#e5816f', ok: '#a6cf8f' },
    titulo: 'Cinzel_700Bold', cuerpo: 'EBGaramond_400Regular', negrita: 'EBGaramond_700Bold',
  },
  aero: {
    nombre: 'Frutiger Aero',
    colores: { fondo: '#03202c', panel: '#0a3346', linea: '#1e5d74', texto: '#ebfcff', tenue: '#9ed4e2', acento: '#41d3ea', sobreAcento: '#022029', mal: '#ff8f8f', ok: '#86e58f' },
    titulo: 'IstokWeb_700Bold', cuerpo: 'IstokWeb_400Regular', negrita: 'IstokWeb_700Bold',
  },
}

let actual: NombreTema = 'deprocast'
let fuentesListas = false
const oyentes = new Set<() => void>()
// Lo que ve useTema: un objeto nuevo en cada cambio (de tema o de fuentes), así todo se redibuja.
let instantanea: Tema = { ...DEPROCAST }
const avisar = () => { instantanea = { ...TEMAS[actual].colores }; for (const f of oyentes) f() }
const suscribir = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f) } }

export const temaActual = (): NombreTema => actual
/** Cambia el tema (y lo guarda, si se pasa cómo). Todo lo que usa useTema se redibuja. */
export function fijarTema(n: NombreTema, guardar?: (n: NombreTema) => void) {
  if (!TEMAS[n] || n === actual) return
  actual = n
  guardar?.(n)
  avisar()
}
/** Las fuentes de los temas ya cargaron (antes, la del sistema). */
export function fuentesCargadas() { if (!fuentesListas) { fuentesListas = true; avisar() } }

export const useTema = (): Tema => useSyncExternalStore(suscribir, () => instantanea)
/** El nombre del tema (para el selector) y una señal para redibujar cuando cambian las fuentes. */
export const useNombreTema = (): NombreTema => useSyncExternalStore(suscribir, () => actual)

const familia = (tipo: 'titulo' | 'cuerpo') => (fuentesListas ? TEMAS[actual][tipo] : undefined)

/**
 * Los cuatro tamaños de letra (y su interlineado). No hay otros. La familia sale del tema: los títulos con la del
 * título, lo demás con la del cuerpo (se lee al dibujar, por eso son getters).
 */
export const LETRA = {
  get chica() { return { fontSize: 13, lineHeight: 18, fontFamily: familia('cuerpo') } },
  get cuerpo() { return { fontSize: 16, lineHeight: 22, fontFamily: familia('cuerpo') } },
  get titulo() { return { fontSize: 22, lineHeight: 28, fontFamily: familia('titulo') } },
  get grande() { return { fontSize: 28, lineHeight: 34, fontFamily: familia('titulo') } },
}

/** El espaciado: múltiplos de 4 (ESP(3) = 12). */
export const ESP = (n: number) => n * 4

/** El tamaño mínimo de lo que se toca. */
export const TOQUE = 44
/** Para lo chico que se toca (un chip): agranda el área tocable sin agrandar el dibujo. */
export const AREA_EXTRA = { top: 10, bottom: 10, left: 8, right: 8 }
