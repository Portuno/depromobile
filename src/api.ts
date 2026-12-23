/**
 * La conexión con tu Deprocast (plan v33). El servidor y el token del dispositivo (dpd_…) viven en el almacén seguro del
 * teléfono (Keychain en iPhone, Keystore en Android), nunca en el código ni en SQLite.
 */
import type { ConfigVivo, TurnoVivo, Uso } from './llamadaVivo'
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'
import { servidorSeguro } from './logica/captura'

export type Credenciales = { servidor: string; token: string; nombre: string }
export type MensajeRemoto = { id: number; rol: 'operador' | 'asistente'; texto: string; en: number }
/** La actividad del día (Mobile 1.2): pasos, minutos caminando, km y la meta. */
export type Actividad = { fecha: string; pasos: number; meta: number; avance: number; minutosCaminando: number; km: number; fuente: string }
export type PaqueteHoy = { dispositivo: string; estado?: string; conversacion: number; hayMas?: boolean; mensajes: MensajeRemoto[]; paraValidar: number; servidorEn?: number; marca?: string; actividad?: Actividad | null; uso?: UsoHoy | null }
/** Mobile 1.3: el uso del teléfono de hoy (lo que ya sabe el servidor). */
export type UsoHoy = { pantallaMin: number; distraccionMin: number; desbloqueos: number; apps: { nombre: string; min: number; distraccion: boolean }[]; foco?: { tramoMasLargoMin: number; app: string | null; cambiosPorHora: number } | null }

/** Un error de Deprocast con su código (null = no hubo respuesta: sin red o se cortó por tiempo). */
export class ErrorApi extends Error {
  constructor(mensaje: string, readonly status: number | null) { super(mensaje) }
}

/** Un fetch que no se queda colgado: sin respuesta en ms, se corta (antes un pedido colgado congelaba Hoy). */
async function conTiempo(url: string, init: RequestInit, ms: number): Promise<Response> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), ms)
  try { return await fetch(url, { ...init, signal: ctrl.signal }) } catch (e) { throw new ErrorApi(ctrl.signal.aborted ? 'Deprocast no contestó a tiempo' : `Sin conexión: ${e instanceof Error ? e.message : String(e)}`, null) } finally { clearTimeout(t) }
}

const CLAVE = 'deprocast.credenciales'

export async function leerCredenciales(): Promise<Credenciales | null> {
  const s = await SecureStore.getItemAsync(CLAVE)
  try { return s ? (JSON.parse(s) as Credenciales) : null } catch { return null }
}
export const olvidarCredenciales = () => SecureStore.deleteItemAsync(CLAVE)

/**
 * El servidor como lo escribió (con o sin https://, con o sin barra final). Solo por conexión cifrada (Mobile 1.0):
 * https siempre, salvo un servidor de tu red (tu compu).
 */
export function normalizarServidor(s: string): string {
  return servidorSeguro(s)
}

