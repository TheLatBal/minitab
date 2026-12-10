// Comprobaciones del motor sobre cientos de torneos aleatorios.
//   npm test        (o: node --test)

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  POSICIONES, ResultadoInvalido, asignar, asignarJueces, avisosSorteo, crearAzar, saltos, tramos,
  EmpateEnCorte, clasificados, equipo, estadoEquipos, finalistas, generarFinal, generarSemifinales, generarSorteo, juez, normalizar,
  nuevoEquipo, nuevoJuez, registrarClasificados,
  nuevoTorneo, registrarGanador, registrarResultado, tabEquipos, vistaPublica,
} from "../docs/js/motor/index.js";

// --- utilidades ------------------------------------------------------------------------

function torneoAleatorio(nEquipos, nJueces, azar, { trainees = 1, conflictos = true } = {}) {
  const t = nuevoTorneo("test");
  for (let k = 0; k < nEquipos; k++) {
    const e = nuevoEquipo(`e${k}`, `E${k}`, [`E${k}a`, `E${k}b`], `c${k % 3}`);
    t.equipos.push(e);
  }
  for (let k = 0; k < nJueces; k++) {
    t.jueces.push(nuevoJuez(`j${k}`, `J${k}`, Math.round((1 + azar.random() * 4) * 10) / 10));
  }
  for (let k = 0; k < trainees; k++) {
    const tr = nuevoJuez(`t${k}`, `T${k}`, 1);
    tr.trainee = true;
    t.jueces.push(tr);
  }
  if (conflictos) for (const j of t.jueces.slice(0, 2)) j.conflictos = azar.sample(t.equipos.map((e) => e.id), 2);
  return t;
}

function resultadoAleatorio(t, d, azar) {
  const orden = azar.shuffle([...POSICIONES]);
  const totales = azar.sample([...Array(40).keys()].map((x) => 130 + x), 4).sort((a, b) => b - a);
  registrarResultado(t, d,
    Object.fromEntries(orden.map((p, k) => [p, k + 1])),
    Object.fromEntries(orden.map((p, k) => [p, [Math.floor(totales[k] / 2), totales[k] - Math.floor(totales[k] / 2)]])));
}

function jugar(t, rondas, azar, opciones = {}) {
  for (let r = 0; r < rondas; r++) {
    const ronda = generarSorteo(t, { semilla: azar.random(), ...opciones });
    asignarJueces(t, ronda, { semilla: azar.random() });
    t.rondas.push(ronda);
    for (const d of ronda.debates) resultadoAleatorio(t, d, azar);
  }
}

const sinTodas = (t) => Object.values(estadoEquipos(t)).filter((e) => e.posiciones.join() !== "1,1,1,1").length;
const repite = (avisos) => avisos.some((a) => a.includes("repite"));

// --- húngaro ---------------------------------------------------------------------------

function* permutaciones(lista) {
  if (lista.length <= 1) { yield lista; return; }
  for (let i = 0; i < lista.length; i++) {
    for (const resto of permutaciones([...lista.slice(0, i), ...lista.slice(i + 1)])) yield [lista[i], ...resto];
  }
}

test("el húngaro encuentra el óptimo (comparado con fuerza bruta)", () => {
  const azar = crearAzar(1);
  for (let caso = 0; caso < 300; caso++) {
    const n = 1 + Math.floor(azar.random() * 6);
    const C = [...Array(n)].map(() => [...Array(n)].map(() => Math.floor(azar.random() * 20)));
    const nuestro = asignar(C).reduce((s, [i, j]) => s + C[i][j], 0);
    let mejor = Infinity;
    for (const p of permutaciones([...Array(n).keys()])) mejor = Math.min(mejor, p.reduce((s, j, i) => s + C[i][j], 0));
    assert.equal(nuestro, mejor);
  }
});

test("el húngaro admite matrices rectangulares", () => {
  assert.deepEqual(asignar([[5, 1, 9]]), [[0, 1]]);
  assert.deepEqual(asignar([[5], [1], [9]]), [[1, 0]]);
});

