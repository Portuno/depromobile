/**
 * El uso de la app (Mobile 2.16): cuándo la abrís y cuánto estás en cada módulo. Se anota en el teléfono (sobrevive a que
 * se cierre) y sale con la sincronización; las métricas se ven en el módulo Métricas.
 * - Una apertura: cada vez que la app vuelve al frente (o arranca).
 * - Un tramo: de cuando entrás a un módulo a cuando salís de él o la app se va al fondo. Menos de 2 segundos no cuenta.
 */
import { AppState } from 'react-native'
import { mandarUsoApp, type Credenciales, type UsoApp } from './api'
import { fijarAjuste, leerAjuste } from './almacen'
import { alSincronizar } from './sincronizar'

const CLAVE = 'uso_app_cola'
let cola: UsoApp = { aperturas: [], tramos: [] }
let modulo = 'inicio'
let desde = Date.now()
let alFrente = true
let cargada = false

const guardar = () => { if (cargada) void fijarAjuste(CLAVE, JSON.stringify(cola)) }
function cerrarTramo(ahora = Date.now()) {
  if (alFrente && ahora - desde >= 2000) cola.tramos.push({ modulo, desde, hasta: ahora })
  desde = ahora
  if (cola.tramos.length > 3000) cola.tramos = cola.tramos.slice(-3000)
  guardar()
}

/** El módulo que se está viendo (App lo llama en cada cambio). */
export function anotarModulo(m: string) {
  if (m === modulo) return
  cerrarTramo()
  modulo = m
}

async function subir(c: Credenciales) {
  cerrarTramo()
  if (!cola.aperturas.length && !cola.tramos.length) return
  const lote = cola
  cola = { aperturas: [], tramos: [] }
  try { await mandarUsoApp(c, lote); guardar() } catch (e) {
    cola = { aperturas: [...lote.aperturas, ...cola.aperturas], tramos: [...lote.tramos, ...cola.tramos] }
    guardar()
    throw e
  }
}

let registrado = false
export function registrarUsoApp() {
  if (registrado) return
  registrado = true
  void leerAjuste(CLAVE).then((g) => {
    try { const x = g ? (JSON.parse(g) as UsoApp) : null; if (x) cola = { aperturas: [...x.aperturas, ...cola.aperturas], tramos: [...x.tramos, ...cola.tramos] } } catch { /* roto */ }
    cargada = true
    guardar()
  })
  cola.aperturas.push(Date.now())
  AppState.addEventListener('change', (e) => {
    const ahora = Date.now()
    if (e === 'active') {
      if (!alFrente) { alFrente = true; desde = ahora; cola.aperturas.push(ahora); guardar() }
    } else if (alFrente) {
      cerrarTramo(ahora)
      alFrente = false
    }
  })
  alSincronizar(subir)
}
