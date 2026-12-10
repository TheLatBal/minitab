// Pantalla pública: el sorteo de la última ronda y lo que se haya publicado.
//
//   publico.html          lee publico.json (lo que subes al repositorio)
//   publico.html?local    lee el torneo de este navegador y se actualiza sola (para proyectar)

import { cargarTorneo } from "./app/almacen.js";
import { esc, ordinal, tarjetaSala } from "./app/ui.js";
import { vistaPublica } from "./motor/index.js";

const local = new URLSearchParams(location.search).has("local");
const contenido = document.getElementById("contenido");

async function obtener() {
  if (local) {
    const t = cargarTorneo();
    return t ? vistaPublica(t) : null;
  }
  const r = await fetch("publico.json", { cache: "no-store" });
  if (!r.ok) throw new Error("No se ha encontrado publico.json.");
  return r.json();
}

function bancoPublico(d, pos) {
  let html = `<span class="equipo-nombre">${esc(d.equipos[pos])}</span>`;
  if (d.ganador && d.ganador === d.equipos[pos]) html += `<span class="puesto p1">Gana la final</span>`;
  if (d.pasan?.includes(d.equipos[pos])) html += `<span class="puesto p1">Pasa a la final</span>`;
  const res = d.resultado?.[pos];
  if (res) {
    html += `<span class="puesto p${res.puesto}">${ordinal(res.puesto)}</span>`;
    if (res.oradores) html += `<span class="notas">${res.oradores.map(([n, p]) => `${esc(n)} ${p}`).join(", ")}</span>`;
  }
  return html;
}

function piePublico(d) {
  if (!d.jueces.length) return "";
  const lineas = [`<div class="jueces-linea"><span class="rol">Preside</span> <span class="juez presidente">${esc(d.jueces[0])}</span></div>`];
  if (d.jueces.length > 1) {
    lineas.push(`<div class="jueces-linea"><span class="rol">Panel</span> ${d.jueces.slice(1).map((j) => `<span class="juez">${esc(j)}</span>`).join("")}</div>`);
  }
  if (d.trainees.length) {
    lineas.push(`<div class="jueces-linea"><span class="rol">Trainee</span> ${d.trainees.map((j) => `<span class="juez trainee">${esc(j)}</span>`).join("")}</div>`);
  }
  return `<div class="jueces">${lineas.join("")}</div>`;
}

const tituloRonda = (r) => (typeof r.ronda === "string" ? r.ronda : `Ronda ${r.ronda}`);

const salas = (r) => `<div class="salas">${r.debates.map((d) => tarjetaSala({
  sala: d.sala,
  contenidoBanco: (pos) => bancoPublico(d, pos),
  pie: piePublico(d),
  clase: d.resultado || d.ganador || d.pasan ? "con-resultado" : "",
})).join("")}</div>`;

function tablaEquipos(filas) {
  const sumas = filas.some((f) => f.suma_oradores !== undefined);
  return `
    <section class="bloque">
      <h2>Clasificación de equipos</h2>
      <div class="tabla-scroll"><table class="tabla clasificacion">
        <thead><tr><th class="num">Puesto</th><th>Equipo</th><th class="num">Puntos</th>${sumas ? `<th class="num">Suma de oradores</th>` : ""}</tr></thead>
        <tbody>${filas.map((f) => `<tr><td class="num">${f.puesto}</td><td>${esc(f.equipo)}</td>
          <td class="num fuerte">${f.puntos}</td>${sumas ? `<td class="num">${f.suma_oradores}</td>` : ""}</tr>`).join("")}</tbody>
      </table></div>
    </section>`;
}

function tablaOradores(filas) {
  return `
    <section class="bloque">
      <h2>Clasificación de oradores</h2>
      <div class="tabla-scroll"><table class="tabla clasificacion">
        <thead><tr><th class="num">Puesto</th><th>Orador</th><th>Equipo</th><th class="num">Total</th><th class="num">Media</th></tr></thead>
        <tbody>${filas.map((f) => `<tr><td class="num">${f.puesto}</td><td>${esc(f.orador)}</td><td>${esc(f.equipo)}</td>
          <td class="num fuerte">${f.total}</td><td class="num">${f.media}</td></tr>`).join("")}</tbody>
      </table></div>
    </section>`;
}

function render(v) {
  document.getElementById("titulo-torneo").textContent = v?.torneo ?? "minitab";
  document.title = v?.torneo ?? "minitab";
  const hora = v?.actualizado
    ? new Date(v.actualizado).toLocaleString("es-ES", { weekday: "long", hour: "2-digit", minute: "2-digit" })
    : "";
  document.getElementById("actualizado").textContent = local ? "En directo desde este ordenador" : (hora ? `Actualizado el ${hora}` : "");

  if (!v || !v.rondas.length) {
    contenido.innerHTML = `<p class="vacio grande">Todavía no se ha publicado ningún sorteo.</p>
      ${v?.tab_equipos ? tablaEquipos(v.tab_equipos) : ""}`;
    return;
  }
  const [ultima, ...anteriores] = [...v.rondas].reverse();
  contenido.innerHTML = `
    <section class="bloque ronda-actual">
      <h2>${tituloRonda(ultima)}</h2>
      ${salas(ultima)}
    </section>
    ${v.tab_equipos ? tablaEquipos(v.tab_equipos) : ""}
    ${v.tab_oradores ? tablaOradores(v.tab_oradores) : ""}
    ${anteriores.map((r) => `
      <details class="bloque ronda-anterior">
        <summary><h2>${tituloRonda(r)}</h2></summary>
        ${salas(r)}
      </details>`).join("")}`;
}

async function actualizar() {
  try {
    render(await obtener());
  } catch (e) {
    contenido.innerHTML = `<p class="vacio grande">${esc(e.message)} Si acabas de subirlo, espera un par de minutos y recarga.</p>`;
  }
}

document.getElementById("proyector").addEventListener("click", (ev) => {
  const activo = document.body.classList.toggle("proyector");
  ev.currentTarget.setAttribute("aria-pressed", activo);
});

if (local) window.addEventListener("storage", actualizar);   // cambios hechos en el panel
else setInterval(actualizar, 60_000);                          // la web: mira cada minuto

actualizar();
