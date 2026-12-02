/**
 * Exportar a tu Drive (Mobile 2.16): métricas, Validar (lo cribado y lo que falta) o el Diario de un día van a tu carpeta
 * Mastropiero de Google Drive, no al «compartir» del teléfono. Al terminar, un aviso con «Abrir en Drive».
 */
import { Alert, Linking } from 'react-native'
import { exportarADrive, type Credenciales } from './api'

export async function exportarYAvisar(c: Credenciales, que: 'metricas' | 'validar' | 'diario', fecha?: string): Promise<boolean> {
  try {
    const r = await exportarADrive(c, que, fecha)
    const link = r.archivos.find((a) => a.link)?.link
    Alert.alert('En tu Drive', r.archivos.map((a) => a.titulo).join('\n'), [
      ...(link ? [{ text: 'Abrir en Drive', onPress: () => void Linking.openURL(link).catch(() => {}) }] : []),
      { text: 'Listo' },
    ])
    return true
  } catch (e) {
    Alert.alert('No pude exportar', e instanceof Error ? e.message : String(e))
    return false
  }
}
