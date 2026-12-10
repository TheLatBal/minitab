// Utilidades de pantalla compartidas por el panel y la pantalla pública.

import { NOMBRE_POSICION, POSICIONES } from "../motor/modelo.js";

/** Escapa texto para meterlo en HTML (los nombres los escribe la gente). */
export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const ordinal = (n) => `${n}º`;

export const esGobierno = (pos) => pos === "OG" || pos === "CG";

/**
 * Tarjeta de una sala con los cuatro bancos (gobierno a la izquierda, oposición a la
 * derecha, como en la cámara). `contenidoBanco(pos)` devuelve el HTML de cada banco.
 */
export function tarjetaSala({ sala, etiqueta = "", contenidoBanco, pie = "", clase = "", atributos = "", atributosBanco = () => "" }) {
  const banco = (pos) => `
    <div class="banco ${esGobierno(pos) ? "gobierno" : "oposicion"}" title="${NOMBRE_POSICION[pos]}" ${atributosBanco(pos)}>
      <span class="banco-pos">${pos}</span>
      <div class="banco-contenido">${contenidoBanco(pos)}</div>
    </div>`;
  return `
    <article class="sala ${clase}" ${atributos}>
      <header class="sala-cabecera">
        <h3 class="sala-nombre">${esc(sala)}</h3>
        ${etiqueta ? `<span class="sala-etiqueta">${etiqueta}</span>` : ""}
      </header>
      <div class="bancos">${POSICIONES.map(banco).join("")}</div>
      ${pie ? `<footer class="sala-pie">${pie}</footer>` : ""}
    </article>`;
}

export function descargar(nombreArchivo, datos) {
  const blob = new Blob([JSON.stringify(datos, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombreArchivo;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function leerJSON(archivo) {
  return new Promise((ok, mal) => {
    const lector = new FileReader();
    lector.onload = () => {
      try { ok(JSON.parse(lector.result)); } catch { mal(new Error("El archivo no es un JSON válido.")); }
    };
    lector.onerror = () => mal(new Error("No se ha podido leer el archivo."));
    lector.readAsText(archivo);
  });
}
