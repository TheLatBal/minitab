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
  if (t.rondas.some((r) => r.eliminatoria)) throw new Error("Ya se ha jugado la final.");

  const equipos = t.equipos.filter((e) => e.activo);
  if (equipos.length < 4 || equipos.length % 4) {
    throw new Error(`Hay ${equipos.length} equipos activos y en BP hacen falta múltiplos de 4: ` +
      "añade equipos comodín o retira alguno.");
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

/**
 * Final a 4 con los cuatro primeros (clasificación de admin: todas las rondas).
 * metodo "rotacion": a cada finalista, si se puede, la posición que aún no ha hecho.
 * metodo "azar":     posiciones al azar, como hace Tabbycat en eliminatorias.
 */
export function generarFinal(t, { metodo = "rotacion", semilla } = {}) {
  const azar = crearAzar(semilla);
  if (t.rondas.some((r) => r.debates.some((d) => !d.resultado))) {
    throw new Error("Faltan resultados de alguna ronda.");
  }
  const tab = tabEquipos(t);
  if (tab.length < 4) throw new Error("Hacen falta al menos 4 equipos para la final.");
  if (tab.length > 4 && tab[4].puesto <= 4) {
    const empatados = tab.filter((f) => f.puesto === tab[4].puesto).map((f) => f.equipo);
    throw new Error(`Empate en el corte de la final entre ${empatados.join(", ")}: decide a mano.`);
  }
  let orden = tab.slice(0, 4).map((f) => f.id);
  if (metodo === "azar") {
    azar.shuffle(orden);
  } else {
    const estado = estadoEquipos(t);
    const filas = azar.shuffle([0, 1, 2, 3]);
    const C = filas.map((i) => estado[orden[i]].posiciones);
    const nuevo = [null, null, null, null];
    for (const [i, k] of asignar(C)) nuevo[k] = orden[filas[i]];
    orden = nuevo;
  }
  const final = nuevoDebate(azar.choice(t.salas), Object.fromEntries(POSICIONES.map((p, k) => [p, orden[k]])));
  return nuevaRonda(t.rondas.length + 1, [final], true);
}
