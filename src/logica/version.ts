/** Versiones del APK: si la publicada (apk.json del repo) es más nueva que la instalada, hay que instalar el APK. */
export type ApkPublicado = { version: string; versionCode?: number; url: string }

/** a > b comparando por partes numéricas (1.10.0 > 1.9.2). */
export function esMasNueva(a: string, b: string): boolean {
  const pa = a.split('.').map((x) => parseInt(x, 10) || 0), pb = b.split('.').map((x) => parseInt(x, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d > 0
  }
  return false
}

/** El APK publicado si es más nuevo que el instalado y trae un link que se puede abrir. */
export function apkParaInstalar(publicado: unknown, instalada: string | null | undefined): ApkPublicado | null {
  const p = publicado as Partial<ApkPublicado> | null
  if (!p || typeof p.version !== 'string' || typeof p.url !== 'string' || !/^https:\/\//.test(p.url)) return null
  if (!instalada) return null
  return esMasNueva(p.version, instalada) ? { version: p.version, versionCode: p.versionCode, url: p.url } : null
}
