// Sorteo BP con power pairing y rotación de posiciones.
//
// Basado en el BPHungarianDrawGenerator de Tabbycat
// (tabbycat/draw/generator/bphungarian.py):
//   - coste de posición: entropía de Rényi con α = 1 (Shannon), exponente 4
//   - algoritmo húngaro con filas y columnas barajadas antes
// Con dos cambios propios:
//   - Quién sube de grupo: solo los equipos que van justo detrás en la clasificación.
//     (Tabbycat, por defecto, deja que el que sube caiga en cualquier sala del grupo.)
//   - noRepetir: que nadie repita posición, moviendo de sala como mucho a `maxSaltos`
//     puestos de donde le toca a cada equipo.
//
// Idea: matriz de costes con equipos en filas y asientos (sala x posición) en
// columnas. Un equipo solo puede sentarse en las salas que le tocan por clasificación;
// dentro de eso, cuesta más una posición cuanto más la ha repetido. El húngaro elige
// el reparto de coste total mínimo.

import { crearAzar } from "./azar.js";
import { estadoEquipos, tabEquipos } from "./clasificacion.js";
import { asignar } from "./hungaro.js";
import { POSICIONES, equipo as buscarEquipo, nuevaRonda, nuevoDebate } from "./modelo.js";

const PROHIBIDO = 1e12;     // en vez de infinito: así el húngaro siempre tiene solución
const PENAL_REPETIR = 1e6;  // con noRepetir: repetir posición es lo último que se acepta...
const PENAL_MOVER = 1e3;    // ...y antes se mueve a algún equipo (por salto², ver saltos())

// --- 1. Qué sala le toca a cada equipo ------------------------------------------------

/**
 * Ordena los puntos de mayor a menor y corta en salas de 4: la sala s ocupa los
 * puestos 4s..4s+3. Los empatados comparten tramo de puestos, así que cualquiera de
 * ellos puede ir a cualquier sala que toque ese tramo (el húngaro decide QUIÉN sube).
 * Devuelve { desde, hasta } (puntos -> primer y último puesto) y el nivel de cada sala
 * (los puntos del primer equipo de su tramo).
 */
export function tramos(puntos) {
  const orden = [...puntos].sort((a, b) => b - a);
  const desde = new Map();
  const hasta = new Map();
  orden.forEach((p, i) => {
    if (!desde.has(p)) desde.set(p, i);
    hasta.set(p, i);
  });
  const niveles = [];
  for (let s = 0; s < orden.length / 4; s++) niveles.push(orden[4 * s]);
  return { desde, hasta, niveles };
}

/**
 * A cuántos equipos se salta uno con `p` puntos si se sienta en la sala s:
 *   0 si la sala le toca por clasificación;
 *   > 0 si sube por delante de equipos con más puntos, o baja por detrás de equipos
 *   con menos. Es la distancia en puestos entre su tramo y la sala.
 */
export function saltos(tr, p, s) {
  const primero = 4 * s;
  const ultimo = 4 * s + 3;
  if (tr.desde.get(p) > ultimo) return tr.desde.get(p) - ultimo;    // sube
  if (tr.hasta.get(p) < primero) return primero - tr.hasta.get(p);  // baja
  return 0;
}

// --- 2. Cuánto "duele" darle a un equipo una posición ------------------------------------
// historial = [veces OG, veces OO, veces CG, veces CO]

const conUnaMas = (historial, pos) => historial.map((x, k) => x + (k === pos ? 1 : 0));

export const COSTES = {
  simple: (pos, h) => h[pos] - Math.min(...h),
  varianza: (pos, h) => {
    const x = conUnaMas(h, pos);
    const media = x.reduce((a, b) => a + b, 0) / 4;
    return x.reduce((a, b) => a + (b - media) ** 2, 0) / 4;
  },
  // n · (2 − H(p)), con p el historial tras sumar esta posición. H en bits (máx. 2).
  renyi: (pos, h) => {
    const x = conUnaMas(h, pos);
    const n = x.reduce((a, b) => a + b, 0);
    const entropia = -x.reduce((s, c) => (c ? s + (c / n) * Math.log2(c / n) : s), 0);
    return (2 - entropia) * n;
  },
};

// --- 3. El sorteo -----------------------------------------------------------------------

