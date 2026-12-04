import { test } from 'node:test'
import assert from 'node:assert/strict'
import { corta, destinoDe, direccionDe } from '../src/logica/navegador.ts'

test('Fragua #385 · lo que se abre adentro y lo que va al navegador del sistema', () => {
  assert.equal(destinoDe('https://elpais.com/nota'), 'adentro')
  assert.equal(destinoDe('https://www.youtube.com/watch?v=x'), 'adentro')
  assert.equal(destinoDe('https://accounts.google.com/o/oauth2'), 'afuera')
  assert.equal(destinoDe('https://docs.google.com/document/d/1'), 'afuera')
  assert.equal(destinoDe('https://www.google.com/maps/dir/?api=1'), 'afuera')
  assert.equal(destinoDe('https://x.org/informe.pdf'), 'afuera')
  assert.equal(destinoDe('mailto:a@b.c'), 'afuera')
  assert.equal(destinoDe('intent://scan/#Intent;scheme=zxing;end'), 'afuera')
  assert.equal(destinoDe('about:blank'), 'adentro')
})

test('Fragua #385 · la barra de direcciones', () => {
  assert.equal(direccionDe('elpais.com'), 'https://elpais.com')
  assert.equal(direccionDe('http://localhost:3000/x'), 'http://localhost:3000/x')
  assert.equal(direccionDe('clima en valencia'), 'https://duckduckgo.com/?q=clima%20en%20valencia')
  assert.equal(direccionDe('  '), null)
  assert.equal(corta('https://www.elpais.com/'), 'elpais.com')
  assert.equal(corta('https://elpais.com/a/b?c=1'), 'elpais.com/a/b')
})
