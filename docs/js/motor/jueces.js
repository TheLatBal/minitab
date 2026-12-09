// Asignación de jueces a las salas.
//
// Copia del ConsensusHungarianAllocator de Tabbycat
// (tabbycat/adjallocation/allocators/hungarian.py), el de BP (el panel decide por consenso):
//   1. Ordena las salas por importancia (por defecto, según su grupo de puntos).
//   2. Reparte los jueces que votan a partes iguales; los que sobran, a las más importantes.
//   3. Matriz de costes: filas = huecos (sala, i-ésimo juez), columnas = jueces.
//      El hueco i "pide" un nivel más bajo cuanto mayor es i.
//   4. Húngaro. En cada sala preside el juez de más nivel.
//   5. Los trainees van después, uno por sala en cada pasada.

import { crearAzar } from "./azar.js";
import { historialJueces } from "./clasificacion.js";
import { asignar } from "./hungaro.js";
import { equipo as buscarEquipo, juez as buscarJuez } from "./modelo.js";

const PENAL_CONFLICTO = 1e9;       // Tabbycat usa 1e6; aquí, a efectos prácticos, prohibido
export const PENAL_HISTORIAL = 1e4; // por cada vez que el juez ya vio a un equipo de la sala
                                    // (Tabbycat: 1e4, y solo sí/no). Súbelo para que roten más.

export const hayConflicto = (juez, equipo, conflictoPorClub = false) =>
  juez.conflictos.includes(equipo.id) || (conflictoPorClub && !!juez.club && juez.club === equipo.club);

/** Importancia 1-5 de cada debate (por índice). Automática: 1 (grupo más bajo) a 4 (más
 *  alto); el 5 queda para ponerlo a mano, como el botón "Prioritise" de Tabbycat. */
export function importancias(ronda) {
  const niveles = [...new Set(ronda.debates.map((d) => d.nivel))].sort((a, b) => a - b);
  return ronda.debates.map((d) => {
    if (d.importancia !== null && d.importancia !== undefined) return d.importancia;
    if (niveles.length === 1) return 3;
    return 1 + (3 * niveles.indexOf(d.nivel)) / (niveles.length - 1);
  });
}

function coste(t, juez, debate, importancia, ajuste, vistos, conflictoPorClub, penalHistorial) {
  let c = 0;
  for (const eid of Object.values(debate.equipos)) {
    if (hayConflicto(juez, buscarEquipo(t, eid), conflictoPorClub)) c += PENAL_CONFLICTO;
    c += penalHistorial * (vistos[juez.id]?.[eid] ?? 0);
  }
  // Desajuste nivel/importancia: crece exponencialmente si la sala pide más de lo que el juez da.
  const diff = 5 + importancia + ajuste - juez.nivel;
  if (diff > 0.25) c += 1000 * Math.exp(diff - 0.25);
  c += 5 - juez.nivel;   // a igualdad, mejor usar a los de más nivel
  return c;
}

/**
 * Rellena debate.jueces (el primero preside) y debate.trainees. Devuelve avisos.
 * opciones: conflictoPorClub (false), penalHistorial (1e4), semilla.
 */
