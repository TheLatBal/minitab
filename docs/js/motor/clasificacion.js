// Todo lo que se DERIVA de los resultados: nada de esto se guarda.
//
// Cada función recibe soloPublicadas:
//   false -> cuenta todas las rondas. Es lo que usan el sorteo y el panel de admin.
//   true  -> solo las rondas con resultados_publicados. Es lo que ve el público.
// Las eliminatorias (la final) nunca cuentan.

import { POSICIONES, PUNTOS_POR_PUESTO } from "./modelo.js";

const rondasQueCuentan = (t, soloPublicadas) =>
  t.rondas.filter((r) => !r.eliminatoria && (r.resultados_publicados || !soloPublicadas));

/** equipo -> { puntos, suma_oradores, posiciones: [OG, OO, CG, CO], subidas, debates } */
export function estadoEquipos(t, soloPublicadas = false) {
  const estado = {};
  for (const e of t.equipos) {
    estado[e.id] = { puntos: 0, suma_oradores: 0, posiciones: [0, 0, 0, 0], subidas: 0, debates: 0 };
  }
  for (const r of rondasQueCuentan(t, soloPublicadas)) {
    for (const d of r.debates) {
      POSICIONES.forEach((pos, k) => {
        const est = estado[d.equipos[pos]];
        est.posiciones[k] += 1;
        if (d.subidos.includes(d.equipos[pos])) est.subidas += 1;
        if (d.resultado) {
          est.puntos += PUNTOS_POR_PUESTO[d.resultado.puestos[pos]];
          est.suma_oradores += d.resultado.puntuaciones[pos].reduce((a, b) => a + b, 0);
          est.debates += 1;
        }
      });
    }
  }
  return estado;
}

/** juez -> { equipo -> veces que lo ha juzgado }, rondas anteriores a antesDeRonda (todas, publicadas o no). */
export function historialJueces(t, antesDeRonda = null) {
  const vistos = {};
  for (const r of t.rondas) {
    if (antesDeRonda !== null && r.numero >= antesDeRonda) continue;
    for (const d of r.debates) {
      for (const j of [...d.jueces, ...d.trainees]) {
        vistos[j] ??= {};
        for (const e of Object.values(d.equipos)) vistos[j][e] = (vistos[j][e] ?? 0) + 1;
      }
    }
  }
  return vistos;
}

/** Ordena de mayor a menor y numera; los empatados comparten puesto (1, 2, 2, 4...). */
function conPuestos(filas, clave) {
  const cmp = (a, b) => {
    const ka = clave(a), kb = clave(b);
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return kb[i] - ka[i];
    return 0;
  };
  filas.sort(cmp);
  filas.forEach((f, i) => {
    f.puesto = i && cmp(f, filas[i - 1]) === 0 ? filas[i - 1].puesto : i + 1;
  });
  return filas;
}

/** Orden: puntos de equipo y, a igualdad, suma de puntos de orador (lo estándar en BP). */
export function tabEquipos(t, soloPublicadas = false) {
  const estado = estadoEquipos(t, soloPublicadas);
  const filas = t.equipos.filter((e) => !e.comodin).map((e) => ({
    equipo: e.nombre,
    id: e.id,
    puntos: estado[e.id].puntos,
    suma_oradores: estado[e.id].suma_oradores,
    debates: estado[e.id].debates,
    posiciones: estado[e.id].posiciones,
  }));
  return conPuestos(filas, (f) => [f.puntos, f.suma_oradores]);
}

/** Orden: total y, a igualdad, media. top = solo los N primeros. */
export function tabOradores(t, soloPublicadas = false, top = null) {
  const notas = {};
  for (const r of rondasQueCuentan(t, soloPublicadas)) {
    for (const d of r.debates) {
      if (!d.resultado) continue;
      for (const pos of POSICIONES) {
        d.resultado.oradores[pos].forEach((oid, k) => {
          (notas[oid] ??= []).push(d.resultado.puntuaciones[pos][k]);
        });
      }
    }
  }
  const filas = [];
  for (const e of t.equipos) {
    if (e.comodin) continue;
    for (const o of e.oradores) {
      const ns = notas[o.id] ?? [];
      const total = ns.reduce((a, b) => a + b, 0);
      filas.push({
        orador: o.nombre, equipo: e.nombre, total,
        media: ns.length ? Math.round((total / ns.length) * 100) / 100 : 0,
        discursos: ns.length,
      });
    }
  }
  conPuestos(filas, (f) => [f.total, f.media]);
  return filas.filter((f) => top === null || top === undefined || f.puesto <= top);
}
