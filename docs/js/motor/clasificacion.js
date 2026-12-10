// Todo lo que se DERIVA de los resultados: nada de esto se guarda.
//
// Cada función recibe soloPublicadas:
//   false -> cuenta todas las rondas. Es lo que usan el sorteo y el panel de admin.
//   true  -> solo las rondas con resultados_publicados. Es lo que ve el público.
// Las eliminatorias (la final) nunca cuentan.

import { POSICIONES, PUNTOS_POR_PUESTO } from "./modelo.js";

const rondasQueCuentan = (t, soloPublicadas) =>
  t.rondas.filter((r) => !r.eliminatoria && (r.resultados_publicados || !soloPublicadas));

/** equipo -> { puntos, suma_oradores, posiciones: [OG, OO, CG, CO], puestos: [1.º, 2.º, 3.º, 4.º], subidas, debates } */
export function estadoEquipos(t, soloPublicadas = false) {
  const estado = {};
  for (const e of t.equipos) {
    estado[e.id] = { puntos: 0, suma_oradores: 0, posiciones: [0, 0, 0, 0], puestos: [0, 0, 0, 0], subidas: 0, debates: 0 };
  }
  for (const r of rondasQueCuentan(t, soloPublicadas)) {
    for (const d of r.debates) {
      POSICIONES.forEach((pos, k) => {
        const est = estado[d.equipos[pos]];
        est.posiciones[k] += 1;
        if (d.subidos.includes(d.equipos[pos])) est.subidas += 1;
        if (d.resultado) {
          est.puntos += PUNTOS_POR_PUESTO[d.resultado.puestos[pos]];
          est.puestos[d.resultado.puestos[pos] - 1] += 1;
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

// --- clasificación de equipos y desempates -------------------------------------------------
//
// Orden: puntos de equipo, suma de puntos de orador, número de primeros puestos y número de
// segundos puestos. Si aun así hay equipos empatados, se decide a mano en Clasificación →
// Desempate: quien lleva el tab elige, uno a uno, quién queda por delante. Esas decisiones
// se guardan en t.desempates como { firma, grupo, orden }:
//   firma: los cuatro criterios del grupo ("6|452|1|2")
//   grupo: ids de los empatados, ordenados
//   orden: ids que se han ido eligiendo, del primero al último
// Solo se aplican mientras el grupo siga siendo exactamente el mismo con la misma firma; si
// cambia un resultado y el empate pasa a ser otro, hay que volver a decidir.

export const CRITERIOS = ["puntos", "suma_oradores", "primeros", "segundos"];
const firma = (f) => CRITERIOS.map((c) => f[c]).join("|");
const mismoGrupo = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

function decisionPara(t, clave, ids) {
  const grupo = [...ids].sort();
  return (t.desempates ?? []).find((d) => d.firma === clave && mismoGrupo(d.grupo, grupo)) ?? null;
}

/**
 * Clasificación de equipos. Cada fila lleva también:
 *   empate: true si comparte puesto con otro equipo (empate sin decidir)
 *   a_mano: true si su puesto se ha decidido a mano
 */
export function tabEquipos(t, soloPublicadas = false) {
  const estado = estadoEquipos(t, soloPublicadas);
  const filas = t.equipos.filter((e) => !e.comodin).map((e) => ({
    equipo: e.nombre,
    id: e.id,
    puntos: estado[e.id].puntos,
    suma_oradores: estado[e.id].suma_oradores,
    primeros: estado[e.id].puestos[0],
    segundos: estado[e.id].puestos[1],
    debates: estado[e.id].debates,
    posiciones: estado[e.id].posiciones,
    empate: false,
    a_mano: false,
  }));
  filas.sort((a, b) => {
    for (const c of CRITERIOS) if (a[c] !== b[c]) return b[c] - a[c];
    return 0;
  });

  // Grupos con los cuatro criterios iguales: se ordenan con la decisión a mano, si la hay.
  const resultado = [];
  for (let i = 0; i < filas.length;) {
    let j = i + 1;
    while (j < filas.length && firma(filas[j]) === firma(filas[i])) j++;
    const grupo = filas.slice(i, j);
    const puestoInicial = i + 1;
    if (grupo.length === 1) {
      grupo[0].puesto = puestoInicial;
      resultado.push(grupo[0]);
    } else {
      const decision = decisionPara(t, firma(grupo[0]), grupo.map((f) => f.id));
      const elegidos = (decision?.orden ?? []).map((id) => grupo.find((f) => f.id === id)).filter(Boolean);
      const resto = grupo.filter((f) => !elegidos.includes(f));
      elegidos.forEach((f, k) => { f.puesto = puestoInicial + k; f.a_mano = true; });
      for (const f of resto) {
        f.puesto = puestoInicial + elegidos.length;
        if (resto.length > 1) f.empate = true;
        else if (elegidos.length) f.a_mano = true;     // el último que queda, también decidido
      }
      resultado.push(...elegidos, ...resto);
    }
    i = j;
  }
  return resultado;
}

/**
 * Grupos de equipos empatados en los cuatro criterios (clasificación de admin, todas las
 * rondas). No cuenta a quienes aún no han debatido. Cada grupo:
 *   { firma, ids (todos, en orden), orden (ya decididos), pendientes (aún empatados),
 *     resuelto, puesto (el primero del grupo), criterios: { puntos, suma_oradores, primeros, segundos } }
 */
export function gruposEmpatados(t) {
  const tab = tabEquipos(t);
  const grupos = [];
  for (let i = 0; i < tab.length;) {
    let j = i + 1;
    while (j < tab.length && firma(tab[j]) === firma(tab[i])) j++;
    const grupo = tab.slice(i, j);
    if (grupo.length > 1 && grupo[0].debates > 0) {
      const decision = decisionPara(t, firma(grupo[0]), grupo.map((f) => f.id));
      const orden = decision?.orden ?? [];
      const pendientes = grupo.filter((f) => !orden.includes(f.id)).map((f) => f.id);
      grupos.push({
        firma: firma(grupo[0]),
        ids: grupo.map((f) => f.id),
        orden: [...orden],
        pendientes,
        resuelto: pendientes.length <= 1,
        puesto: i + 1,
        criterios: Object.fromEntries(CRITERIOS.map((c) => [c, grupo[0][c]])),
      });
    }
    i = j;
  }
  return grupos;
}

/** Decide a mano que `id` queda por delante del resto de empatados que quedan en su grupo. */
export function elegirEnDesempate(t, clave, id) {
  const g = gruposEmpatados(t).find((x) => x.firma === clave && x.ids.includes(id));
  if (!g) throw new Error("Ese empate ya no existe: puede que haya cambiado algún resultado.");
  if (!g.pendientes.includes(id)) throw new Error("Ese equipo ya tiene su puesto decidido.");
  // Fuera las decisiones de empates que ya no existen (han cambiado los resultados).
  const vigentes = new Set(gruposEmpatados(t).map((x) => x.firma + ":" + [...x.ids].sort().join(",")));
  t.desempates = (t.desempates ?? []).filter((d) => vigentes.has(d.firma + ":" + d.grupo.join(",")));
  let d = decisionPara(t, clave, g.ids);
  if (!d) {
    d = { firma: clave, grupo: [...g.ids].sort(), orden: [] };
    t.desempates.push(d);
  }
  d.orden.push(id);
  if (g.pendientes.length - 1 === 1) d.orden.push(g.pendientes.find((x) => x !== id));   // el último queda solo
  return d;
}

/** Deshace la última elección de un grupo (o todas, con todo = true). */
export function deshacerDesempate(t, clave, ids, todo = false) {
  const d = decisionPara(t, clave, ids);
  if (!d) return;
  if (todo) d.orden = [];
  else {
    // Si estaba completo, el último se añadió solo: se quitan los dos.
    if (d.orden.length === ids.length) d.orden.pop();
    d.orden.pop();
  }
  if (!d.orden.length) t.desempates = t.desempates.filter((x) => x !== d);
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
