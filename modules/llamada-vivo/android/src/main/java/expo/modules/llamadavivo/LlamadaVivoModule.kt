package expo.modules.llamadavivo

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.NoiseSuppressor
import android.os.Build
import android.util.Base64
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import kotlin.math.log10
import kotlin.math.sqrt

/**
 * La llamada en tiempo real (Fragua #457, APK 1.11). Una sola sesión de audio, como una llamada de verdad:
 * - el micrófono en modo comunicación (VOICE_COMMUNICATION) con cancelación de eco y de ruido: el agente no se escucha a
 *   sí mismo por el parlante, y él puede hablarle encima;
 * - cada 100 ms, un pedazo de PCM 16 bits a 16 kHz (en base64) y su nivel: el evento «audio»;
 * - lo que llega del agente (PCM 16 bits a 24 kHz) se escribe en un AudioTrack en streaming, en su propio hilo; vaciar()
 *   lo corta en seco (cuando él interrumpe);
 * - el evento «salida» dice cuándo el agente empieza y termina de sonar;
 * - sale por los auriculares si hay (cable o Bluetooth); si no, por el parlante (en modo comunicación Android elige el
 *   auricular de la oreja: así era que no se oía).
 */
class LlamadaVivoModule : Module() {
  private val contexto: Context? get() = appContext.reactContext
  private var grabador: AudioRecord? = null
  private var parlante: AudioTrack? = null
  private var eco: AcousticEchoCanceler? = null
  private var ruido: NoiseSuppressor? = null
  private val cola = LinkedBlockingQueue<ByteArray>()
  @Volatile private var activo = false
  @Volatile private var micCallado = false
  private var modoAntes = AudioManager.MODE_NORMAL
  private var parlanteAntes = false

  private fun audio(): AudioManager? = contexto?.getSystemService(Context.AUDIO_SERVICE) as? AudioManager

