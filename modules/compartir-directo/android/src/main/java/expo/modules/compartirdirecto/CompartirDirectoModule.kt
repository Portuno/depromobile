package expo.modules.compartirdirecto

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Publica «Deprocast» como destino directo de la hoja de compartir (la categoría es la de plugins/compartir-directo.js). */
class CompartirDirectoModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("CompartirDirecto")

    Function("publicar") {
      val ctx = appContext.reactContext ?: return@Function false
      try {
        ShortcutManagerCompat.pushDynamicShortcut(ctx, destino(ctx))
      } catch (_: Exception) {
        false
      }
    }

    Function("usado") {
      appContext.reactContext?.let {
        try { ShortcutManagerCompat.reportShortcutUsed(it, ID) } catch (_: Exception) { }
      }
      Unit
    }
  }

  private fun destino(ctx: Context): ShortcutInfoCompat {
    // Tocado desde el icono de la app (mantener apretado), abre Hoy; desde compartir, Android manda lo compartido.
    val abrir = Intent(Intent.ACTION_VIEW, Uri.parse("deprocast://hoy")).setPackage(ctx.packageName)
    return ShortcutInfoCompat.Builder(ctx, ID)
      .setShortLabel("Deprocast")
      .setLongLabel("Guardar en Deprocast")
      .setIcon(IconCompat.createWithResource(ctx, ctx.applicationInfo.icon))
      .setCategories(setOf("${ctx.packageName}.category.COMPARTIR"))
      .setLongLived(true)
      .setRank(0)
      .setIntent(abrir)
      .build()
  }

  private companion object {
    const val ID = "compartir-deprocast"
  }
}
