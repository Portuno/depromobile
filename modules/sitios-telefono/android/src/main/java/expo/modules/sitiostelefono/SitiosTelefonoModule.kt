package expo.modules.sitiostelefono

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

/** El lado de la app de los sitios (Mobile 2.17): el permiso (el servicio de accesibilidad), prenderlo o no y la cola. */
class SitiosTelefonoModule : Module() {
  private val contexto: Context?
    get() = appContext.reactContext

  override fun definition() = ModuleDefinition {
    Name("SitiosTelefono")

    Function("tienePermiso") {
      val ctx = contexto ?: return@Function false
      val habilitados = Settings.Secure.getString(ctx.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: ""
      val yo = ComponentName(ctx, SitiosService::class.java)
      habilitados.split(":").any { it.equals(yo.flattenToString(), true) || it.equals(yo.flattenToShortString(), true) }
    }

    Function("abrirPermiso") {
      val ctx = contexto ?: return@Function false
      try { ctx.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true } catch (_: Exception) { false }
    }

    // Android 13+ bloquea la accesibilidad de las apps instaladas fuera de la tienda hasta «Permitir ajustes restringidos»
    // (en la info de la app, menú ⋮).
    Function("abrirInfoApp") {
      val ctx = contexto ?: return@Function false
      try { ctx.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${ctx.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true } catch (_: Exception) { false }
    }

    Function("fijarActivo") { si: Boolean ->
      val ctx = contexto ?: return@Function false
      ctx.getSharedPreferences(SitiosService.PREFS, Context.MODE_PRIVATE).edit().putBoolean(SitiosService.ACTIVO, si).apply()
      true
    }

    // Lo que espera ser mandado (sin sacarlo: se saca con soltar, cuando el servidor lo recibió).
    Function("pendientes") {
      val ctx = contexto ?: return@Function emptyList<Map<String, Any?>>()
      val c = SitiosService.cola(ctx)
      (0 until c.length()).mapNotNull { i -> c.optJSONObject(i)?.let { x: JSONObject -> mapOf("url" to x.optString("url"), "navegador" to x.optString("navegador"), "desde" to x.optDouble("desde"), "hasta" to x.optDouble("hasta")) } }
    }

    Function("soltar") { hasta: Double ->
      val ctx = contexto ?: return@Function 0
      SitiosService.soltar(ctx, hasta)
    }
  }
}