// --- sorteo ----------------------------------------------------------------------------

test("tramos y saltos: cuántos equipos se salta quien cambia de sala", () => {
  // El caso de Anotop: 5,5,4,3,3,2,1,1 en dos salas
  const tr = tramos([5, 5, 4, 3, 3, 2, 1, 1]);
  assert.deepEqual(tr.niveles, [5, 3]);
  assert.equal(saltos(tr, 3, 0), 0);   // los de 3 caben en las dos salas (están en el corte)
  assert.equal(saltos(tr, 3, 1), 0);
  assert.equal(saltos(tr, 2, 0), 2);   // subir el de 2 se salta a los dos de 3
  assert.equal(saltos(tr, 4, 1), 2);   // bajar el de 4 deja por encima a los dos de 3
  assert.equal(saltos(tr, 5, 1), 3);
  // sin empates en el corte, intercambiar los dos vecinos cuesta 1 salto a cada uno
  const tr2 = tramos([9, 8, 7, 6, 5, 4, 3, 2]);
  assert.equal(saltos(tr2, 5, 0), 1);
  assert.equal(saltos(tr2, 6, 1), 1);
});

test("power pairing estricto: grupos respetados y cada equipo una vez", () => {
  const azar = crearAzar(2);
  for (const n of [8, 12, 16, 20]) {
    for (let k = 0; k < 30; k++) {
      const t = torneoAleatorio(n, (n / 4) * 2, azar);
      for (let r = 0; r < 5; r++) {
        const estado = estadoEquipos(t);
        const ronda = generarSorteo(t, { noRepetir: false, semilla: azar.random() });
        const ids = ronda.debates.flatMap((d) => Object.values(d.equipos));
        assert.deepEqual([...ids].sort(), t.equipos.map((e) => e.id).sort());
        assert.equal(new Set(ronda.debates.map((d) => d.sala)).size, ronda.debates.length);
        // juntando las salas de cada grupo, de arriba abajo, sale la lista ordenada de puntos
        const pts = ids.map((id) => estado[id].puntos).sort((a, b) => b - a);
        const grupos = new Map();
        for (const d of ronda.debates) {
          grupos.set(d.nivel, [...(grupos.get(d.nivel) ?? []), ...Object.values(d.equipos).map((id) => estado[id].puntos)]);
        }
        const real = [...grupos.keys()].sort((a, b) => b - a).flatMap((nv) => grupos.get(nv).sort((a, b) => b - a));
        assert.deepEqual(real, pts);
        assert.ok(ronda.debates.every((d) => d.fuera_de_grupo.length === 0));
        const tr = tramos(ids.map((id) => estado[id].puntos));
        ronda.debates.forEach((d, s) => Object.values(d.equipos).forEach((id) =>
          assert.equal(saltos(tr, estado[id].puntos, s), 0)));
        asignarJueces(t, ronda, { semilla: azar.random() });
        t.rondas.push(ronda);
        for (const d of ronda.debates) resultadoAleatorio(t, d, azar);
      }
    }
  }
});

test("rotación de posiciones: mucho mejor que al azar", () => {
  const azar = crearAzar(3);
  let malos = 0, total = 0;
  for (let k = 0; k < 60; k++) {
    const t = torneoAleatorio(16, 8, azar);
    jugar(t, 4, azar, { noRepetir: false });
    malos += sinTodas(t);
    total += 16;
  }
  // al azar serían ~90 %; con power pairing estricto, ~20 %
  assert.ok(malos / total < 0.3, `${malos / total}`);
});