/**
 * Genera el BORRADOR de la siguiente ronda (no lo guarda: revísalo y confírmalo).
 *
 * opciones:
 *   noRepetir     (true)  prioridades: 1) nadie repite posición, 2) nadie se mueve de la
 *                         sala que le toca (y si hace falta, lo mínimo), 3) la rotación
 *                         de Tabbycat. Si el power pairing estricto ya permite no repetir,
 *                         sale igual que sin esta opción.
 *   maxSaltos     (1)     con noRepetir: a cuántos equipos se puede saltar como mucho uno
 *                         que se mueve de sala. 0 = power pairing estricto (si no hay más
 *                         remedio, alguien repite); 1 = solo intercambios entre dos equipos
 *                         seguidos en la clasificación; Infinity = sin límite.
 *   flexibilidad  (0)     sin noRepetir: coste por salto² de mover a un equipo de sala
 *                         (también respeta maxSaltos). 0 = power pairing estricto.
 *   coste ("renyi"), exponente (4), penalSubida (0): como en Tabbycat.
 *   semilla               para repetir exactamente el mismo sorteo.
 */
export function generarSorteo(t, opciones = {}) {
  const {
    noRepetir = true, maxSaltos = 1, flexibilidad = 0, coste = "renyi", exponente = 4,
    penalSubida = 0, semilla,
  } = opciones;
  const azar = crearAzar(semilla);

  const pendiente = t.rondas.find((r) => r.debates.some((d) => !d.resultado));
  if (pendiente) throw new Error(`Faltan resultados de la ronda ${pendiente.numero}.`);
  if (t.rondas.some((r) => r.eliminatoria)) throw new Error("Ya han empezado las eliminatorias.");

  const equipos = t.equipos.filter((e) => e.activo);
  if (equipos.length < 4 || equipos.length % 4) {
    throw new Error(`Hay ${equipos.length} equipos disponibles y en BP hacen falta múltiplos de 4: ` +
      "añade equipos comodín o marca como no disponible a alguno.");
  }
  if (equipos.length / 4 > t.salas.length) {
    throw new Error(`Hacen falta ${equipos.length / 4} salas y solo hay ${t.salas.length}.`);
  }

  // Para emparejar se usa TODO, también lo que el público aún no ve.
  const estado = estadoEquipos(t);
  const tr = tramos(equipos.map((e) => estado[e.id].puntos));
  const nSalas = equipos.length / 4;
  const f = COSTES[coste];
  const flex = noRepetir && !flexibilidad ? PENAL_MOVER : flexibilidad;
  const tope = flex > 0 ? maxSaltos : 0;

  const n = equipos.length;
  const C = equipos.map((e) => {
    const est = estado[e.id];
    const fila = new Array(n).fill(PROHIBIDO);
    for (let s = 0; s < nSalas; s++) {
      const salto = saltos(tr, est.puntos, s);
      if (salto > tope) continue;                       // se queda en PROHIBIDO
      let extra = flex * salto * salto;
      if (est.puntos < tr.niveles[s]) extra += est.subidas * penalSubida;
      for (let k = 0; k < 4; k++) {
        let c = f(k, est.posiciones) ** exponente + extra;
        if (noRepetir && est.posiciones[k] > Math.min(...est.posiciones)) c += PENAL_REPETIR;
        fila[4 * s + k] = c;
      }
    }
    return fila;
  });

  // Barajar filas y columnas: entre repartos igual de buenos, sale uno al azar.
  const filas = azar.shuffle([...Array(n).keys()]);
  const columnas = azar.shuffle([...Array(n).keys()]);
  const barajada = filas.map((i) => columnas.map((j) => C[i][j]));

  const asientos = tr.niveles.map(() => [null, null, null, null]);
  for (const [i, j] of asignar(barajada)) {
    const asiento = columnas[j];
    asientos[Math.floor(asiento / 4)][asiento % 4] = equipos[filas[i]];
  }

  // Nombres de sala al azar: que "Aula 1" no sea siempre la de los primeros.
  const nombres = azar.sample(t.salas, nSalas);
  const debates = tr.niveles.map((nivel, s) => nuevoDebate(
    nombres[s],
    Object.fromEntries(POSICIONES.map((pos, k) => [pos, asientos[s][k].id])),
    nivel,
  ));
  const ronda = nuevaRonda(t.rondas.length + 1, debates);
  recalcularMarcas(t, ronda);
  return ronda;
}

/** Recalcula quién sube y quién se ha movido de su sala (p. ej. tras cambios a mano). */
export function recalcularMarcas(t, ronda) {
  if (ronda.eliminatoria) return;
  const estado = estadoEquipos(t);
  const ids = ronda.debates.flatMap((d) => Object.values(d.equipos));
  const tr = tramos(ids.map((id) => estado[id].puntos));
  // ronda.debates está en orden de clasificación (la sala más alta primero)
  ronda.debates.forEach((d, s) => {
    const equipos = Object.values(d.equipos);
    const max = Math.max(...equipos.map((id) => estado[id].puntos));
    d.nivel = tr.niveles[s];
    d.subidos = equipos.filter((id) => estado[id].puntos < max);
    d.fuera_de_grupo = equipos.filter((id) => saltos(tr, estado[id].puntos, s) > 0);
  });
}

