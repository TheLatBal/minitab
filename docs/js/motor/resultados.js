// Entrada de resultados de un debate BP, con las comprobaciones de una mesa de tab.

import { POSICIONES, equipo as buscarEquipo } from "./modelo.js";

export class ResultadoInvalido extends Error {}

/**
 * Valida y guarda el resultado de un debate.
 *   puestos:      { OG: 2, OO: 1, CG: 4, CO: 3 }
 *   puntuaciones: { OG: [75, 76], ... }  en orden de discurso
 *   oradores:     { OG: [idOrador1, idOrador2], ... }  (opcional: por defecto, el
 *                 orden en que están apuntados en el equipo)
 */
export function registrarResultado(t, debate, puestos, puntuaciones, oradores = null,
  { permitirVictoriaConMenosPuntos = false } = {}) {
  const valores = POSICIONES.map((p) => Number(puestos[p])).sort();
  if (valores.join() !== "1,2,3,4") {
    throw new ResultadoInvalido("Los puestos tienen que ser 1, 2, 3 y 4, uno por banco.");
  }
  oradores ??= Object.fromEntries(POSICIONES.map((pos) =>
    [pos, buscarEquipo(t, debate.equipos[pos]).oradores.slice(0, 2).map((o) => o.id)]));

  for (const pos of POSICIONES) {
    const notas = puntuaciones[pos] ?? [];
    const eq = buscarEquipo(t, debate.equipos[pos]);
    if (notas.length !== 2 || (oradores[pos] ?? []).length !== 2) {
      throw new ResultadoInvalido(`${pos}: hacen falta dos oradores y dos puntuaciones.`);
    }
    if (oradores[pos].some((oid) => !eq.oradores.some((o) => o.id === oid))) {
      throw new ResultadoInvalido(`${pos}: hay oradores que no son de ${eq.nombre}.`);
    }
    for (const n of notas) {
      if (typeof n !== "number" || Number.isNaN(n) || n < t.punt_min || n > t.punt_max) {
        throw new ResultadoInvalido(`${pos} (${eq.nombre}): la puntuación ${n} está fuera de ` +
          `[${t.punt_min}, ${t.punt_max}].`);
      }
    }
  }

  // Coherencia: el equipo que queda mejor tiene que sumar más puntos de orador.
  const total = (pos) => puntuaciones[pos][0] + puntuaciones[pos][1];
  const porPuesto = [...POSICIONES].sort((a, b) => puestos[a] - puestos[b]);
  if (!permitirVictoriaConMenosPuntos) {
    for (let k = 0; k < 3; k++) {
      const [mejor, peor] = [porPuesto[k], porPuesto[k + 1]];
      if (total(mejor) <= total(peor)) {
        throw new ResultadoInvalido(
          `${mejor} queda ${puestos[mejor]}º con ${total(mejor)} puntos de orador, pero ${peor} queda ` +
          `${puestos[peor]}º con ${total(peor)}. En BP el orden de puestos y de sumas tiene que coincidir.`);
      }
    }
  }

  debate.resultado = {
    puestos: Object.fromEntries(POSICIONES.map((p) => [p, Number(puestos[p])])),
    puntuaciones: Object.fromEntries(POSICIONES.map((p) => [p, [...puntuaciones[p]]])),
    oradores: Object.fromEntries(POSICIONES.map((p) => [p, [...oradores[p]]])),
  };
  return debate.resultado;
}

/** Para la final: solo se apunta quién gana. */
export function registrarGanador(t, debate, posicionGanadora) {
  if (!POSICIONES.includes(posicionGanadora)) {
    throw new ResultadoInvalido(`La posición tiene que ser una de ${POSICIONES.join(", ")}.`);
  }
  debate.resultado = {
    puestos: Object.fromEntries(POSICIONES.map((p) => [p, p === posicionGanadora ? 1 : 2])),
    puntuaciones: {}, oradores: {},
  };
  return debate.resultado;
}

/** Para las semifinales: los dos equipos (por posición) que pasan a la final. */
export function registrarClasificados(t, debate, posicionesQuePasan) {
  const pasan = [...new Set(posicionesQuePasan)];
  if (pasan.length !== 2 || !pasan.every((p) => POSICIONES.includes(p))) {
    throw new ResultadoInvalido("Tienen que pasar exactamente dos equipos.");
  }
  debate.resultado = {
    puestos: Object.fromEntries(POSICIONES.map((p) => [p, pasan.includes(p) ? 1 : 2])),
    puntuaciones: {}, oradores: {},
  };
  return debate.resultado;
}