test("noRepetir: nunca se salta a más equipos de los permitidos ni mueve a nadie sin necesidad", () => {
  const azar = crearAzar(4);
  for (const maxSaltos of [0, 1, 2]) {
    let torneos = 0, conRepeticion = 0;
    for (const n of [8, 12, 16, 20]) {
      for (let k = 0; k < 40; k++) {
        const t = torneoAleatorio(n, (n / 4) * 2, azar, { trainees: 0, conflictos: false });
        let repite_ = false;
        for (let r = 0; r < 3; r++) {
          const estado = estadoEquipos(t);
          const estricto = generarSorteo(t, { noRepetir: false, semilla: azar.random() });
          const ronda = generarSorteo(t, { maxSaltos, semilla: azar.random() });
          const tr = tramos(ronda.debates.flatMap((d) => Object.values(d.equipos)).map((id) => estado[id].puntos));
          ronda.debates.forEach((d, s) => Object.values(d.equipos).forEach((id) =>
            assert.ok(saltos(tr, estado[id].puntos, s) <= maxSaltos, `salto > ${maxSaltos}`)));
          if (!repite(avisosSorteo(t, estricto))) {
            assert.ok(ronda.debates.every((d) => d.fuera_de_grupo.length === 0), "movimiento innecesario");
          }
          if (repite(avisosSorteo(t, ronda))) repite_ = true;
          t.rondas.push(ronda);
          for (const d of ronda.debates) resultadoAleatorio(t, d, azar);
        }
        torneos++;
        if (repite_) conRepeticion++;
      }
    }
    if (maxSaltos >= 1) assert.ok(conRepeticion / torneos < 0.1, `${maxSaltos}: ${conRepeticion}/${torneos}`);
  }
});

test("noRepetir sin tope: 3 rondas sin repetir nunca", () => {
  const azar = crearAzar(12);
  for (const n of [8, 12, 16, 20]) {
    for (let k = 0; k < 40; k++) {
      const t = torneoAleatorio(n, (n / 4) * 2, azar, { trainees: 0, conflictos: false });
      for (let r = 0; r < 3; r++) {
        const ronda = generarSorteo(t, { maxSaltos: Infinity, semilla: azar.random() });
        assert.ok(!repite(avisosSorteo(t, ronda)));
        t.rondas.push(ronda);
        for (const d of ronda.debates) resultadoAleatorio(t, d, azar);
      }
    }
  }
});

// --- jueces ----------------------------------------------------------------------------

test("jueces: todos colocados, paneles parejos, preside el mejor", () => {
  const azar = crearAzar(5);
  for (let k = 0; k < 150; k++) {
    const n = azar.choice([8, 12, 16, 20]);
    const salas = n / 4;
    const t = torneoAleatorio(n, salas + Math.floor(azar.random() * salas * 2), azar,
      { trainees: Math.floor(azar.random() * 4) });
    for (let r = 0; r < 3; r++) {
      const ronda = generarSorteo(t, { semilla: azar.random() });
      const avisos = asignarJueces(t, ronda, { semilla: azar.random() });
      const fuera = new Set(t.jueces.filter((j) => avisos.some((a) => a.startsWith(`${j.nombre} se queda sin sala`))).map((j) => j.id));
      const usados = ronda.debates.flatMap((d) => [...d.jueces, ...d.trainees]).sort();
      assert.deepEqual(usados, t.jueces.filter((j) => !fuera.has(j.id)).map((j) => j.id).sort());
      const tamanos = ronda.debates.map((d) => d.jueces.length);
      assert.ok(Math.min(...tamanos) >= 1 && Math.max(...tamanos) - Math.min(...tamanos) <= 1);
      for (const d of ronda.debates) {
        const niveles = d.jueces.map((j) => juez(t, j).nivel);
        assert.equal(niveles[0], Math.max(...niveles));
      }
      t.rondas.push(ronda);
      for (const d of ronda.debates) resultadoAleatorio(t, d, azar);
    }
  }
});