/** Lo que conviene mirar antes de confirmar un borrador. */
export function avisosSorteo(t, ronda) {
  const estado = estadoEquipos(t);
  const tr = ronda.eliminatoria ? null
    : tramos(ronda.debates.flatMap((d) => Object.values(d.equipos)).map((id) => estado[id].puntos));
  const avisos = [];
  ronda.debates.forEach((d, s) => {
    POSICIONES.forEach((pos, k) => {
      const id = d.equipos[pos];
      const est = estado[id];
      const nombre = buscarEquipo(t, id).nombre;
      if (est.posiciones[k] > Math.min(...est.posiciones)) avisos.push(`${d.sala}: ${nombre} repite ${pos}.`);
      const salto = tr ? saltos(tr, est.puntos, s) : 0;
      if (salto > 0) {
        const sube = tr.desde.get(est.puntos) > 4 * s + 3;
        const quien = salto === 1 ? "a 1 equipo" : `a ${salto} equipos`;
        avisos.push(sube
          ? `${d.sala}: ${nombre} (${est.puntos} pts) sube a esta sala saltándose ${quien} con más puntos.`
          : `${d.sala}: ${nombre} (${est.puntos} pts) baja a esta sala; se le cuela${salto === 1 ? "" : "n"} ${quien.replace("a ", "")} con menos puntos.`);
      }
    });
  });
  return avisos;
}

// --- 4. Eliminatorias: semifinales y final ----------------------------------------------

/** Empate en el corte: hay que elegir quién pasa entre `candidatos` para `plazas` plazas. */
export class EmpateEnCorte extends Error {
  constructor(candidatos, plazas, cuantos, nombres) {
    super(`Empate en el corte (puesto ${cuantos}) entre ${nombres.join(", ")}: elige quién pasa.`);
    this.candidatos = candidatos;   // ids de los empatados, por orden de clasificación
    this.plazas = plazas;           // cuántos de ellos pasan
  }
}

/**
 * Los `cuantos` primeros de la clasificación de admin (todas las rondas clasificatorias,
 * también las ocultas) entre los equipos DISPONIBLES (campo `activo`). Los comodines no
 * salen en la clasificación, así que tampoco entran. Devuelve sus ids por orden de
 * clasificación y los de los equipos no disponibles que habrían entrado por puesto.
 *
 * Si hay empate en el corte (mismos puntos y misma suma de oradores), lanza
 * EmpateEnCorte salvo que `desempate` diga qué empatados pasan.
 */
export function clasificados(t, cuantos, { desempate = null } = {}) {
  const tab = tabEquipos(t);
  const activo = (f) => buscarEquipo(t, f.id).activo;
  const elegibles = tab.filter(activo);
  if (elegibles.length < cuantos) {
    throw new Error(`Hacen falta al menos ${cuantos} equipos disponibles y hay ${elegibles.length}.`);
  }
  const corte = elegibles[cuantos - 1];
  const empata = (f) => f.puntos === corte.puntos && f.suma_oradores === corte.suma_oradores;
  let ids = elegibles.slice(0, cuantos).map((f) => f.id);
  if (elegibles.length > cuantos && empata(elegibles[cuantos])) {
    const grupo = elegibles.filter(empata);
    const dentro = elegibles.slice(0, elegibles.indexOf(grupo[0]));   // los que pasan seguro
    const plazas = cuantos - dentro.length;
    const elegidos = desempate ? grupo.filter((f) => desempate.includes(f.id)) : [];
    if (elegidos.length !== plazas) {
      throw new EmpateEnCorte(grupo.map((f) => f.id), plazas, cuantos, grupo.map((f) => f.equipo));
    }
    ids = [...dentro, ...elegidos].map((f) => f.id);
  }
  const ultimo = Math.max(...ids.map((id) => tab.findIndex((f) => f.id === id)));
  return {
    ids,
    retirados: tab.slice(0, ultimo).filter((f) => !activo(f)).map((f) => f.id),
  };
}

