import { test } from 'node:test'
import assert from 'node:assert/strict'
import { leerEncontrados, leerRuta, nombreDeRasgo, resumenRuta, urlBuscar, urlRuta } from '../src/logica/mapa.ts'

const yo = { lat: 39.4699, lon: -0.3763 }

test('Mobile 2.21 · la ruta a un punto tocado: a pie, en bici o en auto; el bus va con el estimado', () => {
  assert.match(urlRuta(yo, { lat: 39.475, lon: -0.37 }, 'pie')!, /routed-foot\/route\/v1\/driving\/-0\.376300,39\.469900;-0\.370000,39\.475000\?overview=full&geometries=geojson$/)
  assert.match(urlRuta(yo, yo, 'bici')!, /routed-bike/)
  assert.equal(urlRuta(yo, yo, 'bus'), null)
  const r = leerRuta({ code: 'Ok', routes: [{ distance: 967.9, duration: 774.5, geometry: { coordinates: [[-0.37, 39.4], [-0.36, 39.5]] } }] })
  assert.deepEqual(r, { metros: 968, minutos: 13, coords: [[-0.37, 39.4], [-0.36, 39.5]] })
  assert.equal(leerRuta({ code: 'NoRoute', routes: [] }), null)
  assert.equal(resumenRuta({ metros: 1250, minutos: 15 }, 'pie', new Date('2026-12-03T14:17:00').getTime()), '1,3 km · 15 min a pie · llegás 14:32')
})

test('Mobile 2.21 · el buscador: nombre y dónde queda, sin repetidos, lo de cerca primero', () => {
  assert.match(urlBuscar('plaza mayor', yo), /q=plaza%20mayor&limit=8&lat=39\.4699&lon=-0\.3763$/)
  const j = { features: [
    { geometry: { coordinates: [-0.57, 39.49] }, properties: { name: 'Plaza Mayor', city: 'Loriguilla', country: 'España' } },
    { geometry: { coordinates: [-0.3765, 39.4701] }, properties: { street: 'Calle de la Paz', housenumber: '3', city: 'València', country: 'España' } },
    { geometry: { coordinates: [-0.57, 39.4901] }, properties: { name: 'Plaza Mayor', city: 'Loriguilla' } },
    { geometry: { coordinates: [0, 0] }, properties: {} },
  ] }
  const xs = leerEncontrados(j, yo)
  assert.equal(xs.length, 2)
  assert.equal(xs[0].nombre, 'Calle de la Paz 3')
  assert.equal(xs[1].sub, 'Loriguilla, España')
  assert.deepEqual(nombreDeRasgo({ properties: { name: 'Flores Rosa Mari', street: "Plaça de l'Ajuntament", city: 'València' } }), { nombre: 'Flores Rosa Mari', sub: "Plaça de l'Ajuntament, València" })
})
