/**
 * Buscar actualización (Mobile 2.1): las OTA no siempre se aplicaban solas (Android cierra la app antes de que termine de
 * bajar). Desde el Menú se busca, se baja y se reinicia en un toque; si falla, se dice por qué.
 * Mobile 2.20: las OTA solo llegan al APK de su versión; si hay un APK más nuevo (apk.json del repo), se baja ese.
 */
import * as Updates from 'expo-updates'
import { Linking } from 'react-native'
import { apkParaInstalar, type ApkPublicado } from './logica/version'

const APK_JSON = 'https://raw.githubusercontent.com/Portuno/depromobile/main/apk.json'

/** La versión que corre: la del APK y, si hay, la de la OTA aplicada encima. */
export function versionActual(): string {
  const base = Updates.runtimeVersion ?? '?'
  if (!Updates.isEnabled) return `${base} · sin actualizaciones`
  return Updates.isEmbeddedLaunch ? `${base} · del APK` : `${base} · OTA ${Updates.createdAt ? Updates.createdAt.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : ''}`.trim()
}

/** El APK publicado si es más nuevo que el instalado (null si no, o sin conexión). */
export async function apkNuevo(): Promise<ApkPublicado | null> {
  try {
    const r = await fetch(`${APK_JSON}?t=${Date.now()}`)
    if (!r.ok) return null
    return apkParaInstalar(await r.json(), Updates.runtimeVersion)
  } catch {
    return null
  }
}

/** Busca, baja y reinicia; si lo nuevo es un APK, abre su descarga. Devuelve qué pasó (si reinicia, no vuelve). */
export async function buscarActualizacion(): Promise<string> {
  const apk = await apkNuevo()
  if (apk) {
    await Linking.openURL(apk.url).catch(() => {})
    return `APK ${apk.version} nuevo: instalalo encima (las novedades vienen en ese)`
  }
  if (!Updates.isEnabled) return 'Esta instalación no recibe actualizaciones (es de desarrollo).'
  try {
    const r = await Updates.checkForUpdateAsync()
    if (!r.isAvailable) return 'Ya tenés la última.'
    await Updates.fetchUpdateAsync()
    await Updates.reloadAsync()
    return 'Actualizando…'
  } catch (e) {
    return `No pude actualizar: ${e instanceof Error ? e.message : String(e)}`
  }
}
