package expo.modules.sitiostelefono

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.view.accessibility.AccessibilityEvent
import org.json.JSONArray
import org.json.JSONObject

/**
 * Los sitios que visita (Mobile 2.17, APK 1.8.0). Un servicio de accesibilidad que solo recibe los eventos de los
 * navegadores (la lista está en res/xml/deprocast_sitios.xml) y lee una sola cosa: el texto de la barra de direcciones,
 * cuando no la tiene enfocada (si está escribiendo, no se lee nada). Cada dirección es una visita (desde–hasta); mientras
 * sigue en la misma, se estira el «hasta». Lo anotado espera en el teléfono hasta que la app lo manda.
 */
class SitiosService : AccessibilityService() {
  companion object {
    const val PREFS = "deprocast_sitios"
    const val COLA = "cola"
    const val ACTIVO = "activo"
    private const val MAXIMO = 3000
    /** Una vuelta a la misma dirección después de esto es otra visita. */
    private const val CORTE_MS = 10 * 60_000L
    /** Cada cuánto se guarda el «hasta» de la visita en curso (no en cada evento). */
    private const val GUARDAR_MS = 20_000L

    /** Paquete → nombre del navegador y los ids de su barra de direcciones. */
    private val NAVEGADORES: Map<String, Pair<String, List<String>>> = mapOf(
      "com.android.chrome" to ("Chrome" to listOf("url_bar")),
      "com.chrome.beta" to ("Chrome" to listOf("url_bar")),
      "com.chrome.dev" to ("Chrome" to listOf("url_bar")),
      "com.brave.browser" to ("Brave" to listOf("url_bar")),
      "com.microsoft.emmx" to ("Edge" to listOf("url_bar")),
      "com.vivaldi.browser" to ("Vivaldi" to listOf("url_bar")),
      "com.kiwibrowser.browser" to ("Kiwi" to listOf("url_bar")),
      "org.mozilla.firefox" to ("Firefox" to listOf("mozac_browser_toolbar_url_view", "url_bar_title")),
      "org.mozilla.firefox_beta" to ("Firefox" to listOf("mozac_browser_toolbar_url_view", "url_bar_title")),
      "org.mozilla.fenix" to ("Firefox" to listOf("mozac_browser_toolbar_url_view", "url_bar_title")),
      "org.mozilla.focus" to ("Firefox Focus" to listOf("mozac_browser_toolbar_url_view", "display_url")),
      "com.sec.android.app.sbrowser" to ("Samsung Internet" to listOf("location_bar_edit_text")),
      "com.opera.browser" to ("Opera" to listOf("url_field")),
      "com.opera.mini.native" to ("Opera Mini" to listOf("url_field")),
      "com.duckduckgo.mobile.android" to ("DuckDuckGo" to listOf("omnibarTextInput")),
    )
    private val lock = Any()

    fun cola(ctx: Context): JSONArray = synchronized(lock) {
      try { JSONArray(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(COLA, "[]")) } catch (_: Exception) { JSONArray() }
    }
    fun guardarCola(ctx: Context, a: JSONArray) = synchronized(lock) {
      ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(COLA, a.toString()).apply()
    }
    fun activo(ctx: Context): Boolean = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(ACTIVO, true)

    /** Saca de la cola las visitas que empezaron hasta ese instante (ya llegaron al servidor). */
    fun soltar(ctx: Context, hasta: Double): Int = synchronized(lock) {
      val c = cola(ctx)
      val queda = JSONArray()
      for (i in 0 until c.length()) { val x = c.optJSONObject(i) ?: continue; if (x.optDouble("desde") > hasta) queda.put(x) }
      guardarCola(ctx, queda)
      c.length() - queda.length()
    }
  }

  /** La visita en curso: se guarda al cambiar de dirección o cada GUARDAR_MS. */
  private var actual: JSONObject? = null
  private var guardadoEn = 0L
  private var leidoEn = 0L

  override fun onAccessibilityEvent(e: AccessibilityEvent?) {
    val ev = e ?: return
    try {
      val paquete = ev.packageName?.toString() ?: return
      val nav = NAVEGADORES[paquete] ?: return
      if (!activo(this)) return
      val ahora = System.currentTimeMillis()
      // Los cambios de contenido llegan de a muchos (al bajar por la página): uno por segundo alcanza.
      if (ev.eventType == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED && ahora - leidoEn < 1000) return
      leidoEn = ahora
      val raiz = rootInActiveWindow ?: return
      if (raiz.packageName?.toString() != paquete) return
      var texto: String? = null
      for (id in nav.second) {
        val n = raiz.findAccessibilityNodeInfosByViewId("$paquete:id/$id")?.firstOrNull() ?: continue
        if (n.isFocused) return // está escribiendo en la barra: eso no se lee
        texto = n.text?.toString()?.trim()
        if (!texto.isNullOrEmpty()) break
      }
      val t = texto ?: return
      if (t.isEmpty() || t.contains(' ') || !t.contains('.') || t.length > 2000) return
      anotar(t, nav.first, ahora)
    } catch (_: Exception) { /* un evento raro no tumba el servicio */ }
  }

  private fun anotar(url: String, navegador: String, ahora: Long) {
    val a = actual
    if (a != null && a.optString("url") == url && ahora - a.optDouble("hasta").toLong() < CORTE_MS) {
      a.put("hasta", ahora.toDouble())
      if (ahora - guardadoEn >= GUARDAR_MS) guardar()
      return
    }
    if (a != null) guardar()
    actual = JSONObject().put("url", url).put("navegador", navegador).put("desde", ahora.toDouble()).put("hasta", ahora.toDouble())
    guardar()
  }

  /** La visita en curso a la cola: si ya estaba (misma dirección y comienzo), se reemplaza; si no, va al final. */
  private fun guardar() {
    val a = actual ?: return
    guardadoEn = System.currentTimeMillis()
    synchronized(lock) {
      val c = cola(this)
      val ultimo = if (c.length() > 0) c.optJSONObject(c.length() - 1) else null
      if (ultimo != null && ultimo.optString("url") == a.optString("url") && ultimo.optDouble("desde") == a.optDouble("desde")) c.put(c.length() - 1, JSONObject(a.toString()))
      else c.put(JSONObject(a.toString()))
      val recortada = if (c.length() > MAXIMO) JSONArray().also { r -> for (i in c.length() - MAXIMO until c.length()) r.put(c.get(i)) } else c
      guardarCola(this, recortada)
    }
  }

  override fun onInterrupt() { guardar() }
  override fun onUnbind(intent: android.content.Intent?): Boolean { guardar(); return super.onUnbind(intent) }
}
