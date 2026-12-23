/**
 * Compartir directo: declara a Deprocast como destino de la hoja de compartir de Android. Escribe
 * res/xml/compartir_directo.xml (qué tipos recibe) y lo engancha en MainActivity. El destino en sí lo publica la app
 * al abrir (modules/compartir-directo), con la misma categoría.
 */
const fs = require('node:fs')
const path = require('node:path')
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins')

const ARCHIVO = 'compartir_directo'
const META = 'android.app.shortcuts'

const xml = (paquete, tipos) => `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
  <share-target android:targetClass="${paquete}.MainActivity">
${tipos.map((t) => `    <data android:mimeType="${t}" />`).join('\n')}
    <category android:name="${paquete}.category.COMPARTIR" />
  </share-target>
</shortcuts>
`

module.exports = function conCompartirDirecto(config, { tipos }) {
  const paquete = config.android?.package
  if (!paquete) throw new Error('compartir-directo: falta android.package en app.json')
  config = withAndroidManifest(config, (c) => {
    const actividad = AndroidConfig.Manifest.getMainActivityOrThrow(c.modResults)
    actividad['meta-data'] = [
      ...(actividad['meta-data'] ?? []).filter((m) => m.$['android:name'] !== META),
      { $: { 'android:name': META, 'android:resource': `@xml/${ARCHIVO}` } },
    ]
    return c
  })
  return withDangerousMod(config, ['android', (c) => {
    const dir = path.join(c.modRequest.platformProjectRoot, 'app/src/main/res/xml')
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, `${ARCHIVO}.xml`), xml(paquete, tipos))
    return c
  }])
}
