/**
 * Fotos y videos desde Hoy (Mobile 1.2), y lo que se comparte desde otras apps (1.3). Elegís de la galería (varios a la vez) o sacás con la cámara; cada uno se copia
 * a la carpeta de documentos de la app (la de caché la borra el sistema) y queda en la cola en disco con su nota, la
 * hora y el último lugar conocido. Sale con la sincronización de la app, con su clave (un reintento no lo duplica); sin
 * red, espera. Lo que hace Deprocast con cada uno (leerlo, anotarlo, transcribir el video) aparece en Hoy.
 */
import * as ImagePicker from 'expo-image-picker'
import * as DocumentPicker from 'expo-document-picker'
import { Directory, File, Paths } from 'expo-file-system'
import { archivosEnCola, encolarArchivo, fallaArchivo, sacarArchivo } from './almacen'
import { shareAsync } from 'expo-sharing'
import { cabeceraDe, ErrorApi, subirArchivo, urlAdjunto, type Credenciales } from './api'
import { alSincronizar, sincronizar } from './sincronizar'
import { claveNueva } from './logica/sincro'
import { nombreYTipo, queHacer } from './logica/archivos'
import { ultimoPunto } from './recorrido'
import { ajustesCaptura, energiaYRed } from './captura'
import { capta } from './logica/captura'

function carpeta(): Directory {
  const d = new Directory(Paths.document, 'archivos')
  if (!d.exists) d.create()
  return d
}

/** De dónde sale lo adjunto (Mobile 2.18): la galería, la cámara (foto o video), un documento o un audio del teléfono. */
export type Origen = 'galeria' | 'foto' | 'video' | 'documento' | 'audio'

/**
 * Abre la galería, la cámara o los archivos del teléfono y deja en la cola lo elegido. nota: lo que había escrito (va
 * con el archivo). Devuelve cuántos quedaron en la cola, o un aviso si no hay permiso.
 */
export async function elegirArchivos(c: Credenciales, o: { de: Origen; nota?: string | null }): Promise<{ encolados: number; aviso: string | null }> {
  type Elegido = { uri: string; fileName?: string | null; mimeType?: string | null; type?: string | null; duration?: number | null }
  let elegidos: Elegido[] = []
  if (o.de === 'documento' || o.de === 'audio') {
    const r = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true, type: o.de === 'audio' ? 'audio/*' : '*/*' })
    if (r.canceled || !r.assets?.length) return { encolados: 0, aviso: null }
    elegidos = r.assets.map((a) => ({ uri: a.uri, fileName: a.name, mimeType: a.mimeType ?? null, type: 'file' }))
  } else {
    const camara = o.de !== 'galeria'
    const permiso = camara ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permiso.granted) return { encolados: 0, aviso: camara ? 'Sin permiso de cámara.' : 'Sin permiso a tus fotos.' }
    const opciones: ImagePicker.ImagePickerOptions = { mediaTypes: o.de === 'foto' ? ['images'] : o.de === 'video' ? ['videos'] : ['images', 'videos'], quality: 0.85, videoMaxDuration: 600, exif: false }
    const r = camara ? await ImagePicker.launchCameraAsync(opciones) : await ImagePicker.launchImageLibraryAsync({ ...opciones, allowsMultipleSelection: true, selectionLimit: 20 })
    if (r.canceled || !r.assets?.length) return { encolados: 0, aviso: null }
    elegidos = r.assets
  }
  const r = { assets: elegidos }
  const conLugar = capta(await ajustesCaptura(), 'ubicacion')
  const p = conLugar ? ultimoPunto() : null
  const lugar = p && Date.now() - p.en < 15 * 60_000 ? { lat: p.lat, lon: p.lon } : { lat: null, lon: null }
  let n = 0
  for (const a of r.assets) {
    const { nombre, tipo } = nombreYTipo({ uri: a.uri, fileName: a.fileName, mimeType: a.mimeType, type: a.type, duration: a.duration })
    const id = claveNueva()
    // Una copia propia: la que da la galería o la cámara puede desaparecer antes de subir.
    const destino = new File(carpeta(), `${id}-${nombre}`)
    try { new File(a.uri).copy(destino) } catch { continue }
    await encolarArchivo({ id, uri: destino.uri, nombre, tipo, nota: o.nota?.trim() || null, en: Date.now(), ...lugar })
    n++
  }
  if (n) void sincronizar(c)
  return { encolados: n, aviso: n < r.assets.length ? `${r.assets.length - n} no se pudieron copiar.` : null }
}