async function pedir<T>(c: Pick<Credenciales, 'servidor' | 'token'> | { servidor: string; token?: string }, ruta: string, init: RequestInit = {}): Promise<T> {
  const r = await conTiempo(`${servidorSeguro(c.servidor)}/api/dispositivo/${ruta}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(c.token ? { authorization: `Bearer ${c.token}` } : {}), ...(init.headers as Record<string, string> ?? {}) },
  }, 20_000)
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new ErrorApi(j.error ?? `Deprocast respondió ${r.status}`, r.status)
  return j as T
}

/** Vincular este teléfono con el código de 6 dígitos que da Deprocast (Apps conectadas → 📱 Tus dispositivos). */
export async function vincular(servidor: string, codigo: string, nombre: string): Promise<Credenciales> {
  const s = normalizarServidor(servidor)
  const r = await pedir<{ token: string; dispositivo: { nombre: string } }>({ servidor: s }, 'vincular', {
    method: 'POST', body: JSON.stringify({ codigo: codigo.replace(/\D/g, ''), nombre, plataforma: Platform.OS, tipo: 'telefono' }),
  })
  const c = { servidor: s, token: r.token, nombre: r.dispositivo.nombre }
  await SecureStore.setItemAsync(CLAVE, JSON.stringify(c))
  return c
}

/** Fragua #391: el hilo largo (150 mensajes) y los de antes por páginas, al subir. */
export const traerHoy = (c: Credenciales) => pedir<PaqueteHoy>(c, 'hoy?mensajes=150')
export const traerAnteriores = (c: Credenciales, antes: number, n = 60) => pedir<{ conversacion: number; hayMas: boolean; mensajes: MensajeRemoto[] }>(c, `mensajes?antes=${antes}&n=${n}`)
/** La marca barata de «algo cambió en Hoy»: se pregunta cada 5 s con la app abierta. */
export const traerMarca = (c: Credenciales) => pedir<{ marca: string; servidorEn: number }>(c, 'cambio')

/** id: la clave del tramo (el servidor no lo procesa dos veces si el teléfono reintenta). inicio y fin: hora del teléfono. */
export type MetaVoz = { modo: 'dictado' | 'pasivo' | 'conversacion'; inicio: number; fin: number; caminando: boolean; id?: string; recuperado?: boolean; lat?: number; lon?: number; nota?: boolean; nombre?: string
  /** Fragua #460: el nivel real del tramo (dBFS). Fragua #457: el turno es de una llamada en vivo (su id). */
  db?: number; dbMax?: number; piso?: number; llamada?: number }
export type Hablante = { id: number; etiqueta: string; entidadId: number | null; nombre: string | null; tramos: number }
export type Turno = { id: number; hablante: Hablante | null; texto: string; inicio: number; fin: number | null; modo: string }
/** Un tramo de tu voz (WAV): Deprocast lo transcribe y lo descarta. Devuelve el texto y a dónde fue. */
export async function subirVoz(c: Credenciales, uri: string, m: MetaVoz): Promise<{ texto: string; destino: 'chat' | 'nota' | 'conversacion' | 'nada' | 'ajeno' | 'silencio'; hablante?: Hablante | null; esEl?: boolean | null }> {
  const { File } = await import('expo-file-system')
  const q = new URLSearchParams({ modo: m.modo, inicio: String(m.inicio), fin: String(m.fin), caminando: m.caminando ? '1' : '0', nombre: m.nombre ?? 'voz.wav', ...(m.nota ? { nota: '1' } : {}), ...(m.id ? { id: m.id } : {}), ...Object.fromEntries((['db', 'dbMax', 'piso', 'llamada'] as const).filter((k) => m[k] != null && Number.isFinite(m[k])).map((k) => [k, String(m[k])])), ...(m.lat != null && m.lon != null ? { lat: String(m.lat), lon: String(m.lon) } : {}) })
  const r = await conTiempo(`${servidorSeguro(c.servidor)}/api/dispositivo/voz?${q}`, { method: 'POST', headers: { authorization: `Bearer ${c.token}`, 'content-type': m.nombre?.endsWith('.m4a') ? 'audio/mp4' : 'audio/wav' }, body: new File(uri) }, 120_000)
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new ErrorApi(j.error ?? `Deprocast respondió ${r.status}`, r.status)
  return j
}
// ─── Fragua #459: su voz (se enseña frase por frase; en la nube queda solo la huella) ───
export type VozPropia = { sabe: boolean; frases: number; en: number | null; consistencia?: number | null }
export const traerVozPropia = (c: Credenciales) => pedir<VozPropia>(c, 'voz/propia')
export async function ensenarFrase(c: Credenciales, uri: string, nueva: boolean): Promise<VozPropia> {
  const { File } = await import('expo-file-system')
  const r = await conTiempo(`${servidorSeguro(c.servidor)}/api/dispositivo/voz/propia${nueva ? '?nueva=1' : ''}`, { method: 'POST', headers: { authorization: `Bearer ${c.token}`, 'content-type': 'audio/wav' }, body: new File(uri) }, 60_000)
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new ErrorApi(j.error ?? `Deprocast respondió ${r.status}`, r.status)
  return j
}
export const olvidarVozPropia = (c: Credenciales) => pedir<VozPropia>(c, 'voz/propia?que=olvidar', { method: 'POST', body: '' })

// ─── Fragua #458: la voz de cada agente (asignada en la nube) ───
export type VozAgente = { telefono: string | null; nube: string | null; velocidad: number; tono: number; idioma: string; citas: boolean }
export type TarjetaVoz = { clave: string; nombre: string; para: string; input: string; proceso: string; output: string; hoy: string; voz: VozAgente }
// ─── la Academia (la práctica, sobre el mismo perfil que la web) ───
export type ItemPx = { id: string; q: string; ops: string[]; c: number; ex: string }
export type TemaPx = { dom: string; n: number; nombre: string; casa: string | null; nivel: string | null; verificado: number; mejor: number | null }
export type TandaPx = { tema: TemaPx; preguntas: ItemPx[]; preparando: boolean; aprueba: number }
export type CasaPx = { id: string; nombre: string; dominios: { id: string; nombre: string; verificado: number }[] }
export const traerPractica = (c: Credenciales, o: { dom?: string; n?: number; azar?: boolean } = {}) =>
  pedir<TandaPx>(c, `academia${o.azar ? '?azar=1' : o.dom ? `?dom=${encodeURIComponent(o.dom)}${o.n ? `&n=${o.n}` : ''}` : ''}`)
export const traerTemasPx = (c: Credenciales) => pedir<{ casas: CasaPx[] }>(c, 'academia/temas')
export const anotarTanda = (c: Credenciales, x: { dom: string; n: number; respuestas?: { id: string; ok: boolean }[]; aprobar?: boolean }) =>
  pedir<{ ok: number; tot: number; paso: boolean; minimo: number; tema: TemaPx }>(c, 'academia', { method: 'POST', body: JSON.stringify(x) })

export const traerVoces = (c: Credenciales) => pedir<{ agentes: TarjetaVoz[]; nube: Record<string, string> }>(c, 'voces')
export const asignarVoz = (c: Credenciales, clave: string, voz: Partial<VozAgente>) => pedir<{ clave: string; voz: VozAgente }>(c, 'voces', { method: 'POST', body: JSON.stringify({ clave, voz }) })
export const probarVozNube = (c: Credenciales, nube: string, texto: string) => pedir<{ audio: string }>(c, 'voces/probar', { method: 'POST', body: JSON.stringify({ nube, texto }) })

// ─── Fragua #457 y #460: la llamada en vivo y las marcas de la grabadora ───
export type LlamadaRemota = { id: number; agente: string; inicio: number; fin: number | null; cortes: number; piezaId: number | null; retomada?: boolean; minutos?: number; turnos?: number; vivo?: ConfigVivo | null; sinVivo?: string | null }
/** vivo: pedir la llamada en tiempo real (APK 1.11); si la nube no puede, vuelve vivo null y sigue por turnos. */
export const empezarLlamada = (c: Credenciales, agente = 'mastropiero', vivo = false) => pedir<LlamadaRemota>(c, 'llamada', { method: 'POST', body: JSON.stringify({ que: 'empezar', agente, ...(vivo ? { vivo: true } : {}) }) })
export const terminarLlamada = (c: Credenciales, id: number, vivo?: { turnos: TurnoVivo[]; uso: Uso }) => pedir<LlamadaRemota>(c, 'llamada', { method: 'POST', body: JSON.stringify({ que: 'terminar', id, ...(vivo ?? {}) }) })
export const tokenLlamada = async (c: Credenciales) => (await pedir<{ token: string }>(c, 'llamada', { method: 'POST', body: JSON.stringify({ que: 'token' }) })).token
export const marcarMomento = (c: Credenciales, en: number, nota?: string | null) => pedir<{ id: number; en: number; nota: string | null }>(c, 'marca', { method: 'POST', body: JSON.stringify({ en, nota: nota ?? null }) })

/** Lo último que se dijo (con su hablante) y los hablantes que conoce. */
export const traerTurnos = (c: Credenciales, desde = 0) => pedir<{ turnos: Turno[]; hablantes: Hablante[] }>(c, `turnos?desde=${desde}`)
export const buscarPersonas = (c: Credenciales, q: string) => pedir<{ personas: { id: number; nombre: string; tipo: string }[] }>(c, `personas?q=${encodeURIComponent(q)}`)
/** Ponerle nombre a una voz: una persona de tus entidades, o vos («yo»). */
export const vincularHablante = (c: Credenciales, id: number, a: { entidadId?: number | null; yo?: boolean }) => pedir<Hablante>(c, `hablantes/${id}`, { method: 'POST', body: JSON.stringify(a) })
export const olvidarHablante = (c: Credenciales, id: number) => pedir<{ ok: true }>(c, `hablantes/${id}/olvidar`, { method: 'POST', body: '{}' })
/** id: la clave del mensaje en la cola (un reintento no lo manda dos veces); en: cuándo lo escribiste (hora del teléfono). */
export const mandarMensaje = (c: Credenciales, texto: string, o: { id?: string; en?: number; compartido?: true } = {}) => pedir<{ ok: true; repetido?: boolean }>(c, 'mensaje', { method: 'POST', body: JSON.stringify({ texto, ...o }) })

/** Un minuto de tu día en capas (plan v38, fase 6): solo números, nunca audio. */
export type MinutoCapa = {
  minuto: number; hablo: number; escucho: number; ruido: number; silencio: number
  vozDb: number | null; vozCercaDb: number | null; pisoDb: number | null; pasos: number; caminando: number
  lat: number | null; lon: number | null; precision: number | null
}
export const subirCapas = (c: Credenciales, minutos: MinutoCapa[]) => pedir<{ guardados: number }>(c, 'capas', { method: 'POST', body: JSON.stringify({ minutos }) })

/** El rescate (plan v38, fase 6): inventario → subir cada ítem crudo → cerrar. Nada se procesa antes de estar a salvo. */
export type ItemRescate = { clave: string; tipo: 'audio' | 'foto' | 'nota' | 'contactos' | 'mensaje' | 'archivo'; nombre: string; bytes?: number; fecha?: number; meta?: Record<string, unknown> }
export type EstadoRescate = { estado?: string; total: number; faltan: string[]; aSalvo: number; procesados: number }
export const estadoRescate = (c: Credenciales) => pedir<EstadoRescate>(c, 'rescate')
export const inventariar = (c: Credenciales, items: ItemRescate[]) => pedir<EstadoRescate>(c, 'rescate', { method: 'POST', body: JSON.stringify({ items }) })
export const cerrarRescate = (c: Credenciales) => pedir<EstadoRescate & { estado: 'activo' }>(c, 'rescate/cerrar', { method: 'POST', body: '{}' })
/** Sube un ítem crudo: un archivo del teléfono (uri) o un texto. */
export async function subirItem(c: Credenciales, clave: string, cuerpo: { uri: string } | { texto: string }, tipo = 'application/octet-stream') {
  const body = 'uri' in cuerpo ? new (await import('expo-file-system')).File(cuerpo.uri) : cuerpo.texto
  const r = await fetch(`${servidorSeguro(c.servidor)}/api/dispositivo/rescate/subir?clave=${encodeURIComponent(clave)}`, { method: 'POST', headers: { authorization: `Bearer ${c.token}`, 'content-type': 'uri' in cuerpo ? tipo : 'text/plain; charset=utf-8' }, body })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error ?? `Deprocast respondió ${r.status}`)
  return j as { clave: string; estado: string }
}

/** El recorrido (1.0.1): los puntos que anotó la pestaña Mapa (hora del teléfono), y el mapa de un día. */
export type PuntoMapa = { en: number; lat: number; lon: number; precision: number | null; fuente?: string }
export type ParadaMapa = { lat: number; lon: number; desde: number; hasta: number; minutos: number; lugar: string | null }
export type DiaMapa = { fecha: string; puntos: PuntoMapa[]; paradas: ParadaMapa[]; distanciaKm: number; fuentes: string[]; ultimo: PuntoMapa | null }
export const subirPuntos = (c: Credenciales, puntos: PuntoMapa[]) => pedir<{ guardados: number }>(c, 'puntos', { method: 'POST', body: JSON.stringify({ puntos }) })
export const traerMapa = (c: Credenciales, dia?: string) => pedir<DiaMapa>(c, `mapa${dia ? `?dia=${dia}` : ''}`)

// ─── Mobile 1.2: archivos, actividad, lugares y el mapa de un rango ─────

export type MetaArchivo = { id: string; nombre: string; tipo: string; nota?: string | null; en?: number | null; lat?: number | null; lon?: number | null; auto?: boolean }
/** Una foto o un video (crudo): Deprocast lo procesa de fondo y lo que resulta aparece en Hoy. Un reintento no lo duplica. */
export async function subirArchivo(c: Credenciales, uri: string, m: MetaArchivo): Promise<{ tipo: string; procesando?: boolean; repetido?: boolean }> {
  const { File } = await import('expo-file-system')
  const q = new URLSearchParams({ id: m.id, nombre: m.nombre, tipo: m.tipo, ...(m.nota ? { nota: m.nota } : {}), ...(m.en ? { en: String(m.en) } : {}), ...(m.lat != null && m.lon != null ? { lat: String(m.lat), lon: String(m.lon) } : {}), ...(m.auto ? { auto: '1' } : {}) })
  const r = await conTiempo(`${servidorSeguro(c.servidor)}/api/dispositivo/archivo?${q}`, { method: 'POST', headers: { authorization: `Bearer ${c.token}`, 'content-type': m.tipo || 'application/octet-stream' }, body: new File(uri) }, 10 * 60_000)
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new ErrorApi(j.error ?? `Deprocast respondió ${r.status}`, r.status)
  return j
}
/** Los pasos que contó el teléfono, por día (el servidor se queda con el mayor). Devuelve la actividad de hoy. */
export const mandarPasos = (c: Credenciales, dias: { fecha: string; pasos: number }[], horas?: { hora: string; pasos: number }[]) => pedir<Actividad>(c, 'actividad', { method: 'POST', body: JSON.stringify({ dias, horas }) })
export type Frecuente = { lat: number; lon: number; dias: number; horas: number }
export const traerLugares = (c: Credenciales) => pedir<{ frecuentes: Frecuente[]; lugares: { id: number; nombre: string; lat: number; lon: number }[] }>(c, 'lugares')
export const guardarLugar = (c: Credenciales, l: { nombre: string; lat: number; lon: number }) => pedir<{ id: number; nombre: string }>(c, 'lugares', { method: 'POST', body: JSON.stringify(l) })
/** El recorrido de varios días (la semana, el mes). */
export const traerMapaRango = (c: Credenciales, desde: string, hasta: string) => pedir<DiaMapa & { desde: string; hasta: string; total: number }>(c, `mapa?desde=${desde}&hasta=${hasta}`)

// ─── Mobile 1.3: el uso del teléfono y los avisos ──────────────────────
export type DiaUsoApi = { fecha: string; pantallaMin: number; desbloqueos: number; apps: { paquete: string; nombre: string; min: number; aperturas: number }[]; sesiones?: [number, number][] }
export const subirUso = (c: Credenciales, dias: DiaUsoApi[]) => pedir<{ guardados: number }>(c, 'uso', { method: 'POST', body: JSON.stringify({ dias }) })
export type AvisoApi = { clave: string; titulo: string; cuerpo: string; en: number }
/** Fragua #296: los avisos de las apps de pago y banco que guardó el teléfono. */
export const mandarAvisosPago = (c: Credenciales, avisos: { paquete: string; app: string; titulo: string; texto: string; en: number }[]) => pedir<{ recibidos: number; sugeridos: number }>(c, 'pagos', { method: 'POST', body: JSON.stringify({ avisos }) })
// Validar en 5 minutos: la tanda de tarjetas (lo que más pesa de «Para validar») y el sí o no de cada una.
export type Tarjeta = { tipo: string; id: number | string; grupo: string; texto: string; sub: string | null; si: string; no: string; en?: number | null; parecidas?: { id: number | string; texto: string }[] }
/** Mobile 2.7: filtrar por tipo (vacío = todos) y ordenar (lo que más pesa, lo más nuevo, lo más viejo o al azar). */
export type OrdenTanda = 'variado' | 'peso' | 'nuevo' | 'viejo' | 'azar'
export type FiltroTanda = { tipos: string[]; orden: OrdenTanda }
export type Tanda = { total: number; filtrado?: number; tipos?: { tipo: string; nombre: string; n: number }[]; orden?: OrdenTanda; tarjetas: Tarjeta[] }
export const traerTanda = (c: Credenciales, n = 12, f?: FiltroTanda) => pedir<Tanda>(c, `validar?n=${n}${f?.tipos.length ? `&tipos=${encodeURIComponent(f.tipos.join(','))}` : ''}${f ? `&orden=${f.orden}` : ''}`)
/** Va con lo que se mostró (el texto de la tarjeta), para el registro de lo validado. */
export const responderTarjeta = (c: Credenciales, t: Pick<Tarjeta, 'tipo' | 'id'> & Partial<Pick<Tarjeta, 'texto' | 'sub'>>, accion: 'aceptar' | 'descartar', parecidas: (number | string)[] = []) => pedir<{ ok: true }>(c, 'validar', { method: 'POST', body: JSON.stringify({ tipo: t.tipo, id: t.id, accion, texto: t.texto ?? null, sub: t.sub ?? null, parecidas }) })
/** Mobile 2.11: buscar entidades para nombrarlas en un comentario (@persona, #proyecto). */
export const buscarEntidades = (c: Credenciales, q: string, tipo?: string) => pedir<{ entidades: { id: number; tipo: string; nombre: string }[] }>(c, `entidades?q=${encodeURIComponent(q)}${tipo ? `&tipo=${tipo}` : ''}`)
/** Lo cribado y lo que falta, para exportar (Mobile 2.7). */
export const traerExportacion = (c: Credenciales) => pedir<Record<string, unknown> & { fecha: string }>(c, 'validar/exportar')
export const traerAvisos = (c: Credenciales) => pedir<{ minutosAntes: number; avisos: AvisoApi[]; ahora?: { titulo: string; sub: string }; paraValidar?: number }>(c, 'avisos')

// ─── Mobile 2.0: lo adjunto en la charla y los lugares con su tipo ──────
/** La dirección de un adjunto del chat (una foto, un PDF) y la cabecera con el token: el teléfono no tiene la clave. */
export const urlAdjunto = (c: Credenciales, archivo: string, ancho?: number) => `${servidorSeguro(c.servidor)}/api/dispositivo/adjunto/${encodeURIComponent(archivo)}${ancho ? `?ancho=${ancho}` : ''}`
export const cabeceraDe = (c: Credenciales) => ({ authorization: `Bearer ${c.token}` })
export type TipoLugar = 'casa' | 'trabajo' | 'empresa' | 'tienda' | 'destino' | 'frecuente' | 'otro'
export type LugarPropio = { id: number; nombre: string; lat: number; lon: number; tipo: TipoLugar | null }
export const traerLugaresPropios = (c: Credenciales) => pedir<{ frecuentes: Frecuente[]; lugares: LugarPropio[] }>(c, 'lugares')
// ─── Mobile 2.19 (Fragua #371, #372): notas atadas a un lugar y las zonas privadas ──
export type NotaLugar = { id: number; titulo: string; texto: string; fecha: string | null; en: number }
export const traerNotasCerca = (c: Credenciales, lat: number, lon: number, radio = 250) => pedir<{ notas: NotaLugar[] }>(c, `notas?lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}&radio=${radio}`)
export type ZonaPrivada = { nombre: string; lat: number; lon: number; radio: number }
export type Privacidad = { zonas: ZonaPrivada[]; franjas: { desde: string; hasta: string }[]; pausadoHasta: number | null }
export const traerPrivacidad = (c: Credenciales) => pedir<Privacidad>(c, 'privacidad')
export const cambiarPrivacidad = (c: Credenciales, b: { que: 'zona' | 'quitar_zona'; nombre: string; lat?: number; lon?: number; radio?: number }) => pedir<Privacidad>(c, 'privacidad', { method: 'POST', body: JSON.stringify(b) })
export const marcarLugar = (c: Credenciales, l: { nombre: string; lat: number; lon: number; tipo: TipoLugar }) => pedir<{ id: number; nombre: string; tipo: TipoLugar | null }>(c, 'lugares', { method: 'POST', body: JSON.stringify(l) })

// ─── Mobile 2.1: ánimo, sueños y carga ──────────────────────────────────
/** Un evento chico de la cola (ánimo, sueño): la ruta del dispositivo y su cuerpo. */
export const mandarEvento = (c: Credenciales, ruta: string, cuerpo: unknown) => pedir<unknown>(c, ruta, { method: 'POST', body: JSON.stringify(cuerpo) })
export const subirCarga = (c: Credenciales, muestras: { en: number; cargando: boolean; nivel: number | null }[]) => pedir<{ guardadas: number }>(c, 'carga', { method: 'POST', body: JSON.stringify({ muestras }) })

// ─── Mobile 2.2: el Diario del día ──────────────────────────────────────
export type MomentoDiario = {
  en: number; hasta?: number | null; tipo: string; icono: string; titulo: string; sub: string | null; lat?: number | null; lon?: number | null; foto?: string | null
  /** Un archivo para abrir: el informe en PDF de una llamada. */
  archivo?: { url: string; nombre: string } | null
  /** Mobile 2.21 (Fragua #375): para sacarlo del Diario; qué borra además (null: solo se oculta); los turnos de una charla. */
  clave?: string; borra?: string | null; partes?: { clave: string; en: number; texto: string; quien: string | null }[]
}
export type DiarioDia = {
  fecha: string
  resumen: { pasos: number; km: number; pantallaMin: number | null; desbloqueos: number | null; suenoHoras: number | null; animo: number | null; gastos: number; fotos: number; charlas: number; paradas: number; mensajes: number }
  momentos: MomentoDiario[]
  /** Cuántos ocultó ese día (se ven y se devuelven aparte). */
  ocultos?: number
  pasosPorHora: number[]
  mapa: { puntos: [number, number][]; paradas: { lat: number; lon: number; n: number; lugar: string | null }[] }
}
export const traerDiario = (c: Credenciales, fecha: string) => pedir<DiarioDia>(c, `diario?fecha=${fecha}`)
export type ComoQuitar = 'ocultar' | 'borrar'
export const quitarDelDiario = (c: Credenciales, b: { clave: string; como: ComoQuitar; fecha: string; tipo: string; titulo: string; desde?: number | null; hasta?: number | null }) =>
  pedir<{ clave: string; como: ComoQuitar; borrado: string[] }>(c, 'diario', { method: 'POST', body: JSON.stringify({ que: 'quitar', ...b }) })
export const devolverAlDiario = (c: Credenciales, clave: string) => pedir<{ clave: string; devuelto: boolean }>(c, 'diario', { method: 'POST', body: JSON.stringify({ que: 'devolver', clave }) })
export type OcultoDiario = { clave: string; tipo: string; titulo: string; como: ComoQuitar; en: number }
export const traerOcultosDiario = (c: Credenciales, fecha: string) => pedir<{ ocultos: OcultoDiario[] }>(c, `diario/ocultos?fecha=${fecha}`)
/** El tablero al abrir (Mobile 2.13): la agenda, el correo sin leer y las conexiones. */
export type EventoTablero = { titulo: string; fecha: string; hora: string | null; fin: string | null; lugar: string | null; capa: string; url: string | null }
export type Conexion = { id: string; nombre: string; ok: boolean; detalle: string | null }
export type Tablero = { en: number; agenda: { hoy: EventoTablero[]; proximo: EventoTablero | null; aviso: string | null }; correo: { noLeidos: number; conectado: boolean }; conexiones: Conexion[] }
export const traerTablero = (c: Credenciales) => pedir<Tablero>(c, 'tablero')

// ─── Mobile 2.3: lo que suena ───────────────────────────────────────────
export const mandarEscuchas = (c: Credenciales, escuchas: { en: number; tema: string; artista: string; app?: string }[]) => pedir<{ nuevas: number }>(c, 'escuchas', { method: 'POST', body: JSON.stringify({ escuchas }) })

// ─── Mobile 2.4: quién te llama y quién te escribe (nunca lo que se dice) ──
export const mandarLlamadas = (c: Credenciales, llamadas: { en: number; numero: string | null; nombre: string | null; tipo: string; duracionS: number }[]) => pedir<{ nuevas: number }>(c, 'llamadas', { method: 'POST', body: JSON.stringify({ llamadas }) })
export const mandarRecibidos = (c: Credenciales, mensajes: { en: number; app: string; remitente: string; conversacion: string | null; grupo: boolean }[]) => pedir<{ nuevos: number }>(c, 'recibidos', { method: 'POST', body: JSON.stringify({ mensajes }) })

// ─── Mobile 2.17: los sitios que visita en los navegadores del teléfono ──
export type SitiosDia = { fecha: string; visitas: number; minutos: number; dominios: { dominio: string; veces: number; minutos: number }[]; ultimas: { en: number; url: string; dominio: string; minutos: number; navegador: string | null }[] }
export const mandarSitios = (c: Credenciales, sitios: { url: string; desde: number; hasta: number; navegador?: string }[]) => pedir<{ nuevos: number }>(c, 'sitios', { method: 'POST', body: JSON.stringify({ sitios }) })
export const traerSitios = (c: Credenciales, fecha?: string) => pedir<SitiosDia>(c, `sitios${fecha ? `?fecha=${fecha}` : ''}`)

// ─── Mobile 2.5: la run, las compras, lo que pide un lugar y el estado ──
export type Banda = { id: number; titulo: string; detalle: string | null; categoria: string | null; inicio: string; fin: string; minutos: number | null; estado: string; nota: string | null }
export type RunTelefono = { run: { id: number; fecha: string; inicio: string; fin: string; estado: string } | null; bandas: Banda[]; ahora: number | null; siguiente: number | null; hechas: number }
export const traerRun = (c: Credenciales) => pedir<RunTelefono>(c, 'run')
export const arrancarRun = (c: Credenciales, id: number) => pedir<RunTelefono>(c, 'run/arrancar', { method: 'POST', body: JSON.stringify({ id }) })
export const pasarASiguiente = (c: Credenciales, id: number) => pedir<RunTelefono>(c, 'run/siguiente', { method: 'POST', body: JSON.stringify({ id }) })
export type Compra = { id: number; item: string; cantidad: string | null; nota: string | null; estado: 'pendiente' | 'comprado' | 'descartado' }
export const traerCompras = (c: Credenciales) => pedir<{ pendientes: Compra[]; comprados: Compra[] }>(c, 'compras')
export type Region = { id: string; tipo: 'side' | 'compras'; lat: number; lon: number; radio: number; titulo: string; cuerpo: string }
export const traerCerca = (c: Credenciales) => pedir<{ regiones: Region[] }>(c, 'cerca')
export const traerEstado = (c: Credenciales) => pedir<{ servidorEn: number; ultimas: Record<string, number | null> }>(c, 'estado')

// ─── Mobile 2.6: la plata y la semana ───────────────────────────────────
export type Plata = {
  mes: { mes: string; ingresos: number; gastos: number; neto: number; porCategoria: Record<string, number>; meta: number | null; avanceMeta: number | null }
  hoy: { id: number; monto: number; moneda: string; descripcion: string; categoria: string }[]
  sugeridos: { id: number; fecha: string; monto: number; moneda: string; descripcion: string }[]
  categorias: string[]
}
export const traerPlata = (c: Credenciales) => pedir<Plata>(c, 'plata')
export type DiaSemana = { fecha: string; pasos: number; km: number; suenoHoras: number | null; animo: number | null; pantallaMin: number | null; gastos: number; llamadas: number; recibidos: number; fotos: number }
export const traerSemana = (c: Credenciales) => pedir<{ dias: DiaSemana[]; promedio: { pasos: number | null; suenoHoras: number | null; animo: number | null; pantallaMin: number | null; gastos: number | null } }>(c, 'semana')

// ─── Mobile 2.8: buscar, tu gente y respirar ───────────────────────────
export type Busqueda = {
  piezas: { id: number; titulo: string; fuente: string; fecha: string | null; extracto: string }[]
  personas: { id: number; nombre: string; ultimoContacto: string | null }[]
  misiones: { id: number; titulo: string; nivel: string; estado: string }[]
  lugares: { id: number; nombre: string; lat: number; lon: number }[]
  charla: { id: number; rol: string; en: number; extracto: string }[]
}
export const buscar = (c: Credenciales, q: string) => pedir<Busqueda>(c, `buscar?q=${encodeURIComponent(q)}`)
export const traerPieza = (c: Credenciales, id: number) => pedir<{ id: number; titulo: string; fuente: string; fecha: string | null; autor: string | null; url: string | null; contenido: string; largo: number }>(c, `pieza/${id}`)
export type Ficha = { id: number; nombre: string; nivel: number | null; importancia: number | null; ultimoContacto: string | null; diasSinContacto: number | null; cadaDias: number | null; vinculo: string | null }
export const traerGente = (c: Credenciales) => pedir<{ toca: Ficha[]; importantes: Ficha[] }>(c, 'gente')
export type Ejercicio = { id: string; nombre: string; intencion: string; descripcion: string; fases: { tipo: 'inhalar' | 'retener' | 'exhalar' | 'sostener'; seg: number }[]; ciclos: number | null; minutos: number | null; segundos: number }
// El gasto de IA (Mobile 2.9): el registro y el control. Van directo (no por la cola): pausar tiene que ser ya.
export type CategoriaGasto = 'chat' | 'directo' | 'liga' | 'fondo' | 'taller'
export type ModoGasto = 'pausa' | 'normal' | 'potente'
export type CategoriaDeGasto = { id: CategoriaGasto; nombre: string; modo: ModoGasto; hasta: number | null; auto: boolean; creditosHoy: number; creditosMes: number; llamadasHoy: number }
export type LlamadaDeGasto = { en: number; uso: string; categoria: CategoriaGasto; modelo: string; motor: string; entrada: number | null; cache: number | null; salida: number | null; creditos: number | null; ms: number | null; ok: boolean }
export type Gasto = {
  en: number
  saldo: { mes: string; gastado: number; limite: number | null; queda: number | null; pct: number | null; ritmoDia: number; seAcaba: string | null; alcanza: boolean | null }
  autopausa: number | null
  hoy: { creditos: number; llamadas: number; tokens: number; cachePct: number | null }
  categorias: CategoriaDeGasto[]
  horas: { hora: string; creditos: number; llamadas: number }[]
  usos: { uso: string; categoria: CategoriaGasto; creditos: number; llamadas: number }[]
  otros: { proveedor: string; usos: number; tokens: number | null }[]
  ultimas: LlamadaDeGasto[]
}
export const traerGasto = (c: Credenciales, categoria?: CategoriaGasto | null) => pedir<Gasto>(c, `gasto?n=40${categoria ? `&categoria=${categoria}` : ''}`)
export const fijarModoGasto = (c: Credenciales, categoria: CategoriaGasto | 'todo', modo: ModoGasto, hasta?: number | null) =>
  pedir<{ categorias: CategoriaDeGasto[] }>(c, 'gasto/modo', { method: 'POST', body: JSON.stringify({ categoria, modo, hasta: hasta ?? null }) })
export const ajustesGasto = (c: Credenciales, b: { limite?: number | null; autopausa?: number | null }) =>
  pedir<{ limite: number | null; autopausa: number | null }>(c, 'gasto/ajustes', { method: 'POST', body: JSON.stringify(b) })

export const traerRespirar = (c: Credenciales) => pedir<{ ejercicios: Ejercicio[]; resumen: unknown }>(c, 'respirar')

// ─── Mobile 2.14: Calendario, Correo y Música ──────────────────────────
export type ItemAgenda = { id: string; titulo: string; fecha: string; hora: string | null; fin: string | null; lugar: string | null; detalle: string | null; capa: string; url: string | null; fondo?: boolean; tambien?: string[] }
export const traerCalendario = (c: Credenciales, desde: string, hasta: string, capas?: string[]) => pedir<{ items: ItemAgenda[]; aviso: string | null; puedeCrear: boolean }>(c, `calendario?desde=${desde}&hasta=${hasta}${capas?.length ? `&capas=${capas.join(',')}` : ''}`)
export const crearEventoRapido = (c: Credenciales, e: { titulo: string; fecha: string; hora?: string | null; duracionMin?: number; lugar?: string | null }) => pedir<{ id: string; titulo: string; url: string | null }>(c, 'calendario', { method: 'POST', body: JSON.stringify(e) })

export type FiltroCorreo = 'responder' | 'no_leidos' | 'todo'
export type CorreoFila = { id: string; de: string; asunto: string; fecha: number; leido: boolean; extracto: string; urgencia: 'alta' | 'media' | 'baja' | null; resumen: string | null; pideRespuesta: boolean }
export type Mail = { id: string; de: string; para: string; asunto: string; fecha: number; link: string; resumen: string | null; cuerpo: string; hilo: { id: string; de: string; fecha: number; texto: string }[] }
export const traerCorreo = (c: Credenciales, filtro: FiltroCorreo, q = '') => pedir<{ cuantos: { responder: number; no_leidos: number; sin_triar: number }; correos: CorreoFila[] }>(c, `correo?filtro=${filtro}${q ? `&q=${encodeURIComponent(q)}` : ''}`)
export const traerMail = (c: Credenciales, id: string) => pedir<Mail>(c, `correo/${encodeURIComponent(id)}`)
export const proponerRespuesta = (c: Credenciales, id: string, indicacion?: string) => pedir<{ texto: string }>(c, `correo/${encodeURIComponent(id)}/proponer`, { method: 'POST', body: JSON.stringify({ indicacion: indicacion || null }) })
export const guardarBorradorMail = (c: Credenciales, id: string, texto: string) => pedir<{ link: string; nota: string }>(c, `correo/${encodeURIComponent(id)}/borrador`, { method: 'POST', body: JSON.stringify({ texto }) })
export const marcarMailAtendido = (c: Credenciales, id: string, si = true) => pedir<{ ok: boolean }>(c, `correo/${encodeURIComponent(id)}/atendido`, { method: 'POST', body: JSON.stringify({ si }) })

export type Musica = {
  hoy: { en: number; artista: string; tema: string; fuente: string | null }[]
  semana: { horas: number; escuchas: number; artistas: { nombre: string; horas: number; veces: number }[]; temas: { nombre: string; artista: string; veces: number }[] }
  gusto: { desde: string; horas: number; artistas: { nombre: string; horas: number }[]; suben: { artista: string; horas: number; antes: number }[] } | null
}
export const traerMusica = (c: Credenciales) => pedir<Musica>(c, 'musica')

// ─── Mobile 2.16: el uso de la app, sus métricas y exportar a Drive ───
export type UsoApp = { aperturas: number[]; tramos: { modulo: string; desde: number; hasta: number }[] }
export const mandarUsoApp = (c: Credenciales, u: UsoApp) => pedir<{ aperturas: number; tramos: number }>(c, 'app/uso', { method: 'POST', body: JSON.stringify(u) })
export type Metricas = { hoy: { fecha: string; aperturas: number; minutos: number }; dias: { fecha: string; aperturas: number; minutos: number }[]; racha: number; mejorRacha: number; promedio: { aperturas: number; minutos: number }; modulos: { modulo: string; minutos: number; veces: number }[] }
export const traerMetricas = (c: Credenciales, dias = 30) => pedir<Metricas>(c, `app/metricas?dias=${dias}`)
export const exportarADrive = (c: Credenciales, que: 'metricas' | 'validar' | 'diario', fecha?: string) => pedir<{ archivos: { titulo: string; link: string | null }[] }>(c, 'exportar', { method: 'POST', body: JSON.stringify({ que, fecha }) })
