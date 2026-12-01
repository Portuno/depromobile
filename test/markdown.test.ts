import { test } from 'node:test'
import assert from 'node:assert/strict'

const md: any = await import('../src/logica/markdown.ts')

test('Mobile 2.12 · Markdown: negrita, cursiva, código, tachado y links, anidados', () => {
  assert.deepEqual(md.tramosDe('hola **mundo** y *vos*'), [{ texto: 'hola ' }, { texto: 'mundo', negrita: true }, { texto: ' y ' }, { texto: 'vos', cursiva: true }])
  assert.deepEqual(md.tramosDe('usá `npm test`'), [{ texto: 'usá ' }, { texto: 'npm test', codigo: true }])
  assert.deepEqual(md.tramosDe('**mirá [esto](https://a.com/x)**'), [{ texto: 'mirá ', negrita: true }, { texto: 'esto', negrita: true, link: 'https://a.com/x' }])
  assert.deepEqual(md.tramosDe('ver https://b.org/p.'), [{ texto: 'ver ' }, { texto: 'https://b.org/p', link: 'https://b.org/p' }, { texto: '.' }])
  assert.deepEqual(md.tramosDe('~~no~~'), [{ texto: 'no', tachado: true }])
  // Guiones bajos adentro de palabras y asteriscos sueltos no son formato.
  assert.deepEqual(md.tramosDe('archivo_de_texto y 3 * 4 = 12'), [{ texto: 'archivo_de_texto y 3 * 4 = 12' }])
  // Los links a otras cosas que no son web quedan como texto.
  assert.deepEqual(md.tramosDe('[x](/adjuntos/a.pdf)'), [{ texto: '[x](/adjuntos/a.pdf)' }])
})

test('Mobile 2.12 · Markdown: títulos, listas (con tareas y números), citas, código, línea y párrafos', () => {
  const bs = md.bloquesDe('# Plan\n\nPrimero esto\ny esto.\n\n- uno\n- [x] dos\n  sigue dos\n  - adentro\n\n1. a\n2) b\n\n> dijo\n> algo\n\n```\nconst x = 1\n```\n---\nfin')
  assert.deepEqual(bs.map((b: any) => b.tipo), ['titulo', 'parrafo', 'lista', 'lista', 'cita', 'codigo', 'linea', 'parrafo'])
  assert.equal(bs[0].nivel, 1)
  assert.equal(bs[1].tramos[0].texto, 'Primero esto\ny esto.')
  assert.deepEqual(bs[2].items.map((x: any) => [x.marca, x.nivel, x.hecho, x.tramos.map((t: any) => t.texto).join('')]), [['•', 0, null, 'uno'], ['•', 0, true, 'dos\nsigue dos'], ['•', 1, null, 'adentro']])
  assert.deepEqual(bs[3].items.map((x: any) => x.marca), ['1.', '2.'])
  assert.equal(bs[4].tramos[0].texto, 'dijo\nalgo')
  assert.equal(bs[5].texto, 'const x = 1')
})

test('Mobile 2.12 · Markdown: tablas', () => {
  const [t] = md.bloquesDe('| Qué | Cuánto |\n|---|:--:|\n| **pan** | 2 |\n| leche | 1 |')
  assert.equal(t.tipo, 'tabla')
  assert.deepEqual(t.cabeza.map((c: any) => c[0].texto), ['Qué', 'Cuánto'])
  assert.deepEqual(t.filas.map((f: any) => f.map((c: any) => c[0].texto)), [['pan', '2'], ['leche', '1']])
  assert.equal(t.filas[0][0][0].negrita, true)
  // Una línea con | que no tiene separador abajo es texto.
  assert.equal(md.bloquesDe('a | b')[0].tipo, 'parrafo')
})

test('Mobile 2.12 · lo que se toca aparte: borrador de Gmail, documentos de Drive y las fuentes', () => {
  const bs = md.bloquesDe('Listo, quedó en [Borradores](https://mail.google.com/mail/u/0/#drafts?compose=abc). El plan: https://docs.google.com/document/d/1/edit\n\nFuentes: [uno](https://www.elpais.com/a) y https://bbc.co.uk/b')
  const { fichas, fuentes } = md.extrasDe(bs)
  assert.deepEqual(fichas.map((f: any) => f.tipo), ['borrador', 'documento'])
  assert.deepEqual(fuentes.map((f: any) => f.sitio), ['elpais.com', 'bbc.co.uk'])
  // Un solo link a otra página no es una investigación: queda en el texto.
  assert.deepEqual(md.extrasDe(md.bloquesDe('mirá https://a.com')).fuentes, [])
})