/**
 * Lo que llegó por «Compartir → Deprocast» (Mobile 1.3): fotos, videos, audios o documentos. Se copian (la copia que deja
 * el sistema está en la caché y se borra) y quedan en la misma cola que lo de 📎, con la nota.
 */
export async function encolarCompartidos(c: Credenciales, archivos: { uri: string; nombre: string | null; mime: string | null }[], nota: string | null): Promise<number> {
  const conLugar = capta(await ajustesCaptura(), 'ubicacion')
  const p = conLugar ? ultimoPunto() : null
  const lugar = p && Date.now() - p.en < 15 * 60_000 ? { lat: p.lat, lon: p.lon } : { lat: null, lon: null }
  let n = 0
  for (const a of archivos) {
    const { nombre, tipo } = nombreYTipo({ uri: a.uri, fileName: a.nombre, mimeType: a.mime, type: 'file' })
    const id = claveNueva()
    const destino = new File(carpeta(), `${id}-${nombre}`)
    try { new File(a.uri).copy(destino) } catch { continue }
    await encolarArchivo({ id, uri: destino.uri, nombre, tipo, nota: nota?.trim() || null, en: Date.now(), ...lugar })
    n++
  }
  if (n) void sincronizar(c)
  return n
}

/**
 * Sube lo que espera (de a uno, en orden). Lo subido sale de la cola y su copia se borra. Las fotos que tomó sola la
 * galería (Mobile 2.1) esperan a una wifi: no gastan datos.
 */
export async function subirArchivos(c: Credenciales) {
  const conWifi = (await energiaYRed()).tipo === 'WIFI'
  for (const a of await archivosEnCola()) {
    if (a.auto && !conWifi) continue
    try {
      await subirArchivo(c, a.uri, { id: a.id, nombre: a.nombre, tipo: a.tipo, nota: a.nota, en: a.en, lat: a.lat, lon: a.lon, auto: !!a.auto })
      await sacarArchivo(a.id)
      try { new File(a.uri).delete() } catch { /* ya no estaba */ }
    } catch (e) {
      const status = e instanceof ErrorApi ? e.status : null
      const accion = queHacer(status, a.intentos)
      if (accion === 'descartar') { await sacarArchivo(a.id); try { new File(a.uri).delete() } catch { /* ya no estaba */ } }
      else await fallaArchivo(a.id, e instanceof Error ? e.message : String(e))
      if (status == null) return // sin red: el resto espera a la próxima
    }
  }
}

let registrado = false
export function registrarArchivos() {
  if (registrado) return
  registrado = true
  alSincronizar(subirArchivos)
}

/** Baja un adjunto a la caché (con el token) y lo ofrece para abrir con otra app (un PDF, una presentación…). */
export async function abrirAdjunto(c: Credenciales, archivo: string, nombre: string) {
  const limpio = (nombre || archivo).replace(/[^\w.\- ]+/g, '_').slice(-80) || 'adjunto'
  const ext = /\.[a-z0-9]+$/i.exec(archivo)?.[0] ?? ''
  const destino = new File(Paths.cache, /\.[a-z0-9]+$/i.test(limpio) ? limpio : limpio + ext)
  const f = await File.downloadFileAsync(urlAdjunto(c, archivo), destino, { headers: cabeceraDe(c), idempotent: true })
  await shareAsync(f.uri, { dialogTitle: nombre })
}
