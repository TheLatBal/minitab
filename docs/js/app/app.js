// Panel de administración de minitab. Todo pasa en el navegador: no hay servidor.

import * as M from "../motor/index.js";
import { cargarBorrador, cargarTorneo, guardarBorrador, guardarTorneo, torneoDeEjemplo } from "./almacen.js";
import { activarArrastre } from "./arrastrar.js";
import { descargar, esc, leerJSON, ordinal, tarjetaSala } from "./ui.js";

const { POSICIONES } = M;
const PESTANAS = ["torneo", "equipos", "jueces", "rondas", "clasificacion", "datos"];

// --- estado de la pantalla -------------------------------------------------------------

let t = cargarTorneo() ?? M.nuevoTorneo();
let borrador = cargarBorrador();      // { ronda, avisos }: sorteo aún sin confirmar
let seleccion = null;                 // { tipo: "equipo", d, pos } o { tipo: "juez", id }
let editando = null;                  // "numeroRonda:indiceDebate" del resultado abierto
let intento = null;                   // valores del último intento fallido de guardar resultado
let errorResultado = null;
let verComoPublico = false;
let empate = null;                    // { fase, metodo, candidatos, plazas, error }: empate en el corte por resolver
let maxSaltos = 1;                    // a cuántos equipos se puede saltar quien cambia de sala
let mensaje = null;
let temporizadorMensaje = null;

const contenido = document.getElementById("contenido");

const pestanaActual = () => {
  const p = location.hash.slice(1);
  return PESTANAS.includes(p) ? p : "torneo";
};

function guardar() {
  const ok = guardarTorneo(t) && guardarBorrador(borrador);
  if (!ok) avisar("error", "Este navegador no deja guardar. Descarga una copia en Datos antes de cerrar.");
}

function avisar(tipo, texto) {
  mensaje = { tipo, texto };
  pintarMensaje();
  clearTimeout(temporizadorMensaje);
  if (tipo === "ok") temporizadorMensaje = setTimeout(() => { mensaje = null; pintarMensaje(); }, 5000);
}

function pintarMensaje() {
  const caja = document.getElementById("mensaje");
  if (!mensaje) { caja.hidden = true; caja.innerHTML = ""; return; }
  caja.hidden = false;
  caja.className = `mensaje ${mensaje.tipo}`;
  caja.innerHTML = `<p>${esc(mensaje.texto)}</p>
    <button type="button" class="boton-texto" data-accion="cerrar-mensaje">Cerrar</button>`;
}