  /** Auriculares (cable o Bluetooth) si hay; si no, el parlante. Devuelve por dónde sale. */
  private fun rutear(am: AudioManager): String {
    val tipos = listOf(AudioDeviceInfo.TYPE_BLUETOOTH_SCO, 26 /* BLE_HEADSET */, AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_USB_HEADSET)
    if (Build.VERSION.SDK_INT >= 31) {
      val disponibles = am.availableCommunicationDevices
      val elegido = tipos.firstNotNullOfOrNull { t -> disponibles.firstOrNull { it.type == t } }
        ?: disponibles.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER }
      if (elegido != null) am.setCommunicationDevice(elegido)
      return if (elegido?.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) "parlante" else "auriculares"
    }
    val conAuris = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS).any { it.type in tipos }
    @Suppress("DEPRECATION")
    am.isSpeakerphoneOn = !conAuris
    return if (conAuris) "auriculares" else "parlante"
  }

  @SuppressLint("MissingPermission")
  private fun empezar(entradaHz: Int, salidaHz: Int): Map<String, Any> {
    terminar()
    val am = audio() ?: throw IllegalStateException("Sin servicio de audio")
    modoAntes = am.mode
    @Suppress("DEPRECATION")
    parlanteAntes = am.isSpeakerphoneOn
    am.mode = AudioManager.MODE_IN_COMMUNICATION
    val salida = rutear(am)

    val minIn = AudioRecord.getMinBufferSize(entradaHz, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
    val rec = AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION, entradaHz, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(minIn, entradaHz / 5 * 2))
    if (rec.state != AudioRecord.STATE_INITIALIZED) { rec.release(); throw IllegalStateException("No pude abrir el micrófono") }
    var conEco = false
    if (AcousticEchoCanceler.isAvailable()) eco = AcousticEchoCanceler.create(rec.audioSessionId)?.also { it.enabled = true; conEco = true }
    if (NoiseSuppressor.isAvailable()) ruido = NoiseSuppressor.create(rec.audioSessionId)?.also { it.enabled = true }

    val minOut = AudioTrack.getMinBufferSize(salidaHz, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)
    val track = AudioTrack.Builder()
      .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
      .setAudioFormat(AudioFormat.Builder().setSampleRate(salidaHz).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
      .setTransferMode(AudioTrack.MODE_STREAM)
      .setBufferSizeInBytes(maxOf(minOut, salidaHz / 5 * 2))
      .build()

    grabador = rec
    parlante = track
    cola.clear()
    activo = true
    micCallado = false
    rec.startRecording()
    track.play()

    // El micrófono: pedazos de 100 ms.
    Thread {
      val n = entradaHz / 10
      val buf = ShortArray(n)
      val bytes = ByteArray(n * 2)
      while (activo) {
        val leidos = rec.read(buf, 0, n)
        if (leidos <= 0) continue
        var suma = 0.0
        for (i in 0 until leidos) {
          val v = if (micCallado) 0 else buf[i].toInt()
          suma += (v * v).toDouble()
          bytes[i * 2] = (v and 0xff).toByte()
          bytes[i * 2 + 1] = ((v shr 8) and 0xff).toByte()
        }
        val rms = sqrt(suma / leidos) / 32768.0
        val db = if (rms > 0) 20 * log10(rms) else -160.0
        try { sendEvent("audio", mapOf("data" to Base64.encodeToString(bytes, 0, leidos * 2, Base64.NO_WRAP), "db" to db)) } catch (_: Exception) { }
      }
    }.apply { name = "llamada-mic"; start() }

    // El parlante: escribe lo que llega, y avisa cuándo empieza y termina de sonar.
    Thread {
      var sonando = false
      var ultimo = 0L
      while (activo) {
        val pedazo = cola.poll(50, TimeUnit.MILLISECONDS)
        if (pedazo != null) {
          if (!sonando) { sonando = true; try { sendEvent("salida", mapOf("hablando" to true)) } catch (_: Exception) { } }
          parlante?.write(pedazo, 0, pedazo.size)
          ultimo = System.currentTimeMillis()
        } else if (sonando && System.currentTimeMillis() - ultimo > 350) {
          sonando = false
          try { sendEvent("salida", mapOf("hablando" to false)) } catch (_: Exception) { }
        }
      }
    }.apply { name = "llamada-parlante"; start() }

    return mapOf("eco" to conEco, "salida" to salida)
  }

  private fun vaciar() {
    cola.clear()
    parlante?.let { try { it.pause(); it.flush(); it.play() } catch (_: Exception) { } }
  }

  private fun terminar() {
    activo = false
    cola.clear()
    try { grabador?.stop() } catch (_: Exception) { }
    grabador?.release(); grabador = null
    try { parlante?.stop() } catch (_: Exception) { }
    parlante?.release(); parlante = null
    eco?.release(); eco = null
    ruido?.release(); ruido = null
    audio()?.let { am ->
      try {
        if (Build.VERSION.SDK_INT >= 31) am.clearCommunicationDevice()
        @Suppress("DEPRECATION")
        am.isSpeakerphoneOn = parlanteAntes
        am.mode = modoAntes
      } catch (_: Exception) { }
    }
  }

  override fun definition() = ModuleDefinition {
    Name("LlamadaVivo")
    Events("audio", "salida")

    // { eco: true, salida: "parlante" | "auriculares" }
    AsyncFunction("empezar") { entradaHz: Int, salidaHz: Int -> empezar(entradaHz, salidaHz) }
    // Un pedazo de PCM 16 bits (base64) del agente, a la cola del parlante.
    Function("reproducir") { b64: String -> if (activo) cola.offer(Base64.decode(b64, Base64.NO_WRAP)) }
    // Él interrumpió: lo que quedaba por sonar se corta.
    Function("vaciar") { vaciar() }
    // Silenciar su micrófono (manda ceros: la llamada no se corta).
    Function("callarMic") { si: Boolean -> micCallado = si }
    AsyncFunction("terminar") { terminar() }
    OnDestroy { terminar() }
  }
}
