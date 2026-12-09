// Dónde viven los datos: en el navegador (localStorage) de quien lleva el tab.
// Para pasar el torneo a otro ordenador: Datos > Guardar copia / Abrir copia.

import { normalizar, nuevoEquipo, nuevoJuez, nuevoTorneo } from "../motor/modelo.js";

const CLAVE_TORNEO = "minitab:torneo";
const CLAVE_BORRADOR = "minitab:borrador";

function leer(clave) {
  try {
    const texto = localStorage.getItem(clave);
    return texto ? JSON.parse(texto) : null;
  } catch {
    return null;
  }
}

function escribir(clave, valor) {
  try {
    if (valor === null) localStorage.removeItem(clave);
    else localStorage.setItem(clave, JSON.stringify(valor));
    return true;
  } catch {
    return false;
  }
}

export const cargarTorneo = () => {
  const t = leer(CLAVE_TORNEO);
  return t ? normalizar(t) : null;
};
export const guardarTorneo = (t) => escribir(CLAVE_TORNEO, t);
export const cargarBorrador = () => leer(CLAVE_BORRADOR);
export const guardarBorrador = (b) => escribir(CLAVE_BORRADOR, b);
export const CLAVES = { CLAVE_TORNEO, CLAVE_BORRADOR };

/** Torneo de prueba: 16 equipos, 5 jueces y un trainee. */
export function torneoDeEjemplo() {
  const t = nuevoTorneo("Torneo de ejemplo");
  const nombres = ["Alfa", "Beta", "Gamma", "Delta", "Épsilon", "Zeta", "Eta", "Theta",
    "Iota", "Kappa", "Lambda", "Mu", "Nu", "Xi", "Ómicron", "Pi"];
  nombres.forEach((n, k) => t.equipos.push(nuevoEquipo(`e${k + 1}`, n, [`${n} 1`, `${n} 2`])));
  [4.5, 4, 3, 3, 2].forEach((nivel, k) => t.jueces.push(nuevoJuez(`j${k + 1}`, `Juez ${k + 1}`, nivel)));
  const trainee = nuevoJuez("j6", "Juez 6", 1);
  trainee.trainee = true;
  t.jueces.push(trainee);
  t.jueces[0].conflictos = ["e1"];
  return t;
}