test("jueces: nunca más conflictos que el mínimo posible (fuerza bruta)", () => {
  const azar = crearAzar(6);
  const conflictos = (t, debates, reparto) => reparto.reduce((s, panel, i) =>
    s + panel.reduce((s2, j) => s2 + Object.values(debates[i].equipos).filter((e) => juez(t, j).conflictos.includes(e)).length, 0), 0);
  for (let k = 0; k < 200; k++) {
    const t = torneoAleatorio(8, 2 + Math.floor(azar.random() * 4), azar, { trainees: 0, conflictos: false });
    for (const j of t.jueces) j.conflictos = azar.sample(t.equipos.map((e) => e.id), Math.floor(azar.random() * 4));
    const ronda = generarSorteo(t, { semilla: azar.random() });
    const avisos = asignarJueces(t, ronda, { semilla: azar.random() });
    const reparto = ronda.debates.map((d) => d.jueces);
    const nuestro = conflictos(t, ronda.debates, reparto);
    const usados = reparto.flat();
    const t0 = reparto[0].length;
    let minimo = Infinity;
    for (const p of permutaciones(usados)) minimo = Math.min(minimo, conflictos(t, ronda.debates, [p.slice(0, t0), p.slice(t0)]));
    assert.equal(nuestro, minimo);
    assert.equal(avisos.filter((a) => a.includes("conflicto con")).length, nuestro);
  }
});

test("jueces: los mejores van a las salas altas", () => {
  const azar = crearAzar(7);
  let arriba = 0, abajo = 0;
  for (let k = 0; k < 60; k++) {
    const t = torneoAleatorio(16, 8, azar, { trainees: 0, conflictos: false });
    jugar(t, 2, azar);
    const ronda = generarSorteo(t, { semilla: azar.random() });
    asignarJueces(t, ronda, { semilla: azar.random() });
    const media = (d) => d.jueces.reduce((s, j) => s + juez(t, j).nivel, 0) / d.jueces.length;
    const porNivel = [...ronda.debates].sort((a, b) => a.nivel - b.nivel);
    arriba += media(porNivel.at(-1));
    abajo += media(porNivel[0]);
  }
  assert.ok(arriba > abajo + 60);   // de media, más de un punto de nivel de diferencia
});

// --- resultados, final, visibilidad y datos ----------------------------------------------

test("validación de resultados", () => {
  const t = torneoAleatorio(8, 4, crearAzar(8));
  const d = generarSorteo(t, { semilla: 1 }).debates[0];
  const buenos = { OG: [80, 80], OO: [78, 78], CG: [75, 75], CO: [70, 70] };
  const orden = { OG: 1, OO: 2, CG: 3, CO: 4 };
  const malos = [
    [{ OG: 1, OO: 1, CG: 3, CO: 4 }, buenos],
    [orden, { ...buenos, CO: [90, 90] }],
    [orden, { ...buenos, OG: [101, 80] }],
    [orden, { ...buenos, OG: [80] }],
  ];
  for (const [p, n] of malos) assert.throws(() => registrarResultado(t, d, p, n), ResultadoInvalido);
  registrarResultado(t, d, orden, buenos);
  assert.equal(d.resultado.puestos.OG, 1);
});

test("final: los cuatro primeros, no cuenta en la clasificación, ganador público", () => {
  const azar = crearAzar(9);
  let hechas = 0;
  while (hechas < 40) {
    const t = torneoAleatorio(16, 6, azar);
    jugar(t, 3, azar);
    let final;
    try { final = generarFinal(t, { semilla: azar.random() }); } catch (e) { assert.match(e.message, /Empate/); continue; }
    hechas++;
    const antes = tabEquipos(t);
    assert.deepEqual(new Set(Object.values(final.debates[0].equipos)), new Set(antes.slice(0, 4).map((f) => f.id)));
    asignarJueces(t, final, { semilla: azar.random() });
    t.rondas.push(final);
    registrarGanador(t, final.debates[0], "OO");
    assert.deepEqual(tabEquipos(t), antes);
    assert.throws(() => generarSorteo(t), /eliminatorias/);
    for (const r of t.rondas) r.sorteo_publicado = r.resultados_publicados = true;
    const v = vistaPublica(t);
    assert.equal(v.rondas.at(-1).ronda, "Final");
    assert.equal(v.rondas.at(-1).debates[0].ganador, equipo(t, final.debates[0].equipos.OO).nombre);
  }
});

