import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apkParaInstalar, esMasNueva } from '../src/logica/version.ts'

test('esMasNueva compara por partes numéricas', () => {
  assert.equal(esMasNueva('1.8.0', '1.7.0'), true)
  assert.equal(esMasNueva('1.10.0', '1.9.2'), true)
  assert.equal(esMasNueva('1.8.0', '1.8.0'), false)
  assert.equal(esMasNueva('1.7.9', '1.8'), false)
})

test('apkParaInstalar solo si el publicado es más nuevo y el link es https', () => {
  const p = { version: '1.8.0', versionCode: 14, url: 'https://expo.dev/a.apk' }
  assert.deepEqual(apkParaInstalar(p, '1.7.0'), p)
  assert.equal(apkParaInstalar(p, '1.8.0'), null)
  assert.equal(apkParaInstalar({ ...p, url: 'http://x' }, '1.7.0'), null)
  assert.equal(apkParaInstalar(null, '1.7.0'), null)
  assert.equal(apkParaInstalar(p, null), null)
})