/** Los 4 que van a la final: los que pasan las semifinales, o los 4 primeros si no hay semis. */
export function finalistas(t, { desempate = null } = {}) {
  const semis = t.rondas.find((r) => r.fase === "semifinales");
  if (!semis) return clasificados(t, 4, { desempate });
  if (semis.debates.some((d) => !d.resultado)) throw new Error("Faltan resultados de las semifinales.");
  const ids = [];
  for (const d of semis.debates) {
    const pasan = POSICIONES.filter((p) => d.resultado.puestos[p] === 1).map((p) => d.equipos[p]);
    if (pasan.length !== 2) throw new Error(`En ${d.sala} tienen que pasar exactamente dos equipos.`);
    for (const id of pasan) {
      if (!buscarEquipo(t, id).activo) {
        throw new Error(`${buscarEquipo(t, id).nombre} pasó las semifinales pero no está disponible: márcalo como ` +
          "disponible en Equipos o cambia en la semifinal quién pasa.");
      }
    }
    ids.push(...pasan);
  }
  return { ids, retirados: [] };
}

/** Veces que cada equipo ha estado en cada posición, contando también las eliminatorias. */
function posicionesTotales(t) {
  const veces = {};
  for (const r of t.rondas) {
    for (const d of r.debates) {
      POSICIONES.forEach((pos, k) => {
        (veces[d.equipos[pos]] ??= [0, 0, 0, 0])[k] += 1;
      });
    }
  }
  return veces;
}

/**
 * Coloca a 4 equipos en los bancos de una sala de eliminatoria.
 * "rotacion": a cada uno, si se puede, la posición que menos ha hecho.
 * "azar":     al azar, como hace Tabbycat en eliminatorias.
 */
function colocarEnSala(t, ids, metodo, azar) {
  if (metodo === "azar") return azar.shuffle([...ids]);
  const veces = posicionesTotales(t);
  const filas = azar.shuffle([0, 1, 2, 3]);
  const C = filas.map((i) => {
    const h = veces[ids[i]] ?? [0, 0, 0, 0];
    return h.map((x) => x - Math.min(...h));
  });
  const orden = [null, null, null, null];
  for (const [i, k] of asignar(C)) orden[k] = ids[filas[i]];
  return orden;
}

function comprobarAntesDeEliminatoria(t) {
  if (t.rondas.some((r) => r.debates.some((d) => !d.resultado))) {
    throw new Error("Faltan resultados de alguna ronda.");
  }
  if (!t.rondas.some((r) => !r.eliminatoria)) throw new Error("Antes hace falta al menos una ronda clasificatoria.");
}

/**
 * Semifinales como Tabbycat (FirstBPEliminationDrawGenerator, "four-way fold"):
 * con los 8 primeros activos, una sala con 1º, 4º, 5º y 8º, y otra con 2º, 3º, 6º y 7º.
 * Pasan dos equipos de cada sala a la final.
 */
export function generarSemifinales(t, { metodo = "rotacion", semilla, desempate = null } = {}) {
  const azar = crearAzar(semilla);
  comprobarAntesDeEliminatoria(t);
  if (t.rondas.some((r) => r.eliminatoria)) throw new Error("Las eliminatorias ya han empezado.");
  const ids = clasificados(t, 8, { desempate }).ids;
  const salas = [[0, 3, 4, 7], [1, 2, 5, 6]].map((puestos) => puestos.map((p) => ids[p]));
  const nombres = azar.sample(t.salas, 2);
  const debates = salas.map((equipos, s) => {
    const orden = colocarEnSala(t, equipos, metodo, azar);
    return nuevoDebate(nombres[s], Object.fromEntries(POSICIONES.map((p, k) => [p, orden[k]])));
  });
  const ronda = nuevaRonda(t.rondas.length + 1, debates, true);
  ronda.fase = "semifinales";
  return ronda;
}

/** Final a 4 (ver finalistas()). metodo: "rotacion" o "azar". */
export function generarFinal(t, { metodo = "rotacion", semilla, desempate = null } = {}) {
  const azar = crearAzar(semilla);
  comprobarAntesDeEliminatoria(t);
  if (t.rondas.some((r) => r.fase === "final")) throw new Error("La final ya está sorteada.");
  if (t.eliminatorias === "semifinales" && !t.rondas.some((r) => r.fase === "semifinales")) {
    throw new Error("Este torneo tiene semifinales: primero hay que sortearlas.");
  }
  const orden = colocarEnSala(t, finalistas(t, { desempate }).ids, metodo, azar);
  const final = nuevoDebate(azar.choice(t.salas), Object.fromEntries(POSICIONES.map((p, k) => [p, orden[k]])));
  const ronda = nuevaRonda(t.rondas.length + 1, [final], true);
  ronda.fase = "final";
  return ronda;
}