export function asignarJueces(t, ronda, opciones = {}) {
  const { conflictoPorClub = false, penalHistorial = PENAL_HISTORIAL, semilla } = opciones;
  const azar = crearAzar(semilla);
  const avisos = [];
  const vistos = historialJueces(t, ronda.numero);   // así se puede repetir la asignación

  const disponibles = t.jueces.filter((j) => j.disponible);
  let votan = disponibles.filter((j) => !j.trainee);
  let trainees = disponibles.filter((j) => j.trainee);

  // Quien tiene conflicto en TODAS las salas se queda fuera (si sobran jueces).
  const sinSala = (j) => ronda.debates.every((d) =>
    Object.values(d.equipos).some((e) => hayConflicto(j, buscarEquipo(t, e), conflictoPorClub)));
  for (const j of [...votan, ...trainees].filter(sinSala)) {
    if (j.trainee || votan.length > ronda.debates.length) {
      if (j.trainee) trainees = trainees.filter((x) => x !== j);
      else votan = votan.filter((x) => x !== j);
      avisos.push(`${j.nombre} se queda sin sala: tiene conflicto en todas.`);
    }
  }
  azar.shuffle(votan);                                // a igual nivel, orden al azar
  votan.sort((a, b) => b.nivel - a.nivel);

  if (votan.length < ronda.debates.length) {
    throw new Error(`Hay ${ronda.debates.length} salas y solo ${votan.length} jueces que pueden presidir ` +
      "(los trainees no cuentan).");
  }

  const imp = importancias(ronda);
  const orden = [...ronda.debates.keys()].sort((a, b) =>
    imp[b] - imp[a] || ronda.debates[b].nivel - ronda.debates[a].nivel);
  const base = Math.floor(votan.length / orden.length);
  const sobran = votan.length % orden.length;
  const tamanos = {};
  orden.forEach((i, k) => { tamanos[i] = base + (k < sobran ? 1 : 0); });

  const huecos = orden.flatMap((i) => [...Array(tamanos[i]).keys()].map((h) => [i, h]));
  const C = huecos.map(([i, h]) => votan.map((j) =>
    coste(t, j, ronda.debates[i], imp[i], -h, vistos, conflictoPorClub, penalHistorial)));
  const paneles = Object.fromEntries(orden.map((i) => [i, []]));
  for (const [f, c] of asignar(C)) paneles[huecos[f][0]].push(votan[c]);
  for (const i of orden) {
    paneles[i].sort((a, b) => b.nivel - a.nivel);    // preside el de más nivel
    ronda.debates[i].jueces = paneles[i].map((j) => j.id);
    ronda.debates[i].trainees = [];
  }

  // Trainees: una pasada del húngaro por vuelta (máximo uno nuevo por sala en cada una).
  let pendientes = [...trainees].sort((a, b) => b.nivel - a.nivel);
  while (pendientes.length) {
    const Ct = orden.map((i) => pendientes.map((tr) =>
      coste(t, tr, ronda.debates[i], imp[i], -2, vistos, conflictoPorClub, penalHistorial)));
    const asignados = new Set();
    for (const [f, c] of asignar(Ct)) {
      ronda.debates[orden[f]].trainees.push(pendientes[c].id);
      asignados.add(pendientes[c].id);
    }
    pendientes = pendientes.filter((tr) => !asignados.has(tr.id));
  }

  return [...avisos, ...avisosJueces(t, ronda, { conflictoPorClub })];
}

/** Conflictos y repeticiones de un reparto de jueces (también tras cambios a mano).
 *  Ver a un equipo una segunda vez es inevitable en BP, así que se avisa desde la tercera. */
export function avisosJueces(t, ronda, { conflictoPorClub = false } = {}) {
  const vistos = historialJueces(t, ronda.numero);
  const avisos = [];
  for (const d of ronda.debates) {
    if (!d.jueces.length) avisos.push(`${d.sala}: no tiene juez.`);
    for (const jid of [...d.jueces, ...d.trainees]) {
      const juez = buscarJuez(t, jid);
      for (const eid of Object.values(d.equipos)) {
        const eq = buscarEquipo(t, eid);
        const veces = vistos[jid]?.[eid] ?? 0;
        if (hayConflicto(juez, eq, conflictoPorClub)) {
          avisos.push(`${d.sala}: ${juez.nombre} tiene conflicto con ${eq.nombre}.`);
        } else if (veces >= 2 && !ronda.eliminatoria) {
          avisos.push(`${d.sala}: ${juez.nombre} juzga a ${eq.nombre} por ${veces + 1}ª vez.`);
        }
      }
    }
  }
  return avisos;
}
