// Modelo de datos de minitab (BP).
//
// Regla de oro: en el torneo solo se guardan HECHOS (quién debatió en qué posición,
// qué puestos y puntuaciones dieron los jueces, quién juzgó dónde). Todo lo derivado
// (clasificación, historial de posiciones, subidas, equipos vistos por cada juez) se
// calcula en clasificacion.js. Por eso "oculto / visible" es solo un filtro al leer.
//
// El JSON tiene el mismo formato que la versión en Python (modelo.py).

export const POSICIONES = ["OG", "OO", "CG", "CO"];
export const NOMBRE_POSICION = {
  OG: "Gobierno de apertura", OO: "Oposición de apertura",
  CG: "Gobierno de cierre", CO: "Oposición de cierre",
};
export const PUNTOS_POR_PUESTO = { 1: 3, 2: 2, 3: 1, 4: 0 };

export function nuevoTorneo(nombre = "Torneo del club") {
  return {
    nombre,
    salas: ["Aula 1", "Aula 2", "Aula 3", "Aula 4", "Aula 5"],
    equipos: [],
    jueces: [],
    rondas: [],
    punt_min: 50,
    punt_max: 100,
    eliminatorias: "final",   // "final": final con los 4 primeros; "semifinales": semis con los 8 primeros y final
    puntuaciones_oradores_publicas: false,
    tab_equipos_publico: false,
    tab_oradores_publico: false,
    top_oradores: null,
    desempates: [],   // empates decididos a mano (ver clasificacion.js)
  };
}

export function nuevoEquipo(id, nombre, oradores, club = "") {
  return {
    id, nombre, club,
    oradores: oradores.map((o, k) => ({ id: `${id}o${k + 1}`, nombre: o })),
    comodin: false,  // equipo de relleno: debate, pero no sale en las clasificaciones
    activo: true,    // false si se retira: deja de entrar en los sorteos
  };
}

export function nuevoJuez(id, nombre, nivel = 2.5, club = "") {
  return {
    id, nombre, nivel, club,
    trainee: false,    // en prácticas: acompaña al panel pero no vota
    conflictos: [],    // ids de equipos que no puede juzgar
    disponible: true,  // ponlo a false si no está en esa ronda
  };
}

export function nuevoDebate(sala, equipos, nivel = 0) {
  return {
    sala, equipos, nivel,
    subidos: [], fuera_de_grupo: [],
    importancia: null,   // 1-5 para repartir jueces; null = automática según el grupo
    jueces: [], trainees: [],
    resultado: null,
  };
}

export function nuevaRonda(numero, debates, eliminatoria = false) {
  // fase: null en las clasificatorias; "semifinales" o "final" en las eliminatorias
  return { numero, debates, sorteo_publicado: false, resultados_publicados: false, eliminatoria, fase: null };
}

/** Nombre de una ronda para enseñarlo: "Ronda 2", "Semifinales", "Final". */
export const nombreRonda = (r) =>
  r.fase === "semifinales" ? "Semifinales" : r.eliminatoria ? "Final" : `Ronda ${r.numero}`;

/** Id nuevo con un prefijo: "e17k3x". Lleva tres letras al azar para que dos personas
 *  que añaden a la vez desde Drive (cada una en su ordenador) no creen el mismo id. */
export function nuevoId(lista, prefijo) {
  const usados = new Set(lista.map((x) => x.id));
  let id;
  do id = `${prefijo}${lista.length + 1}${Math.random().toString(36).slice(2, 5)}`;
  while (usados.has(id));
  return id;
}

// --- búsquedas --------------------------------------------------------------------

export const equipo = (t, id) => t.equipos.find((e) => e.id === id);
export const juez = (t, id) => t.jueces.find((j) => j.id === id);
export function orador(t, id) {
  for (const e of t.equipos) {
    const o = e.oradores.find((o) => o.id === id);
    if (o) return [o, e];
  }
  return [undefined, undefined];
}

/** ¿Ha debatido ya este equipo? (entonces no se puede borrar, solo retirar) */
export const equipoHaDebatido = (t, id) =>
  t.rondas.some((r) => r.debates.some((d) => Object.values(d.equipos).includes(id)));
export const juezHaJuzgado = (t, id) =>
  t.rondas.some((r) => r.debates.some((d) => d.jueces.includes(id) || d.trainees.includes(id)));

/** Rellena los campos que falten (p. ej. al importar un JSON de una versión anterior). */
export function normalizar(t) {
  const base = nuevoTorneo(t.nombre ?? "Torneo");
  const out = { ...base, ...t };
  out.desempates = (t.desempates ?? []).map((d) => ({ ...d, grupo: [...d.grupo], orden: [...d.orden] }));
  out.equipos = (t.equipos ?? []).map((e) => ({ club: "", comodin: false, activo: true, ...e }));
  out.jueces = (t.jueces ?? []).map((j) => ({
    nivel: 2.5, club: "", trainee: false, conflictos: [], disponible: true, ...j,
  }));
  out.rondas = (t.rondas ?? []).map((r) => ({
    sorteo_publicado: false, resultados_publicados: false, eliminatoria: false, ...r,
    fase: r.fase ?? (r.eliminatoria ? "final" : null),
    debates: r.debates.map((d) => ({
      nivel: 0, subidos: [], fuera_de_grupo: [], importancia: null,
      jueces: [], trainees: [], resultado: null, ...d,
    })),
  }));
  return out;
}