test("final: los equipos retirados (no activos) no entran; entra el siguiente", () => {
  const azar = crearAzar(13);
  let hechas = 0;
  while (hechas < 40) {
    const t = torneoAleatorio(12, 6, azar);
    jugar(t, 3, azar);
    const tab = tabEquipos(t);
    // retiramos a dos de los cuatro primeros
    const retirados = azar.sample(tab.slice(0, 4).map((f) => f.id), 2);
    for (const id of retirados) equipo(t, id).activo = false;
    let final;
    try { final = generarFinal(t, { semilla: azar.random() }); } catch (e) { assert.match(e.message, /Empate/); continue; }
    hechas++;
    const dentro = new Set(Object.values(final.debates[0].equipos));
    for (const id of retirados) assert.ok(!dentro.has(id), "un retirado ha entrado en la final");
    const esperados = tab.filter((f) => !retirados.includes(f.id)).slice(0, 4).map((f) => f.id);
    assert.deepEqual(dentro, new Set(esperados));
    assert.deepEqual(new Set(finalistas(t).retirados), new Set(retirados));
  }
  // con menos de 4 activos, no hay final
  const t = torneoAleatorio(8, 4, azar);
  jugar(t, 1, azar);
  for (const e of t.equipos.slice(0, 5)) e.activo = false;
  assert.throws(() => generarFinal(t), /4 equipos disponibles/);
});

test("semifinales: cruce de Tabbycat (1-4-5-8 y 2-3-6-7) entre activos, y final con los que pasan", () => {
  const azar = crearAzar(14);
  let hechas = 0;
  while (hechas < 40) {
    const t = torneoAleatorio(16, 8, azar);
    t.eliminatorias = "semifinales";
    jugar(t, 3, azar);
    // retiramos a uno de los 8 primeros: entra el 9º
    const tab = tabEquipos(t);
    const retirado = azar.choice(tab.slice(0, 8)).id;
    equipo(t, retirado).activo = false;
    assert.throws(() => generarFinal(t), /semifinales/);
    let semis;
    try { semis = generarSemifinales(t, { semilla: azar.random() }); } catch (e) { assert.match(e.message, /Empate/); continue; }
    hechas++;
    const sembrados = tab.filter((f) => f.id !== retirado).slice(0, 8).map((f) => f.id);
    const sala = (d) => new Set(Object.values(d.equipos));
    assert.deepEqual(sala(semis.debates[0]), new Set([0, 3, 4, 7].map((k) => sembrados[k])));
    assert.deepEqual(sala(semis.debates[1]), new Set([1, 2, 5, 6].map((k) => sembrados[k])));
    assert.deepEqual(clasificados(t, 8).retirados, [retirado]);
    assert.equal(semis.fase, "semifinales");

    asignarJueces(t, semis, { semilla: azar.random() });
    t.rondas.push(semis);
    assert.throws(() => registrarClasificados(t, semis.debates[0], ["OG"]), ResultadoInvalido);
    assert.throws(() => registrarClasificados(t, semis.debates[0], ["OG", "OO", "CG"]), ResultadoInvalido);
    const pasan = semis.debates.map((d) => {
      const dos = azar.sample(POSICIONES, 2);
      registrarClasificados(t, d, dos);
      return dos.map((p) => d.equipos[p]);
    }).flat();
    assert.throws(() => generarSorteo(t), /eliminatorias/);
    const final = generarFinal(t, { semilla: azar.random() });
    assert.equal(final.fase, "final");
    assert.deepEqual(new Set(Object.values(final.debates[0].equipos)), new Set(pasan));
    assert.deepEqual(new Set(finalistas(t).ids), new Set(pasan));
    assert.deepEqual(tabEquipos(t), tab, "las eliminatorias no cuentan en la clasificación");

    for (const r of t.rondas) r.sorteo_publicado = r.resultados_publicados = true;
    const v = vistaPublica(t);
    const vs = v.rondas.find((r) => r.ronda === "Semifinales");
    assert.ok(vs && vs.debates.every((d) => d.pasan.length === 2));
  }
});

