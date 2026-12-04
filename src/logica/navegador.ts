/**
 * El navegador de adentro (Fragua #385, APK 1.9.0): qué link se abre en la app y cuál afuera, y qué hacer con lo que se
 * escribe en la barra de direcciones.
 */
export type Destino = 'adentro' | 'afuera'

/** Lo que el WebView no puede (o no debe) hacer: el login de Google, pagos, las apps de Google y las descargas. */
const AFUERA_HOST = [
  /^accounts\.google\.com$/, /^pay\.google\.com$/, /^(www\.)?paypal\.com$/, /^checkout\.stripe\.com$/,
  /^(docs|drive|mail|calendar|meet|maps)\.google\.com$/, /^play\.google\.com$/,
]
const DESCARGA = /\.(pdf|apk|zip|rar|7z|docx?|xlsx?|pptx?|odt|ods|csv|epub|dmg|exe|ics)$/i

export function destinoDe(url: string): Destino {
  let u: URL
  try { u = new URL(url) } catch { return 'afuera' }
  if (u.protocol === 'about:' || u.protocol === 'data:' || u.protocol === 'blob:') return 'adentro'
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return 'afuera' // mailto, tel, intent, market, whatsapp…
  const host = u.hostname.toLowerCase()
  if (AFUERA_HOST.some((r) => r.test(host))) return 'afuera'
  if ((host === 'www.google.com' || host === 'google.com') && u.pathname.startsWith('/maps')) return 'afuera'
  if (DESCARGA.test(u.pathname)) return 'afuera'
  return 'adentro'
}

/** Lo escrito en la barra: una dirección (con o sin https://) o, si no parece una, una búsqueda. */
export function direccionDe(texto: string): string | null {
  const x = texto.trim()
  if (!x) return null
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(x)) return x
  if (!/\s/.test(x) && /^[^\s/]+\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(x)) return `https://${x}`
  return `https://duckduckgo.com/?q=${encodeURIComponent(x)}`
}

/** La dirección corta para mostrar: el sitio y el camino, sin https:// ni www. */
export function corta(url: string): string {
  try { const u = new URL(url); return `${u.hostname.replace(/^www\./, '')}${u.pathname === '/' ? '' : u.pathname}` } catch { return url }
}
