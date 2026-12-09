// Sorteo BP con power pairing y rotación de posiciones.
//
// Copia del BPHungarianDrawGenerator de Tabbycat
// (tabbycat/draw/generator/bphungarian.py) con sus opciones por defecto:
//   - los que suben pueden caer en cualquier sala del grupo de arriba
//   - coste de posición: entropía de Rényi con α = 1 (Shannon), exponente 4
//   - algoritmo húngaro con filas y columnas barajadas antes
// Y una opción propia, noRepetir, para que nadie repita posición.
//
// Idea: matriz de costes con equipos en filas y asientos (sala x posición) en
// columnas. Un equipo solo puede sentarse en salas de su grupo de puntos; dentro
// de eso, cuesta más una posición cuanto más la ha repetido. El húngaro elige el
// reparto de coste total mínimo.

import { crearAzar } from "./azar.js";
import { estadoEquipos, tabEquipos } from "./clasificacion.js";
import { asignar } from "./hungaro.js";
import { POSICIONES, equipo as buscarEquipo, nuevaRonda, nuevoDebate } from "./modelo.js";

const PROHIBIDO = 1e12;     // en vez de infinito: así el húngaro siempre tiene solución
const PENAL_REPETIR = 1e6;  // con noRepetir: repetir posición es lo último que se acepta...
const PENAL_MOVER = 1e3;    // ...y antes se cambia a algún equipo de sala (por punto de distancia)

// --- 1. Qué grupos de puntos caben en cada sala --------------------------------------

/**
 * Devuelve [nivel, Set(puntos permitidos)] por sala, de la más alta a la más baja.
 * Si un grupo no llena salas de 4, se completa con equipos del grupo de abajo: esas
 * salas admiten los dos valores de puntos y el húngaro decide QUIÉN sube.
 */
export function definirSalas(puntos) {
  const cuantos = new Map();
  for (const p of puntos) cuantos.set(p, (cuantos.get(p) ?? 0) + 1);
  const salas = [];
  let permitidos = new Set();
  let n = 0;
  let nivel = null;
  let faltan = 0;
  for (const p of [...cuantos.keys()].sort((a, b) => b - a)) {
    if (faltan < cuantos.get(p)) {          // este grupo basta para completar el de arriba
      if (faltan) {
        permitidos.add(p);
        cuantos.set(p, cuantos.get(p) - faltan);
        n += faltan;
      }
      for (let k = 0; k < n / 4; k++) salas.push([nivel, permitidos]);
      n = 0; permitidos = new Set(); nivel = null;
    }
    if (cuantos.get(p) > 0) {               // el resto del grupo abre (o se suma a) uno nuevo
      permitidos.add(p);
      if (nivel === null) nivel = p;
    }
    n += cuantos.get(p);
    faltan = (4 - (n % 4)) % 4;
  }
  for (let k = 0; k < n / 4; k++) salas.push([nivel, permitidos]);
  return salas;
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
 *   noRepetir     (true)  prioridades: 1) nadie repite posición, 2) nadie sale de su
 *                         grupo (y si hace falta, lo mínimo), 3) la rotación de Tabbycat.
 *                         Si el power pairing estricto ya permite no repetir, sale igual.
 *   flexibilidad  (0)     sin noRepetir: coste por punto de distancia de sentar a un
 *                         equipo fuera de su grupo. 0 = power pairing estricto.
 *   coste ("renyi"), exponente (4), penalSubida (0): como en Tabbycat.
 *   semilla               para repetir exactamente el mismo sorteo.
 */
export function generarSorteo(t, opciones = {}) {
  const {
    noRepetir = true, flexibilidad = 0, coste = "renyi", exponente = 4,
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
  const salas = definirSalas(equipos.map((e) => estado[e.id].puntos));
  const f = COSTES[coste];
  const flex = noRepetir && !flexibilidad ? PENAL_MOVER : flexibilidad;

  const n = equipos.length;
  const C = equipos.map((e) => {
    const est = estado[e.id];
    const fila = new Array(n).fill(PROHIBIDO);
    salas.forEach(([nivel, permitidos], s) => {
      let extra;
      if (permitidos.has(est.puntos)) extra = 0;
      else if (flex > 0) extra = flex * Math.min(...[...permitidos].map((p) => Math.abs(est.puntos - p)));
      else return;                                     // se queda en PROHIBIDO
      if (est.puntos < nivel) extra += est.subidas * penalSubida;
      for (let k = 0; k < 4; k++) {
        let c = f(k, est.posiciones) ** exponente + extra;
        if (noRepetir && est.posiciones[k] > Math.min(...est.posiciones)) c += PENAL_REPETIR;
        fila[4 * s + k] = c;
      }
    });
    return fila;
  });

  // Barajar filas y columnas: entre repartos igual de buenos, sale uno al azar.
  const filas = azar.shuffle([...Array(n).keys()]);
  const columnas = azar.shuffle([...Array(n).keys()]);
  const barajada = filas.map((i) => columnas.map((j) => C[i][j]));

  const asientos = salas.map(() => [null, null, null, null]);
  for (const [i, j] of asignar(barajada)) {
    const asiento = columnas[j];
    asientos[Math.floor(asiento / 4)][asiento % 4] = equipos[filas[i]];
  }

  // Nombres de sala al azar: que "Aula 1" no sea siempre la de los primeros.
  const nombres = azar.sample(t.salas, salas.length);
  const debates = salas.map(([nivel], s) => nuevoDebate(
    nombres[s],
    Object.fromEntries(POSICIONES.map((pos, k) => [pos, asientos[s][k].id])),
    nivel,
  ));
  const ronda = nuevaRonda(t.rondas.length + 1, debates);
  recalcularMarcas(t, ronda);
  return ronda;
}

/** Recalcula quién sube y quién está fuera de su grupo (p. ej. tras cambios a mano). */
export function recalcularMarcas(t, ronda) {
  if (ronda.eliminatoria) return;
  const estado = estadoEquipos(t);
  const ids = ronda.debates.flatMap((d) => Object.values(d.equipos));
  const salas = definirSalas(ids.map((id) => estado[id].puntos));
  // ronda.debates está en orden de grupo (de arriba abajo), igual que salas
  ronda.debates.forEach((d, s) => {
    const permitidos = salas[s][1];
    const puntos = Object.values(d.equipos).map((id) => estado[id].puntos);
    const max = Math.max(...puntos);
    d.nivel = salas[s][0];
    d.subidos = Object.values(d.equipos).filter((id) => estado[id].puntos < max);
    d.fuera_de_grupo = Object.values(d.equipos).filter((id) => !permitidos.has(estado[id].puntos));
  });
}

/** Lo que conviene mirar antes de confirmar un borrador. */
export function avisosSorteo(t, ronda) {
  const estado = estadoEquipos(t);
  const avisos = [];
  for (const d of ronda.debates) {
    POSICIONES.forEach((pos, k) => {
      const id = d.equipos[pos];
      const est = estado[id];
      const nombre = buscarEquipo(t, id).nombre;
      if (est.posiciones[k] > Math.min(...est.posiciones)) avisos.push(`${d.sala}: ${nombre} repite ${pos}.`);
      if (d.fuera_de_grupo.includes(id)) {
        avisos.push(`${d.sala}: ${nombre} (${est.puntos} pts) juega fuera de su grupo (sala de ${d.nivel} pts).`);
      }
    });
  }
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