function render() {
  const p = pestanaActual();
  document.querySelectorAll("[data-pestana]").forEach((a) => {
    if (a.dataset.pestana === p) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  document.getElementById("titulo-torneo").textContent = t.nombre;
  document.title = `${t.nombre} | minitab`;
  contenido.innerHTML = VISTAS[p]();
  pintarMensaje();
}

// --- utilidades ------------------------------------------------------------------------

const nombreEquipo = (id) => M.equipo(t, id)?.nombre ?? "?";
const nombreJuez = (id) => M.juez(t, id)?.nombre ?? "?";
const checked = (v) => (v ? "checked" : "");
const ultimaRonda = () => t.rondas.at(-1);
const hayFinal = () => t.rondas.some((r) => r.eliminatoria);

function resumenTorneo() {
  const activos = t.equipos.filter((e) => e.activo).length;
  const votan = t.jueces.filter((j) => j.disponible && !j.trainee).length;
  const salas = Math.floor(activos / 4);
  const partes = [`${activos} equipos disponibles`];
  if (activos % 4) partes.push(`faltan ${4 - (activos % 4)} para llenar salas de 4 (añade equipos comodín)`);
  else if (activos) partes.push(`${salas} salas`);
  partes.push(`${votan} jueces disponibles que pueden presidir`);
  if (salas && votan < salas) partes.push(`hacen falta al menos ${salas}`);
  if (salas > t.salas.length) partes.push(`solo hay ${t.salas.length} aulas apuntadas`);
  return partes.join(", ") + ".";
}

// --- pestaña: torneo ---------------------------------------------------------------------

function vistaTorneo() {
  const casilla = (campo, texto) => `
    <label class="casilla"><input type="checkbox" data-campo="torneo:${campo}" ${checked(t[campo])}> ${texto}</label>`;
  return `
    <section class="bloque">
      <h2>Torneo</h2>
      <div class="campos">
        <label>Nombre del torneo <input data-campo="torneo:nombre" value="${esc(t.nombre)}"></label>
        <label>Aulas, una por línea <textarea data-campo="torneo:salas" rows="5">${esc(t.salas.join("\n"))}</textarea></label>
        <div class="fila">
          <label>Puntuación mínima de orador <input type="number" data-campo="torneo:punt_min" value="${t.punt_min}"></label>
          <label>Puntuación máxima <input type="number" data-campo="torneo:punt_max" value="${t.punt_max}"></label>
        </div>
      </div>
      <p class="resumen" id="resumen">${esc(resumenTorneo())}</p>
    </section>
    <section class="bloque">
      <h2>Eliminatorias</h2>
      <div class="campos">
        <label>Después de las rondas clasificatorias
          <select data-campo="torneo:eliminatorias">
            <option value="final" ${t.eliminatorias !== "semifinales" ? "selected" : ""}>Final con los 4 primeros</option>
            <option value="semifinales" ${t.eliminatorias === "semifinales" ? "selected" : ""}>Semifinales con los 8 primeros, y final</option>
          </select>
        </label>
      </div>
      <p class="ayuda">Las semifinales se cruzan como en Tabbycat: 1º, 4º, 5º y 8º en una sala; 2º, 3º, 6º y 7º en la otra.
        Cuentan solo los equipos disponibles. Pasan dos equipos de cada semifinal y la final la juegan esos cuatro.</p>
    </section>
    <section class="bloque">
      <h2>Qué ve el público</h2>
      <p class="ayuda">El sorteo y los resultados de cada ronda se publican desde Rondas. Aquí decides el resto.</p>
      <div class="campos">
        ${casilla("puntuaciones_oradores_publicas", "Puntos de orador de cada debate")}
        ${casilla("tab_equipos_publico", "Clasificación de equipos")}
        ${casilla("tab_oradores_publico", "Clasificación de oradores")}
        <label class="corto">Mostrar solo los primeros oradores
          <input type="number" min="1" data-campo="torneo:top_oradores" value="${t.top_oradores ?? ""}" placeholder="Todos">
        </label>
      </div>
      <p class="ayuda">Las clasificaciones públicas solo cuentan las rondas con los resultados publicados.
        Si no publicas los de una ronda, es una ronda silenciosa.</p>
    </section>`;
}

// --- pestaña: equipos --------------------------------------------------------------------

function vistaEquipos() {
  const filas = t.equipos.map((e) => `
    <tr class="${e.activo ? "" : "apagado"}">
      <td><input data-campo="equipo:nombre" data-id="${e.id}" value="${esc(e.nombre)}" aria-label="Nombre del equipo"></td>
      <td><input data-campo="equipo:orador0" data-id="${e.id}" value="${esc(e.oradores[0]?.nombre)}" aria-label="Primer orador"></td>
      <td><input data-campo="equipo:orador1" data-id="${e.id}" value="${esc(e.oradores[1]?.nombre)}" aria-label="Segundo orador"></td>
      <td><input data-campo="equipo:club" data-id="${e.id}" value="${esc(e.club)}" aria-label="Club"></td>
      <td class="centro"><input type="checkbox" data-campo="equipo:comodin" data-id="${e.id}" ${checked(e.comodin)} aria-label="Comodín"></td>
      <td class="centro"><input type="checkbox" data-campo="equipo:activo" data-id="${e.id}" ${checked(e.activo)} aria-label="Disponible"></td>
      <td><button type="button" class="boton-texto peligro" data-accion="borrar-equipo" data-id="${e.id}">Borrar</button></td>
    </tr>`).join("");
  return `
    <section class="bloque">
      <h2>Equipos</h2>
      <form class="formulario-linea" data-accion="anadir-equipo">
        <label>Equipo <input name="nombre" required></label>
        <label>Primer orador <input name="orador1"></label>
        <label>Segundo orador <input name="orador2"></label>
        <label>Club <input name="club" placeholder="Opcional"></label>
        <button class="boton primario">Añadir equipo</button>
      </form>
      <details class="desplegable">
        <summary>Pegar una lista de equipos</summary>
        <form data-accion="pegar-equipos">
          <p class="ayuda">Un equipo por línea: <code>Equipo; Primer orador; Segundo orador; Club</code>. El club es opcional.</p>
          <textarea name="lista" rows="6"></textarea>
          <button class="boton">Añadir todos</button>
        </form>
      </details>
      <p class="resumen" id="resumen">${esc(resumenTorneo())}</p>
      ${t.equipos.length ? `
      <div class="tabla-scroll">
        <table class="tabla editable">
          <thead><tr><th>Equipo</th><th>Primer orador</th><th>Segundo orador</th><th>Club</th>
            <th class="centro" title="Equipo de relleno: debate pero no sale en las clasificaciones">Comodín</th>
            <th class="centro" title="Desmárcalo si el equipo no está: no entra en ningún sorteo, tampoco en la final">Disponible</th><th></th></tr></thead>
          <tbody>${filas}</tbody>
        </table>
      </div>` : `<p class="vacio">Añade los equipos con el formulario de arriba o pega una lista.</p>`}
      <p class="ayuda">Un comodín es un equipo de relleno para llegar a múltiplo de 4: debate pero no sale en las clasificaciones.
        Si un equipo ya no está, desmarca Disponible: no entra en ningún sorteo (tampoco semifinales ni final),
        pero sigue en la clasificación.
        Solo se pueden borrar equipos que aún no han debatido.</p>
    </section>`;
}

function crearEquipo(nombre, orador1, orador2, club) {
  nombre = nombre.trim();
  if (!nombre) return "Falta el nombre del equipo.";
  if (t.equipos.some((e) => e.nombre.toLowerCase() === nombre.toLowerCase())) return `Ya hay un equipo llamado ${nombre}.`;
  const id = M.nuevoId(t.equipos, "e");
  t.equipos.push(M.nuevoEquipo(id, nombre, [orador1?.trim() || `${nombre} 1`, orador2?.trim() || `${nombre} 2`], club?.trim() ?? ""));
  return null;
}

// --- pestaña: jueces ---------------------------------------------------------------------

function vistaJueces() {
  const filas = t.jueces.map((j) => {
    const nombres = j.conflictos.map(nombreEquipo);
    const checks = t.equipos.map((e) => `
      <label class="casilla"><input type="checkbox" data-campo="juez:conflicto" data-id="${j.id}" data-equipo="${e.id}"
        ${checked(j.conflictos.includes(e.id))}> ${esc(e.nombre)}</label>`).join("");
    return `
    <tr class="${j.disponible ? "" : "apagado"}">
      <td><input data-campo="juez:nombre" data-id="${j.id}" value="${esc(j.nombre)}" aria-label="Nombre"></td>
      <td><input type="number" min="0" max="5" step="0.5" class="numero" data-campo="juez:nivel" data-id="${j.id}" value="${j.nivel}" aria-label="Nivel"></td>
      <td><input data-campo="juez:club" data-id="${j.id}" value="${esc(j.club)}" aria-label="Club"></td>
      <td class="centro"><input type="checkbox" data-campo="juez:trainee" data-id="${j.id}" ${checked(j.trainee)} aria-label="Trainee"></td>
      <td class="centro"><input type="checkbox" data-campo="juez:disponible" data-id="${j.id}" ${checked(j.disponible)} aria-label="Disponible"></td>
      <td>
        <details class="conflictos">
          <summary>${nombres.length ? esc(nombres.join(", ")) : "Ninguno"}</summary>
          <div class="lista-casillas">${checks || "<p class='ayuda'>Aún no hay equipos.</p>"}</div>
        </details>
      </td>
      <td><button type="button" class="boton-texto peligro" data-accion="borrar-juez" data-id="${j.id}">Borrar</button></td>
    </tr>`;
  }).join("");
  return `
    <section class="bloque">
      <h2>Jueces</h2>
      <form class="formulario-linea" data-accion="anadir-juez">
        <label>Nombre <input name="nombre" required></label>
        <label>Nivel (0-5) <input name="nivel" type="number" min="0" max="5" step="0.5" value="3" class="numero"></label>
        <label>Club <input name="club" placeholder="Opcional"></label>
        <label class="casilla"><input type="checkbox" name="trainee"> Trainee</label>
        <button class="boton primario">Añadir juez</button>
      </form>
      <details class="desplegable">
        <summary>Pegar una lista de jueces</summary>
        <form data-accion="pegar-jueces">
          <p class="ayuda">Un juez por línea: <code>Nombre; Nivel; Club</code>. Nivel y club son opcionales.</p>
          <textarea name="lista" rows="6"></textarea>
          <button class="boton">Añadir todos</button>
        </form>
      </details>
      <p class="resumen" id="resumen">${esc(resumenTorneo())}</p>
      ${t.jueces.length ? `
      <div class="tabla-scroll">
        <table class="tabla editable">
          <thead><tr><th>Nombre</th><th>Nivel</th><th>Club</th>
            <th class="centro" title="En prácticas: acompaña al panel pero no vota">Trainee</th>
            <th class="centro" title="Desmárcalo si no está en la próxima ronda">Disponible</th>
            <th>No puede juzgar a</th><th></th></tr></thead>
          <tbody>${filas}</tbody>
        </table>
      </div>` : `<p class="vacio">Añade los jueces con el formulario de arriba o pega una lista.</p>`}
      <p class="ayuda">El nivel decide quién preside y a qué salas va cada juez: los de más nivel van a las salas con más puntos.
        Marca los equipos que un juez no puede juzgar (porque los entrena, por ejemplo).</p>
    </section>`;
}

// --- pestaña: rondas ---------------------------------------------------------------------

function vistaRondas() {
  return `
    <section class="bloque">
      <h2>Rondas</h2>
      ${panelSorteo()}
    </section>
    ${empate ? panelEmpate() : ""}
    ${borrador ? vistaBorrador() : ""}
    ${[...t.rondas].reverse().map(vistaRonda).join("")}`;
}

function panelSorteo() {
  if (empate) return `<p>Hay que resolver un empate antes de sortear.</p>`;
  if (borrador) return `<p>Tienes un borrador sin confirmar. Revísalo abajo y confírmalo o descártalo.</p>`;
  const final = t.rondas.find((r) => r.fase === "final");
  if (final) {
    const d = final.debates[0];
    const ganadora = d.resultado && POSICIONES.find((p) => d.resultado.puestos[p] === 1);
    return ganadora
      ? `<p>Torneo terminado. Gana la final <strong>${esc(nombreEquipo(d.equipos[ganadora]))}</strong>.</p>`
      : `<p>Falta apuntar quién gana la final.</p>`;
  }
  const pendiente = t.rondas.find((r) => r.debates.some((d) => !d.resultado));
  if (pendiente) {
    const faltan = pendiente.debates.filter((d) => !d.resultado).length;
    const cual = pendiente.fase === "semifinales" ? "las semifinales" : `la ronda ${pendiente.numero}`;
    return `<p>Faltan ${faltan} resultados de ${cual}. Cuando estén todos podrás sortear la siguiente.</p>`;
  }
  const metodo = (texto) => `
    <label>${texto}
      <select id="metodo-eliminatoria">
        <option value="rotacion">Cada equipo, a la posición que menos ha hecho (si se puede)</option>
        <option value="azar">Al azar, como en Tabbycat</option>
      </select>
    </label>`;
  if (t.rondas.some((r) => r.fase === "semifinales")) {
    return `
      <p>Semifinales terminadas: pasan a la final los dos equipos marcados en cada sala.</p>
      <div class="acciones-sorteo">
        <div class="accion">
          ${metodo("Posiciones en la final")}
          <button type="button" class="boton primario" data-accion="sortear-final">Sortear la final</button>
        </div>
      </div>`;
  }
  const conSemis = t.eliminatorias === "semifinales";
  const n = t.rondas.length + 1;
  return `
    <p class="resumen">${esc(resumenTorneo())}</p>
    <div class="acciones-sorteo">
      <div class="accion">
        <label>Si para que nadie repita posición hay que mover a alguien de sala…
          <select data-campo="ui:maxSaltos">
            <option value="0" ${maxSaltos === 0 ? "selected" : ""}>No mover a nadie: antes, que alguien repita</option>
            <option value="1" ${maxSaltos === 1 ? "selected" : ""}>Solo intercambiar dos equipos seguidos en la clasificación</option>
            <option value="2" ${maxSaltos === 2 ? "selected" : ""}>Dejar que uno se salte hasta a dos equipos</option>
          </select>
        </label>
        <p class="ayuda">Solo se mueve a alguien si no hay otra forma de que nadie repita, y el borrador te dice a quién.</p>
        <button type="button" class="boton primario" data-accion="sortear">Sortear la ronda ${n}</button>
      </div>
      ${t.rondas.length ? `
      <div class="accion">
        ${metodo(conSemis ? "Posiciones en las semifinales" : "Posiciones en la final")}
        <p class="ayuda">${conSemis
          ? "Con los 8 primeros disponibles: 1º, 4º, 5º y 8º en una sala; 2º, 3º, 6º y 7º en la otra. Pasan dos de cada sala a la final."
          : "Con los 4 primeros disponibles."} Se cambia en la pestaña Torneo.</p>
        <button type="button" class="boton" data-accion="${conSemis ? "sortear-semis" : "sortear-final"}">${conSemis ? "Sortear las semifinales" : "Sortear la final"}</button>
      </div>` : ""}
    </div>
    <p class="ayuda">Antes de sortear, revisa en Jueces quién está disponible para esta ronda.</p>`;
}

/** Etiqueta de la esquina de cada sala: los puntos del grupo, o la fase en eliminatorias. */
const etiquetaSala = (r, d) => (r.fase === "semifinales" ? "Semifinal" : r.eliminatoria ? "Final" : `${d.nivel} pts`);

function chipEquipo(d, i, pos, editable) {
  const id = d.equipos[pos];
  const sel = seleccion?.tipo === "equipo" && seleccion.d === i && seleccion.pos === pos;
  const marcas = [
    d.subidos.includes(id) ? `<span class="marca">sube</span>` : "",
    d.fuera_de_grupo.includes(id) ? `<span class="marca alerta">cambia de sala</span>` : "",
  ].join("");
  if (!editable) return `<span class="equipo-nombre">${esc(nombreEquipo(id))}</span>${marcas}`;
  return `<button type="button" class="chip-equipo ${sel ? "seleccionado" : ""}" data-accion="sel-equipo"
    data-arrastrar="equipo" data-d="${i}" data-pos="${pos}" aria-pressed="${sel}">${esc(nombreEquipo(id))}</button>${marcas}`;
}

function listaJueces(d, i, editable) {
  const chip = (id, papel) => {
    const j = M.juez(t, id);
    const sel = seleccion?.tipo === "juez" && seleccion.id === id;
    const etiqueta = `${esc(j.nombre)} <span class="nivel">${j.nivel}</span>`;
    if (!editable) return `<span class="juez ${papel}">${etiqueta}</span>`;
    return `<span class="juez ${papel}">
      <button type="button" class="chip-juez ${sel ? "seleccionado" : ""}" data-accion="sel-juez" data-id="${id}"
        data-arrastrar="juez" data-soltar="juez" aria-pressed="${sel}">${etiqueta}</button>
      ${papel === "panelista" ? `<button type="button" class="boton-texto" data-accion="presidente" data-d="${i}" data-id="${id}">Que presida</button>` : ""}
    </span>`;
  };
  const presidente = d.jueces[0];
  const partes = [];
  const lineaPresidente = presidente
    ? `<span class="rol">Preside</span> ${chip(presidente, "presidente")}`
    : `<span class="rol alerta">Sin juez</span>${editable ? `<span class="hueco">Arrastra aquí a quien presida</span>` : ""}`;
  if (d.jueces.length > 1) partes.push(`<span class="rol">Panel</span> ${d.jueces.slice(1).map((id) => chip(id, "panelista")).join("")}`);
  if (d.trainees.length) partes.push(`<span class="rol">Trainee</span> ${d.trainees.map((id) => chip(id, "trainee")).join("")}`);
  const estaAqui = seleccion?.tipo === "juez" && [...d.jueces, ...d.trainees].includes(seleccion.id);
  if (editable && seleccion?.tipo === "juez" && !estaAqui) {
    partes.push(`<button type="button" class="boton pequeno" data-accion="poner-juez" data-d="${i}">Poner aquí a ${esc(nombreJuez(seleccion.id))}</button>`);
  }
  const presidir = editable ? ` data-soltar="presidir" data-d="${i}" title="Suelta aquí a un juez para que presida"` : "";
  return `<div class="jueces">
    <div class="jueces-linea linea-presidente"${presidir}>${lineaPresidente}</div>
    ${partes.map((p) => `<div class="jueces-linea">${p}</div>`).join("")}
  </div>`;
}

function vistaBorrador() {
  const r = borrador.ronda;
  const editable = true;
  const asignados = new Set(r.debates.flatMap((d) => [...d.jueces, ...d.trainees]));
  const libres = t.jueces.filter((j) => !asignados.has(j.id));
  const tarjetas = r.debates.map((d, i) => tarjetaSala({
    sala: d.sala,
    etiqueta: etiquetaSala(r, d),
    contenidoBanco: (pos) => chipEquipo(d, i, pos, editable),
    pie: listaJueces(d, i, editable),
    atributos: `data-soltar="sala" data-d="${i}"`,
    atributosBanco: (pos) => `data-soltar="equipo" data-d="${i}" data-pos="${pos}"`,
  })).join("");
  const banquillo = libres.map((j) => {
    const sel = seleccion?.tipo === "juez" && seleccion.id === j.id;
    return `<button type="button" class="chip-juez ${sel ? "seleccionado" : ""} ${j.disponible ? "" : "apagado"}"
      data-accion="sel-juez" data-arrastrar="juez" data-soltar="juez" data-id="${j.id}" aria-pressed="${sel}">${esc(j.nombre)} <span class="nivel">${j.nivel}</span></button>`;
  }).join("");
  const seleccionado = seleccion?.tipo === "juez" && asignados.has(seleccion.id);
  const bloqueos = problemasBorrador();
  return `
    <section class="bloque borrador">
      <h2>Borrador: ${M.nombreRonda(r).toLowerCase()}</h2>
      ${bloqueos.length ? `<ul class="avisos bloqueos">${bloqueos.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}
      ${borrador.avisos.length
        ? `<ul class="avisos">${borrador.avisos.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>`
        : `<p class="sin-avisos">Nadie repite posición, nadie se mueve de la sala que le toca y no hay conflictos.</p>`}
      <p class="ayuda">Para cambiar algo a mano, <strong>arrastra</strong>: un juez a otra sala, encima de otro juez para
        intercambiarlos, a «Preside» para que presida o a «Jueces sin sala» para quitarlo. Los equipos se intercambian
        arrastrando uno encima de otro. También funciona pulsando uno y luego el otro.</p>
      <div class="salas">${tarjetas}</div>
      <div class="banquillo" data-soltar="banquillo">
        <h3>Jueces sin sala</h3>
        ${banquillo || `<p class="ayuda">Todos los jueces tienen sala.</p>`}
        ${seleccionado ? `<button type="button" class="boton pequeno" data-accion="quitar-juez">Dejar sin sala a ${esc(nombreJuez(seleccion.id))}</button>` : ""}
      </div>
      <div class="botones">
        <button type="button" class="boton primario" data-accion="confirmar">Confirmar sorteo</button>
        <button type="button" class="boton" data-accion="${r.fase === "semifinales" ? "sortear-semis" : r.fase === "final" ? "sortear-final" : "sortear"}">Volver a sortear</button>
        <button type="button" class="boton" data-accion="repartir-jueces">Volver a repartir jueces</button>
        <button type="button" class="boton-texto peligro" data-accion="descartar">Descartar borrador</button>
      </div>
    </section>`;
}

function contenidoBancoConResultado(r, d, pos) {
  let html = chipEquipo(d, -1, pos, false);
  if (!d.resultado) return html;
  if (r.eliminatoria) {
    const texto = r.fase === "semifinales" ? "Pasa a la final" : "Gana la final";
    return d.resultado.puestos[pos] === 1 ? `${html}<span class="puesto p1">${texto}</span>` : html;
  }
  const puesto = d.resultado.puestos[pos];
  const notas = d.resultado.oradores[pos].map((oid, k) =>
    `${esc(M.orador(t, oid)[0]?.nombre)} ${d.resultado.puntuaciones[pos][k]}`).join(", ");
  return `${html}<span class="puesto p${puesto}">${ordinal(puesto)}</span><span class="notas">${notas}</span>`;
}

function vistaRonda(r) {
  const hechos = r.debates.filter((d) => d.resultado).length;
  const esUltima = r === ultimaRonda();
  const tarjetas = r.debates.map((d, i) => {
    if (editando === `${r.numero}:${i}`) return r.eliminatoria ? formularioEliminatoria(r, d, i) : formularioResultado(r, d, i);
    return tarjetaSala({
      sala: d.sala,
      etiqueta: etiquetaSala(r, d),
      contenidoBanco: (pos) => contenidoBancoConResultado(r, d, pos),
      pie: `${listaJueces(d, i, false)}
        <button type="button" class="boton pequeno ${d.resultado ? "" : "primario"}" data-accion="abrir-resultado"
          data-numero="${r.numero}" data-d="${i}">${d.resultado ? "Cambiar resultado" : r.fase === "semifinales" ? "Apuntar quién pasa" : r.eliminatoria ? "Apuntar ganador" : "Meter resultado"}</button>`,
      clase: d.resultado ? "con-resultado" : "",
    });
  }).join("");
  return `
    <section class="bloque ronda">
      <header class="ronda-cabecera">
        <h2>${M.nombreRonda(r)}</h2>
        <span class="estado">${hechos} de ${r.debates.length} resultados</span>
        <label class="casilla interruptor"><input type="checkbox" data-campo="ronda:sorteo_publicado" data-numero="${r.numero}"
          ${checked(r.sorteo_publicado)}> Sorteo publicado</label>
        <label class="casilla interruptor"><input type="checkbox" data-campo="ronda:resultados_publicados" data-numero="${r.numero}"
          ${checked(r.resultados_publicados)}> Resultados publicados</label>
      </header>
      <div class="salas">${tarjetas}</div>
      ${esUltima && !borrador ? `
      <div class="botones">
        ${hechos === 0 ? `<button type="button" class="boton" data-accion="a-borrador">Volver a borrador para cambiarla</button>` : ""}
        <button type="button" class="boton-texto peligro" data-accion="borrar-ronda">Borrar esta ronda</button>
      </div>` : ""}
    </section>`;
}

function formularioResultado(r, d, i) {
  const previo = intento ?? d.resultado;
  // Un banco por casilla, colocados como en la cámara: OG y OO arriba, CG y CO abajo.
  const banco = (pos) => {
    const eq = M.equipo(t, d.equipos[pos]);
    const puesto = previo?.puestos?.[pos] ?? "";
    const orador = (k) => {
      const elegido = previo?.oradores?.[pos]?.[k] ?? eq.oradores[k]?.id;
      return `
        <div class="orador-campo">
          <select name="orador-${pos}-${k}" aria-label="${k ? "Segundo" : "Primer"} orador de ${esc(eq.nombre)}">
            ${eq.oradores.map((o) => `<option value="${o.id}" ${o.id === elegido ? "selected" : ""}>${esc(o.nombre)}</option>`).join("")}
          </select>
          <input type="number" name="punt-${pos}-${k}" class="numero" step="0.5" inputmode="decimal"
            min="${t.punt_min}" max="${t.punt_max}" value="${previo?.puntuaciones?.[pos]?.[k] ?? ""}" required
            aria-label="Puntuación del ${k ? "segundo" : "primer"} orador de ${esc(eq.nombre)}">
        </div>`;
    };
    return `
      <fieldset class="banco banco-resultado">
        <legend class="banco-titulo"><span class="banco-pos">${pos}</span> <span class="equipo-nombre">${esc(eq.nombre)}</span></legend>
        ${orador(0)}
        ${orador(1)}
        <div class="banco-pie">
          <label class="puesto-campo">Puesto
            <select name="puesto-${pos}" aria-label="Puesto de ${esc(eq.nombre)}">
              <option value="">-</option>${[1, 2, 3, 4].map((p) => `<option value="${p}" ${Number(puesto) === p ? "selected" : ""}>${ordinal(p)}</option>`).join("")}
            </select>
          </label>
          <span class="suma-campo">Suma <strong data-suma="${pos}"></strong></span>
        </div>
      </fieldset>`;
  };
  return `
    <form class="sala formulario-resultado" data-accion="guardar-resultado" data-numero="${r.numero}" data-d="${i}">
      <header class="sala-cabecera"><h3 class="sala-nombre">${esc(d.sala)}</h3><span class="sala-etiqueta">Resultado</span></header>
      <div class="camara">${POSICIONES.map(banco).join("")}</div>
      <p class="ayuda">Si dejas los puestos vacíos, se rellenan solos según las sumas.</p>
      ${errorResultado ? `<p class="error" role="alert">${esc(errorResultado)}</p>` : ""}
      <div class="botones">
        <button class="boton primario">Guardar resultado</button>
        <button type="button" class="boton" data-accion="cancelar-resultado">Cancelar</button>
      </div>
    </form>`;
}

function formularioEliminatoria(r, d, i) {
  const semis = r.fase === "semifinales";
  const marcadas = new Set(intento?.marcadas ?? (d.resultado ? POSICIONES.filter((p) => d.resultado.puestos[p] === 1) : []));
  return `
    <form class="sala formulario-resultado" data-accion="guardar-eliminatoria" data-numero="${r.numero}" data-d="${i}">
      <header class="sala-cabecera"><h3 class="sala-nombre">${esc(d.sala)}</h3><span class="sala-etiqueta">${etiquetaSala(r, d)}</span></header>
      <p class="pregunta">${semis ? "¿Qué dos equipos pasan a la final?" : "¿Quién gana la final?"}</p>
      <div class="camara">
        ${POSICIONES.map((pos) => `
          <label class="banco banco-ganador">
            <input type="${semis ? "checkbox" : "radio"}" name="ganador" value="${pos}" ${marcadas.has(pos) ? "checked" : ""} ${semis ? "" : "required"}>
            <span class="banco-pos">${pos}</span> <span class="equipo-nombre">${esc(nombreEquipo(d.equipos[pos]))}</span>
          </label>`).join("")}
      </div>
      ${errorResultado ? `<p class="error" role="alert">${esc(errorResultado)}</p>` : ""}
      <div class="botones">
        <button class="boton primario">${semis ? "Guardar quién pasa" : "Guardar ganador"}</button>
        <button type="button" class="boton" data-accion="cancelar-resultado">Cancelar</button>
      </div>
    </form>`;
}

/** Sumas en vivo y puestos automáticos en el formulario de resultado. */
function actualizarSumas(form) {
  const sumas = {};
  for (const pos of POSICIONES) {
    const a = parseFloat(form.elements[`punt-${pos}-0`].value);
    const b = parseFloat(form.elements[`punt-${pos}-1`].value);
    const celda = form.querySelector(`[data-suma="${pos}"]`);
    if (Number.isNaN(a) || Number.isNaN(b)) { celda.textContent = ""; continue; }
    sumas[pos] = a + b;
    celda.textContent = a + b;
  }
  return sumas;
}

function puestosDesdeSumas(sumas) {
  const valores = Object.values(sumas);
  if (valores.length !== 4 || new Set(valores).size !== 4) return null;
  const orden = [...POSICIONES].sort((a, b) => sumas[b] - sumas[a]);
  return Object.fromEntries(orden.map((p, k) => [p, k + 1]));
}

// --- pestaña: clasificación ------------------------------------------------------------------

function vistaClasificacion() {
  const equipos = M.tabEquipos(t, verComoPublico);
  const oradores = M.tabOradores(t, verComoPublico, verComoPublico ? t.top_oradores : null);
  const hay = equipos.some((f) => f.debates);
  return `
    <section class="bloque">
      <h2>Clasificación</h2>
      <label class="casilla"><input type="checkbox" data-campo="ui:verComoPublico" ${checked(verComoPublico)}>
        Ver solo lo que ve el público (rondas con resultados publicados)</label>
      ${hay ? "" : `<p class="vacio">Todavía no hay resultados${verComoPublico ? " publicados" : ""}.</p>`}
    </section>
    ${hay ? `
    <section class="bloque">
      <h2>Equipos</h2>
      <div class="tabla-scroll">
        <table class="tabla clasificacion">
          <thead><tr><th class="num">Puesto</th><th>Equipo</th><th class="num">Puntos</th><th class="num">Suma de oradores</th>
            ${verComoPublico ? "" : POSICIONES.map((p) => `<th class="num" title="Veces en ${p}">${p}</th>`).join("")}</tr></thead>
          <tbody>${equipos.map((f) => `
            <tr><td class="num">${f.puesto}</td><td>${esc(f.equipo)}</td><td class="num fuerte">${f.puntos}</td>
              <td class="num">${f.suma_oradores}</td>
              ${verComoPublico ? "" : f.posiciones.map((n) => `<td class="num ${n > 1 ? "alerta" : ""}">${n}</td>`).join("")}</tr>`).join("")}
          </tbody>
        </table>
      </div>
    </section>
    <section class="bloque">
      <h2>Oradores</h2>
      <div class="tabla-scroll">
        <table class="tabla clasificacion">
          <thead><tr><th class="num">Puesto</th><th>Orador</th><th>Equipo</th><th class="num">Total</th><th class="num">Media</th><th class="num">Discursos</th></tr></thead>
          <tbody>${oradores.map((f) => `
            <tr><td class="num">${f.puesto}</td><td>${esc(f.orador)}</td><td>${esc(f.equipo)}</td>
              <td class="num fuerte">${f.total}</td><td class="num">${f.media}</td><td class="num">${f.discursos}</td></tr>`).join("")}
          </tbody>
        </table>
      </div>
    </section>` : ""}`;
}

// --- pestaña: datos -----------------------------------------------------------------------

function vistaDatos() {
  return `
    <section class="bloque">
      <h2>Copia del torneo</h2>
      <p>El torneo se guarda solo en este navegador. Descarga una copia al acabar cada ronda y para pasárselo a otra persona.</p>
      <p class="aviso-privado">La copia lleva todo, también los resultados ocultos. Mándala por privado y no la subas nunca al repositorio.</p>
      <div class="botones">
        <button type="button" class="boton primario" data-accion="descargar-copia">Descargar copia</button>
        <label class="boton">Abrir una copia <input type="file" accept=".json,application/json" data-campo="datos:abrir" hidden></label>
      </div>
    </section>
    <section class="bloque">
      <h2>Publicar en la web</h2>
      <p>Descarga <code>publico.json</code>: solo lleva lo que has marcado como público.
        Súbelo a la carpeta <code>docs</code> del repositorio y en un par de minutos se verá en la pantalla pública de la web.</p>
      <div class="botones">
        <button type="button" class="boton primario" data-accion="descargar-publico">Descargar publico.json</button>
        <a class="boton" href="publico.html?local" target="_blank" rel="noopener">Abrir la pantalla pública en este ordenador</a>
      </div>
      <p class="ayuda">La pantalla pública de este ordenador se actualiza sola mientras trabajas: es la que conviene proyectar en el torneo.</p>
    </section>
    <section class="bloque">
      <h2>Empezar de cero</h2>
      <div class="botones">
        <button type="button" class="boton" data-accion="ejemplo">Cargar un torneo de ejemplo</button>
        <button type="button" class="boton-texto peligro" data-accion="nuevo">Borrar todo y empezar un torneo nuevo</button>
      </div>
      <p class="ayuda">Las dos opciones sustituyen el torneo actual. Descarga antes una copia si lo quieres conservar.</p>
    </section>`;
}

const VISTAS = {
  torneo: vistaTorneo, equipos: vistaEquipos, jueces: vistaJueces,
  rondas: vistaRondas, clasificacion: vistaClasificacion, datos: vistaDatos,
};

// --- borrador: cambios a mano ----------------------------------------------------------------

/** Lo que impide confirmar el borrador: equipos o jueces que ya no están disponibles. */
function problemasBorrador() {
  const problemas = [];
  for (const d of borrador.ronda.debates) {
    for (const id of Object.values(d.equipos)) {
      if (!M.equipo(t, id).activo) {
        problemas.push(`${nombreEquipo(id)} (${d.sala}) ya no está disponible: pulsa «Volver a sortear».`);
      }
    }
    for (const id of [...d.jueces, ...d.trainees]) {
      if (!M.juez(t, id).disponible) {
        problemas.push(`${nombreJuez(id)} (${d.sala}) no está disponible: arrástralo a «Jueces sin sala» o vuelve a repartir jueces.`);
      }
    }
  }
  return problemas;
}

function recalcularAvisos(extra = []) {
  const r = borrador.ronda;
  M.recalcularMarcas(t, r);
  borrador.avisos = [...extra, ...M.avisosSorteo(t, r), ...M.avisosJueces(t, r)];
}

/** Sala (índice) en la que está un juez dentro del borrador, o -1 si está sin sala. */
const salaDeJuez = (id) => borrador.ronda.debates.findIndex((d) => d.jueces.includes(id) || d.trainees.includes(id));

/** Coloca a los jueces de una sala en sus listas: los que votan en jueces, los trainees aparte. */
function colocar(d, miembros) {
  d.jueces = miembros.filter((id) => !M.juez(t, id).trainee);
  d.trainees = miembros.filter((id) => M.juez(t, id).trainee);
}
const miembros = (d) => [...d.jueces, ...d.trainees];

function intercambiarJueces(a, b) {
  const sa = salaDeJuez(a), sb = salaDeJuez(b);
  const debates = borrador.ronda.debates;
  if (sa === sb) {
    if (sa >= 0) colocar(debates[sa], miembros(debates[sa]).map((x) => (x === a ? b : x === b ? a : x)));
    return;
  }
  if (sa >= 0) colocar(debates[sa], miembros(debates[sa]).map((x) => (x === a ? b : x)));
  if (sb >= 0) colocar(debates[sb], miembros(debates[sb]).map((x) => (x === b ? a : x)));
}

function moverJuez(id, destino) {
  const origen = salaDeJuez(id);
  const debates = borrador.ronda.debates;
  if (origen >= 0) colocar(debates[origen], miembros(debates[origen]).filter((x) => x !== id));
  if (destino >= 0) colocar(debates[destino], [...miembros(debates[destino]), id]);
}

// --- acciones (botones y formularios) -------------------------------------------------------------

function sortear() {
  seleccion = null;
  try {
    const ronda = M.generarSorteo(t, { noRepetir: true, maxSaltos });
    let extra = [];
    try { extra = M.asignarJueces(t, ronda).filter((a) => a.includes("se queda sin sala")); } catch (e) { extra = [e.message]; }
    borrador = { ronda, avisos: [] };
    recalcularAvisos(extra);
    guardar();
  } catch (e) {
    avisar("error", e.message);
  }
  render();
}

function sortearEliminatoria(fase, desempate = null, nota = null) {
  seleccion = null;
  const metodo = desempate ? empate.metodo
    : document.getElementById("metodo-eliminatoria")?.value ?? borrador?.metodo ?? "rotacion";
  try {
    const ronda = fase === "semifinales"
      ? M.generarSemifinales(t, { metodo, desempate })
      : M.generarFinal(t, { metodo, desempate });
    const cuantos = fase === "semifinales" ? 8 : 4;
    const hayFaseAnterior = fase === "final" && t.rondas.some((r) => r.fase === "semifinales");
    const retirados = hayFaseAnterior ? [] : M.clasificados(t, cuantos, { desempate }).retirados;
    const destino = fase === "semifinales" ? "a las semifinales" : "a la final";
    const extra = retirados.map((id) => `${nombreEquipo(id)} no va ${destino} porque no está disponible: entra el siguiente.`);
    if (nota) extra.unshift(nota);
    try { extra.push(...M.asignarJueces(t, ronda).filter((a) => a.includes("se queda sin sala"))); } catch (e) { extra.push(e.message); }
    borrador = { ronda, avisos: [], metodo };
    empate = null;
    recalcularAvisos(extra);
    guardar();
  } catch (e) {
    if (e instanceof M.EmpateEnCorte) {
      borrador = null;               // el borrador anterior ya no vale
      empate = { fase, metodo, candidatos: e.candidatos, plazas: e.plazas, error: null };
      guardar();
    } else {
      avisar("error", e.message);
    }
  }
  render();
}

function panelEmpate() {
  const estado = M.estadoEquipos(t);
  const destino = empate.fase === "semifinales" ? "las semifinales" : "la final";
  const plazas = empate.plazas === 1 ? "queda 1 plaza" : `quedan ${empate.plazas} plazas`;
  const tipo = empate.plazas === 1 ? "radio" : "checkbox";
  return `
    <section class="bloque desempate">
      <h2>Empate en el corte</h2>
      <p>Estos equipos tienen los mismos puntos y la misma suma de oradores, y ${plazas} para ${destino}.
        Marca quién pasa:</p>
      <form data-accion="resolver-empate">
        <div class="lista-desempate">
          ${empate.candidatos.map((id) => `
            <label class="banco banco-ganador">
              <input type="${tipo}" name="pasa" value="${id}">
              <span class="equipo-nombre">${esc(nombreEquipo(id))}</span>
              <span class="nivel">${estado[id].puntos} ${estado[id].puntos === 1 ? "punto" : "puntos"}, ${estado[id].suma_oradores} de puntos de orador</span>
            </label>`).join("")}
        </div>
        ${empate.error ? `<p class="error" role="alert">${esc(empate.error)}</p>` : ""}
        <div class="botones">
          <button class="boton primario">Sortear con ${empate.plazas === 1 ? "este equipo" : "estos equipos"}</button>
          <button type="button" class="boton" data-accion="empate-azar">Elegir al azar</button>
          <button type="button" class="boton-texto" data-accion="empate-cancelar">Cancelar</button>
        </div>
      </form>
    </section>`;
}

const ACCIONES = {
  "cerrar-mensaje": () => { mensaje = null; pintarMensaje(); },

  // equipos
  "anadir-equipo": (_, form) => {
    const f = form.elements;
    const error = crearEquipo(f.nombre.value, f.orador1.value, f.orador2.value, f.club.value);
    if (error) return avisar("error", error);
    guardar();
    render();
    document.querySelector('[data-accion="anadir-equipo"] [name="nombre"]')?.focus();
  },
  "pegar-equipos": (_, form) => {
    const lineas = form.elements.lista.value.split("\n").map((l) => l.trim()).filter(Boolean);
    const errores = [];
    let n = 0;
    for (const linea of lineas) {
      const [nombre, o1, o2, club] = linea.split(/[;\t]/).map((x) => x.trim());
      const error = crearEquipo(nombre ?? "", o1, o2, club);
      if (error) errores.push(error); else n++;
    }
    guardar();
    render();
    avisar(errores.length ? "error" : "ok", `${n} equipos añadidos.${errores.length ? " " + errores.join(" ") : ""}`);
  },
  "borrar-equipo": ({ id }) => {
    if (M.equipoHaDebatido(t, id)) return avisar("error", "Este equipo ya ha debatido: desmarca Disponible para que no entre en más sorteos.");
    if (!confirm(`¿Borrar ${nombreEquipo(id)}?`)) return;
    t.equipos = t.equipos.filter((e) => e.id !== id);
    for (const j of t.jueces) j.conflictos = j.conflictos.filter((c) => c !== id);
    guardar();
    render();
  },

  // jueces
  "anadir-juez": (_, form) => {
    const f = form.elements;
    const nombre = f.nombre.value.trim();
    if (!nombre) return avisar("error", "Falta el nombre del juez.");
    const j = M.nuevoJuez(M.nuevoId(t.jueces, "j"), nombre, Number(f.nivel.value) || 0, f.club.value.trim());
    j.trainee = f.trainee.checked;
    t.jueces.push(j);
    guardar();
    render();
    document.querySelector('[data-accion="anadir-juez"] [name="nombre"]')?.focus();
  },
  "pegar-jueces": (_, form) => {
    const lineas = form.elements.lista.value.split("\n").map((l) => l.trim()).filter(Boolean);
    for (const linea of lineas) {
      const [nombre, nivel, club] = linea.split(/[;\t]/).map((x) => x.trim());
      if (!nombre) continue;
      const n = parseFloat(String(nivel ?? "").replace(",", "."));
      t.jueces.push(M.nuevoJuez(M.nuevoId(t.jueces, "j"), nombre, Number.isNaN(n) ? 3 : n, club ?? ""));
    }
    guardar();
    render();
    avisar("ok", `${lineas.length} jueces añadidos.`);
  },
  "borrar-juez": ({ id }) => {
    if (M.juezHaJuzgado(t, id)) return avisar("error", "Este juez ya ha juzgado: desmarca Disponible para que no salga más.");
    if (!confirm(`¿Borrar a ${nombreJuez(id)}?`)) return;
    t.jueces = t.jueces.filter((j) => j.id !== id);
    guardar();
    render();
  },

  // sorteo
  sortear,
  "sortear-semis": () => sortearEliminatoria("semifinales"),
  "resolver-empate": (_, form) => {
    const elegidos = [...form.querySelectorAll('input[name="pasa"]:checked')].map((x) => x.value);
    if (elegidos.length !== empate.plazas) {
      empate.error = empate.plazas === 1 ? "Marca un equipo." : `Marca ${empate.plazas} equipos.`;
      return render();
    }
    const nombres = elegidos.map(nombreEquipo).join(", ");
    sortearEliminatoria(empate.fase, elegidos, `Desempate elegido a mano: pasa${elegidos.length > 1 ? "n" : ""} ${nombres}.`);
  },
  "empate-azar": () => {
    const elegidos = M.crearAzar().sample(empate.candidatos, empate.plazas);
    const nombres = elegidos.map(nombreEquipo).join(", ");
    sortearEliminatoria(empate.fase, elegidos, `Desempate al azar: pasa${elegidos.length > 1 ? "n" : ""} ${nombres}.`);
  },
  "empate-cancelar": () => { empate = null; render(); },
  "sortear-final": () => sortearEliminatoria("final"),
  "repartir-jueces": () => {
    seleccion = null;
    let extra = [];
    try { extra = M.asignarJueces(t, borrador.ronda).filter((a) => a.includes("se queda sin sala")); } catch (e) { extra = [e.message]; }
    recalcularAvisos(extra);
    guardar();
    render();
  },
  "sel-equipo": ({ d, pos }) => {
    d = Number(d);
    if (seleccion?.tipo === "equipo" && !(seleccion.d === d && seleccion.pos === pos)) {
      const debates = borrador.ronda.debates;
      const a = debates[seleccion.d], b = debates[d];
      [a.equipos[seleccion.pos], b.equipos[pos]] = [b.equipos[pos], a.equipos[seleccion.pos]];
      seleccion = null;
      recalcularAvisos();
      guardar();
    } else {
      seleccion = seleccion?.tipo === "equipo" && seleccion.d === d && seleccion.pos === pos ? null : { tipo: "equipo", d, pos };
    }
    render();
  },
  "sel-juez": ({ id }) => {
    if (seleccion?.tipo === "juez" && seleccion.id !== id) {
      intercambiarJueces(seleccion.id, id);
      seleccion = null;
      recalcularAvisos();
      guardar();
    } else {
      seleccion = seleccion?.tipo === "juez" && seleccion.id === id ? null : { tipo: "juez", id };
    }
    render();
  },
  "poner-juez": ({ d }) => {
    moverJuez(seleccion.id, Number(d));
    seleccion = null;
    recalcularAvisos();
    guardar();
    render();
  },
  "quitar-juez": () => {
    moverJuez(seleccion.id, -1);
    seleccion = null;
    recalcularAvisos();
    guardar();
    render();
  },
  presidente: ({ d, id }) => {
    const debate = borrador.ronda.debates[Number(d)];
    debate.jueces = [id, ...debate.jueces.filter((x) => x !== id)];
    guardar();
    render();
  },
  confirmar: () => {
    const bloqueos = problemasBorrador();
    if (bloqueos.length) return avisar("error", bloqueos[0]);
    const sinJuez = borrador.ronda.debates.filter((d) => !d.jueces.length).map((d) => d.sala);
    if (sinJuez.length) return avisar("error", `Antes de confirmar, pon un juez en ${sinJuez.join(", ")}.`);
    const r = borrador.ronda;
    r.numero = t.rondas.length + 1;
    t.rondas.push(r);
    borrador = null;
    seleccion = null;
    guardar();
    render();
    avisar("ok", `${M.nombreRonda(r)}: sorteo confirmado. Marca «Sorteo publicado» cuando quieras que se vea.`);
  },
  descartar: () => {
    if (!confirm("¿Descartar el borrador?")) return;
    borrador = null;
    seleccion = null;
    guardar();
    render();
  },
  "a-borrador": () => {
    borrador = { ronda: t.rondas.pop(), avisos: [] };
    borrador.ronda.sorteo_publicado = false;
    recalcularAvisos();
    guardar();
    render();
  },
  "borrar-ronda": () => {
    const r = ultimaRonda();
    if (!confirm(`Se borrará «${M.nombreRonda(r)}» con sus resultados. ¿Seguro?`)) return;
    t.rondas.pop();
    guardar();
    render();
  },

  // resultados
  "abrir-resultado": ({ numero, d }) => {
    editando = `${numero}:${d}`;
    intento = null;
    errorResultado = null;
    render();
    const form = document.querySelector(".formulario-resultado");
    if (form?.elements["punt-OG-0"]) actualizarSumas(form);
    form?.querySelector("select, input")?.focus();
  },
  "cancelar-resultado": () => {
    editando = intento = errorResultado = null;
    render();
  },
  "guardar-resultado": ({ numero, d }, form) => {
    const debate = t.rondas.find((r) => r.numero === Number(numero)).debates[Number(d)];
    const f = form.elements;
    const sumas = actualizarSumas(form);
    const automaticos = puestosDesdeSumas(sumas);
    const puestos = {}, puntuaciones = {}, oradores = {};
    for (const pos of POSICIONES) {
      puestos[pos] = Number(f[`puesto-${pos}`].value) || automaticos?.[pos] || "";
      puntuaciones[pos] = [0, 1].map((k) => parseFloat(f[`punt-${pos}-${k}`].value));
      oradores[pos] = [0, 1].map((k) => f[`orador-${pos}-${k}`].value);
    }
    try {
      if (POSICIONES.some((p) => oradores[p][0] === oradores[p][1])) {
        throw new M.ResultadoInvalido("Cada equipo tiene que tener dos oradores distintos.");
      }
      M.registrarResultado(t, debate, puestos, puntuaciones, oradores);
      editando = intento = errorResultado = null;
      guardar();
      render();
      avisar("ok", `Resultado de ${debate.sala} guardado.`);
    } catch (e) {
      intento = { puestos, puntuaciones, oradores };
      errorResultado = e.message;
      render();
      actualizarSumas(document.querySelector(".formulario-resultado"));
    }
  },
  "guardar-eliminatoria": ({ numero, d }, form) => {
    const ronda = t.rondas.find((r) => r.numero === Number(numero));
    const debate = ronda.debates[Number(d)];
    const marcadas = [...form.querySelectorAll('input[name="ganador"]:checked')].map((x) => x.value);
    try {
      if (ronda.fase === "semifinales") M.registrarClasificados(t, debate, marcadas);
      else M.registrarGanador(t, debate, marcadas[0]);
    } catch (e) {
      intento = { marcadas };          // que no se pierda lo que ya habías marcado
      errorResultado = e.message;
      render();
      return;
    }
    editando = intento = errorResultado = null;
    guardar();
    render();
    avisar("ok", ronda.fase === "semifinales" ? `${debate.sala}: guardado quién pasa a la final.` : "Ganador de la final guardado.");
  },

  // datos
  "descargar-copia": () => {
    const fecha = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
    descargar(`minitab-${fecha}.json`, t);
  },
  "descargar-publico": () => descargar("publico.json", M.vistaPublica(t)),
  ejemplo: () => {
    if (!confirm("Se sustituirá el torneo actual por uno de ejemplo. ¿Seguro?")) return;
    t = torneoDeEjemplo();
    borrador = null;
    empate = null;
    guardar();
    location.hash = "#equipos";
    render();
    avisar("ok", "Torneo de ejemplo cargado: 16 equipos, 5 jueces y un trainee. Ve a Rondas para sortear.");
  },
  nuevo: () => {
    if (!confirm("Se borrará todo el torneo de este navegador. ¿Seguro?")) return;
    t = M.nuevoTorneo();
    borrador = null;
    empate = null;
    guardar();
    location.hash = "#torneo";
    render();
  },
};

// --- cambios en campos ----------------------------------------------------------------------

async function cambiarCampo(el) {
  const [ambito, campo] = el.dataset.campo.split(":");
  const valor = el.type === "checkbox" ? el.checked : el.value;
  let repintar = false;

  if (ambito === "ui") {
    if (campo === "maxSaltos") maxSaltos = Number(valor);
    if (campo === "verComoPublico") { verComoPublico = valor; repintar = true; }
  } else if (ambito === "torneo") {
    if (campo === "nombre") t.nombre = valor.trim() || "Torneo";
    else if (campo === "salas") t.salas = valor.split("\n").map((s) => s.trim()).filter(Boolean);
    else if (campo === "punt_min" || campo === "punt_max") t[campo] = Number(valor);
    else if (campo === "top_oradores") t.top_oradores = valor ? Math.max(1, Math.round(Number(valor))) : null;
    else t[campo] = valor;
    document.getElementById("titulo-torneo").textContent = t.nombre;
  } else if (ambito === "equipo") {
    const e = M.equipo(t, el.dataset.id);
    if (campo === "orador0" || campo === "orador1") e.oradores[Number(campo.at(-1))].nombre = valor.trim();
    else if (campo === "nombre") e.nombre = valor.trim() || e.nombre;
    else e[campo] = valor;
    if (campo === "activo") el.closest("tr").classList.toggle("apagado", !valor);
  } else if (ambito === "juez") {
    const j = M.juez(t, el.dataset.id);
    if (campo === "conflicto") {
      j.conflictos = valor ? [...j.conflictos, el.dataset.equipo] : j.conflictos.filter((c) => c !== el.dataset.equipo);
      const nombres = j.conflictos.map(nombreEquipo);
      el.closest("details").querySelector("summary").textContent = nombres.length ? nombres.join(", ") : "Ninguno";
    } else if (campo === "nivel") j.nivel = Math.min(5, Math.max(0, Number(valor) || 0));
    else if (campo === "nombre") j.nombre = valor.trim() || j.nombre;
    else j[campo] = valor;
    if (campo === "disponible") el.closest("tr").classList.toggle("apagado", !valor);
  } else if (ambito === "ronda") {
    t.rondas.find((r) => r.numero === Number(el.dataset.numero))[campo] = valor;
  } else if (ambito === "datos" && campo === "abrir") {
    const archivo = el.files[0];
    if (!archivo) return;
    try {
      const datos = await leerJSON(archivo);
      if (!Array.isArray(datos.equipos) || !Array.isArray(datos.rondas)) throw new Error("Este archivo no es una copia de minitab.");
      if (!confirm(`Se sustituirá el torneo actual por «${datos.nombre}». ¿Seguro?`)) return;
      t = M.normalizar(datos);
      borrador = null;
      empate = null;
      guardar();
      render();
      avisar("ok", `Copia de «${t.nombre}» abierta.`);
    } catch (e) {
      avisar("error", e.message);
    }
    return;
  }

  guardar();
  const resumen = document.getElementById("resumen");
  if (resumen) resumen.textContent = resumenTorneo();
  if (repintar) render();
}

// --- conexión con la página -------------------------------------------------------------------

document.addEventListener("click", (ev) => {
  const boton = ev.target.closest("button[data-accion]");
  if (!boton || boton.type === "submit") return;
  ACCIONES[boton.dataset.accion]?.(boton.dataset, boton);
});

document.addEventListener("submit", (ev) => {
  const form = ev.target.closest("form[data-accion]");
  if (!form) return;
  ev.preventDefault();
  ACCIONES[form.dataset.accion]?.(form.dataset, form);
});

document.addEventListener("change", (ev) => {
  if (ev.target.dataset?.campo) cambiarCampo(ev.target);
});

document.addEventListener("input", (ev) => {
  const form = ev.target.closest(".formulario-resultado");
  if (form?.elements["punt-OG-0"] && ev.target.name?.startsWith("punt-")) actualizarSumas(form);
});

document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && seleccion) { seleccion = null; render(); }
});

// Otra pestaña del navegador ha cambiado el torneo: recargarlo.
window.addEventListener("storage", (ev) => {
  if (ev.key === null || ev.key.startsWith("minitab:")) {
    t = cargarTorneo() ?? M.nuevoTorneo();
    borrador = cargarBorrador();
    render();
  }
});

window.addEventListener("hashchange", () => { seleccion = null; render(); window.scrollTo(0, 0); });

// --- arrastrar y soltar en el borrador ---------------------------------------------------------

activarArrastre({
  acepta(origen, destino) {
    if (!borrador) return false;
    if (origen.arrastrar === "juez") {
      if (destino.soltar === "juez") return destino.id !== origen.id;
      if (destino.soltar === "sala" || destino.soltar === "presidir") return true;
      if (destino.soltar === "banquillo") return salaDeJuez(origen.id) >= 0;
      return false;
    }
    if (origen.arrastrar === "equipo") {
      return destino.soltar === "equipo" && !(destino.d === origen.d && destino.pos === origen.pos);
    }
    return false;
  },
  alSoltar(origen, destino) {
    const debates = borrador.ronda.debates;
    if (origen.arrastrar === "juez") {
      const id = origen.id;
      const sala = Number(destino.d);
      if (destino.soltar === "juez") intercambiarJueces(id, destino.id);
      else if (destino.soltar === "banquillo") moverJuez(id, -1);
      else if (destino.soltar === "sala" && salaDeJuez(id) !== sala) moverJuez(id, sala);
      else if (destino.soltar === "presidir") {
        if (salaDeJuez(id) !== sala) moverJuez(id, sala);
        if (!M.juez(t, id).trainee) debates[sala].jueces = [id, ...debates[sala].jueces.filter((x) => x !== id)];
      }
    } else if (origen.arrastrar === "equipo") {
      const a = debates[Number(origen.d)], b = debates[Number(destino.d)];
      [a.equipos[origen.pos], b.equipos[destino.pos]] = [b.equipos[destino.pos], a.equipos[origen.pos]];
    }
    seleccion = null;
    recalcularAvisos();
    guardar();
    render();
  },
});

render();