test("empate en el corte: se pide elegir y se respeta lo elegido", () => {
  // 6 equipos con resultados a mano: dos empatados exactos en el 4º puesto
  const t = nuevoTorneo("empate");
  for (let k = 0; k < 8; k++) t.equipos.push(nuevoEquipo(`e${k}`, `E${k}`, ["a", "b"]));
  for (let k = 0; k < 4; k++) t.jueces.push(nuevoJuez(`j${k}`, `J${k}`, 3));
  const ronda = generarSorteo(t, { semilla: 1 });
  t.rondas.push(ronda);
  // sala 1: puestos 1..4 con sumas 160, 150, 140, 130; sala 2: igual
  for (const d of ronda.debates) {
    registrarResultado(t, d, { OG: 1, OO: 2, CG: 3, CO: 4 },
      { OG: [80, 80], OO: [75, 75], CG: [70, 70], CO: [65, 65] });
  }
  // los dos 2º (2 pts, 150) empatan en el corte del puesto 4: 1º,1º,2º,2º -> no hay empate en 4
  // forzamos el empate en el 3er puesto pidiendo 3 clasificados
  let err;
  try { clasificados(t, 3); } catch (e) { err = e; }
  assert.ok(err instanceof EmpateEnCorte);
  assert.equal(err.plazas, 1);
  assert.equal(err.candidatos.length, 2);
  const elegido = err.candidatos[1];
  const res = clasificados(t, 3, { desempate: [elegido] });
  assert.equal(res.ids.length, 3);
  assert.ok(res.ids.includes(elegido) && !res.ids.includes(err.candidatos[0]));
  // elegir de más o de menos vuelve a pedir el desempate
  assert.throws(() => clasificados(t, 3, { desempate: err.candidatos }), EmpateEnCorte);
  // un no disponible no cuenta: si el otro empatado no está, ya no hay empate
  equipo(t, err.candidatos[0]).activo = false;
  assert.ok(clasificados(t, 3).ids.includes(elegido));
});

test("visibilidad: el público solo ve lo publicado", () => {
  const azar = crearAzar(10);
  const t = torneoAleatorio(16, 8, azar);
  jugar(t, 4, azar);
  for (const r of t.rondas) r.sorteo_publicado = true;
  t.rondas[0].resultados_publicados = t.rondas[1].resultados_publicados = true;   // 3 y 4 silenciosas
  t.tab_equipos_publico = true;

  let v = vistaPublica(t);
  assert.ok(v.rondas[0].debates.every((d) => d.resultado));
  assert.ok(v.rondas[2].debates.every((d) => !d.resultado));
  assert.equal(v.tab_oradores, undefined);
  assert.ok(v.rondas[0].debates.every((d) => Object.values(d.resultado).every((r) => !r.oradores)));
  assert.ok(v.tab_equipos.every((f) => f.suma_oradores === undefined));
  assert.ok(Math.max(...v.tab_equipos.map((f) => f.puntos)) <= 6);
  assert.equal(tabEquipos(t).reduce((s, f) => s + f.puntos, 0), 4 * 4 * 6);
  const texto = JSON.stringify(v);
  for (const secreto of ["nivel", "subidos", "fuera_de_grupo", "conflictos"]) assert.ok(!texto.includes(secreto));

  t.puntuaciones_oradores_publicas = true;
  t.tab_oradores_publico = true;
  t.top_oradores = 5;
  v = vistaPublica(t);
  assert.ok(v.rondas[0].debates.every((d) => Object.values(d.resultado).every((r) => r.oradores.length === 2)));
  assert.ok(Math.max(...v.tab_oradores.map((f) => f.puesto)) <= 5);
});

test("guardar y cargar en JSON no cambia nada", () => {
  const azar = crearAzar(11);
  const t = torneoAleatorio(12, 6, azar);
  jugar(t, 3, azar);
  assert.deepEqual(normalizar(JSON.parse(JSON.stringify(t))), t);
});
