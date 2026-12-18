/** Contestar en voz (Mobile 1.1): el texto como se dice, sin nada de React Native (se prueba desde el repo). */

/** Lo que se lee en voz alta: sin marcas de Markdown, sin links ni citas al corpus. */
export function paraDecir(texto: string, citas = false): string {
  return texto
    // Fragua #458: el agente que lee las citas dice «pieza 12»; si no, se saltean.
    .replace(/\[#(\d+(?:,\s*#\d+)*)\]/g, (_, ns: string) => (citas ? ` (pieza ${ns.replace(/#/g, '')})` : ''))
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_`#>]+/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 3000)
}
