// Mezcla de cambios hechos a la vez por dos personas con Drive.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fusionar, Choque } from "../docs/js/app/fusion.js";

const copia = (x) => JSON.parse(JSON.stringify(x));
const base = {
  nombre: "T",
  equipos: [{ id: "e1", nombre: "A" }, { id: "e2", nombre: "B" }],
  jueces: [],
  rondas: [{ numero: 1, debates: [{ sala: "Aula 1", resultado: null }, { sala: "Aula 2", resultado: null }] }],
};

test("resultados de salas distintas a la vez se juntan", () => {
  const mio = copia(base), suyo = copia(base);
  mio.rondas[0].debates[0].resultado = { x: 1 };
  suyo.rondas[0].debates[1].resultado = { y: 2 };
  const r = fusionar(base, mio, suyo);
  assert.deepEqual(r.rondas[0].debates.map((d) => d.resultado), [{ x: 1 }, { y: 2 }]);
});

test("altas, rondas nuevas y cambios de nombre a la vez se juntan", () => {
  const mio = copia(base), suyo = copia(base);
  mio.equipos.push({ id: "e3aaa", nombre: "Mío" });
  suyo.equipos.push({ id: "e3bbb", nombre: "Suyo" });
  suyo.jueces.push({ id: "j1zz", nombre: "J" });
  mio.rondas.push({ numero: 2, debates: [] });
  suyo.nombre = "Torneo";
  const r = fusionar(base, mio, suyo);
  assert.deepEqual(r.equipos.map((e) => e.nombre), ["A", "B", "Suyo", "Mío"]);
  assert.equal(r.jueces.length, 1);
  assert.equal(r.rondas.length, 2);
  assert.equal(r.nombre, "Torneo");
});

test("borrar algo que nadie más ha tocado", () => {
  const mio = copia(base), suyo = copia(base);
  mio.equipos = mio.equipos.filter((e) => e.id !== "e2");
  suyo.nombre = "X";
  assert.deepEqual(fusionar(base, mio, suyo).equipos.map((e) => e.id), ["e1"]);
});

test("cambiar lo mismo de forma distinta es un conflicto", () => {
  let mio = copia(base), suyo = copia(base);
  mio.rondas[0].debates[0].resultado = { x: 1 };
  suyo.rondas[0].debates[0].resultado = { x: 2 };
  assert.throws(() => fusionar(base, mio, suyo), Choque);

  mio = copia(base); suyo = copia(base);
  mio.equipos = mio.equipos.filter((e) => e.id !== "e2");
  suyo.equipos[1].nombre = "B2";
  assert.throws(() => fusionar(base, mio, suyo), Choque);

  mio = copia(base); suyo = copia(base);
  mio.rondas.push({ numero: 2, debates: [1] });
  suyo.rondas.push({ numero: 2, debates: [2] });
  assert.throws(() => fusionar(base, mio, suyo), Choque);
});
