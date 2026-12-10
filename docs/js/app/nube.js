// Sincronización del torneo con un archivo de Google Drive.
//
// - Cada cambio se guarda en el navegador al momento y se sube a Drive al poco rato.
// - Antes de subir se mira la versión del archivo: si otra persona lo ha cambiado desde
//   la última vez, se juntan sus cambios con los tuyos (fusion.js). Solo si los dos
//   habéis cambiado lo mismo se para y se pregunta con qué quedarse (conflicto).
// - Cada pocos segundos (y al volver a la pestaña) se mira si hay cambios de otros y, si
//   no tienes nada a medias, se cargan solos.
// - Si la sesión de Google caduca, los cambios esperan en el navegador hasta reconectar.

import * as D from "./drive.js";
import { fusionar, Choque } from "./fusion.js";

const CLAVE = "minitab:nube";
const ESPERA_SUBIDA = 1200;      // ms desde el último cambio hasta subirlo
const INTERVALO = 15000;         // ms entre comprobaciones de cambios de otros

/** Estado visible: el panel lo lee para pintarse. */
export const nube = {
  archivoId: null,
  nombre: null,
  carpetaUrl: null,
  version: null,
  puedeEditar: true,
  // "local" (sin Drive) | "sin-sesion" | "al-dia" | "pendiente" | "guardando" | "conflicto" | "error" | "solo-lectura"
  estado: "local",
  mensaje: "",
  ultimoGuardado: null,
  conflicto: null,               // { quien, datos }
};

let hooks = { datos: () => null, alCambiar: () => {}, alRecibir: () => {}, pausar: () => false };
let textoRemoto = null;          // contenido del archivo la última vez que coincidimos con Drive
let pendiente = false;           // hay cambios locales sin subir
let cambios = 0;                 // contador de cambios locales (para no perder uno a mitad de subida)
let temporizador = null;
let ocupado = false;
let reintentar = false;

function persistir() {
  try {
    if (!nube.archivoId) localStorage.removeItem(CLAVE);
    else localStorage.setItem(CLAVE, JSON.stringify({
      archivoId: nube.archivoId, nombre: nube.nombre, carpetaUrl: nube.carpetaUrl,
      version: nube.version, puedeEditar: nube.puedeEditar, pendiente, textoRemoto,
    }));
  } catch { /* sin almacenamiento: se sigue en memoria */ }
}

function poner(estado, mensaje = "") {
  nube.estado = estado;
  nube.mensaje = mensaje;
  hooks.alCambiar();
}

function fallo(e) {
  if (e instanceof D.SinSesion) poner("sin-sesion", pendiente ? "Tienes cambios sin subir a Drive: conecta para guardarlos." : "");
  else poner("error", e.message);
}

/** Alguien ha subido cambios mientras tú tenías otros sin subir: intenta juntarlos.
 *  Si se puede, carga la mezcla (sigue pendiente de subir) y devuelve true; si los dos
 *  habéis tocado lo mismo, deja el conflicto preparado y devuelve false. */
function juntar(remoto, datos, texto) {
  const quien = remoto.lastModifyingUser?.displayName ?? "otra persona";
  let mezcla;
  try {
    mezcla = fusionar(JSON.parse(textoRemoto), hooks.datos(), datos);
  } catch (e) {
    if (!(e instanceof Choque) && !(e instanceof SyntaxError)) throw e;
    nube.conflicto = { quien, datos, version: String(remoto.version), texto };
    persistir();
    poner("conflicto");
    return false;
  }
  nube.version = String(remoto.version);
  textoRemoto = texto;
  pendiente = true;
  persistir();
  hooks.alRecibir(mezcla, quien, true);
  return true;
}

export const configurado = D.driveConfigurado;
export const conectado = D.conectado;

export function iniciar(h) {
  hooks = { ...hooks, ...h };
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE) ?? "null");
    if (g?.archivoId) {
      Object.assign(nube, { archivoId: g.archivoId, nombre: g.nombre, carpetaUrl: g.carpetaUrl,
        version: g.version, puedeEditar: g.puedeEditar !== false });
      pendiente = Boolean(g.pendiente);
      textoRemoto = g.textoRemoto ?? null;
      nube.estado = "sin-sesion";
      nube.mensaje = pendiente ? "Tienes cambios sin subir a Drive: conecta para guardarlos." : "";
    }
  } catch { /* nada guardado */ }
  if (D.driveConfigurado()) D.preparar().catch(() => {});
  setInterval(() => { if (document.visibilityState === "visible") comprobar(); }, INTERVALO);
  window.addEventListener("focus", () => comprobar());
  hooks.alCambiar();
}

/** Botón «Conectar»: hay que llamarlo dentro del clic (abre la ventana de Google). */
export async function conectar() {
  await D.conectar();
  if (nube.archivoId) await alEntrar();
  else hooks.alCambiar();
}

async function asegurarSesion() {
  if (!D.conectado()) await D.conectar();
}

function usarArchivo(meta, texto, carpetaUrl) {
  nube.archivoId = meta.id;
  nube.nombre = meta.name;
  nube.version = String(meta.version);
  nube.carpetaUrl = carpetaUrl;
  nube.puedeEditar = meta.capabilities?.canEdit !== false;
  nube.conflicto = null;
  nube.ultimoGuardado = new Date();
  textoRemoto = texto;
  pendiente = false;
  persistir();
  poner(nube.puedeEditar ? "al-dia" : "solo-lectura");
}

/** Sube el torneo actual a Drive, en una carpeta nueva o en una que elija la persona.
 *  Devuelve un aviso (texto) si algo no ha salido del todo como se pedía. */
export async function crear({ carpetaNueva = true } = {}) {
  await asegurarSesion();
  const datos = hooks.datos();
  const nombre = `minitab - ${datos.nombre}`;
  let carpetaId = null;
  let carpetaUrl = null;
  let aviso = null;
  if (carpetaNueva) {
    const c = await D.crearCarpeta(nombre);
    carpetaId = c.id;
    carpetaUrl = c.webViewLink ?? D.enlaceCarpeta(c.id);
  } else {
    const c = await D.elegirCarpeta();
    if (!c) return null;
    carpetaId = c.id;
    carpetaUrl = c.url ?? D.enlaceCarpeta(c.id);
  }
  let archivo;
  try {
    archivo = await D.crearArchivo(`${nombre}.json`, datos, carpetaId);
  } catch (e) {
    if (carpetaNueva || ![403, 404].includes(e.estado)) throw e;
    archivo = await D.crearArchivo(`${nombre}.json`, datos, null);
    carpetaUrl = "https://drive.google.com/drive/my-drive";
    aviso = "Drive no me ha dejado guardar en esa carpeta, así que el archivo está en «Mi unidad». " +
      "Muévelo tú a la carpeta desde Drive: seguirá funcionando igual.";
  }
  usarArchivo(archivo, JSON.stringify(datos), carpetaUrl);
  return aviso;
}

/** Elige un archivo de torneo de Drive y lo carga. Devuelve los datos, o null si se cancela. */
export async function abrir() {
  await asegurarSesion();
  const doc = await D.elegirArchivo();
  if (!doc) return null;
  const [meta, datos] = await Promise.all([D.info(doc.id), D.leer(doc.id)]);
  if (!Array.isArray(datos?.equipos) || !Array.isArray(datos?.rondas)) {
    throw new Error("Ese archivo no es un torneo de minitab.");
  }
  usarArchivo(meta, JSON.stringify(datos), meta.parents?.[0] ? D.enlaceCarpeta(meta.parents[0]) : null);
  return datos;
}

/** Dejar de usar Drive en este navegador (el archivo sigue en Drive). */
export function desvincular() {
  clearTimeout(temporizador);
  Object.assign(nube, { archivoId: null, nombre: null, carpetaUrl: null, version: null, conflicto: null, puedeEditar: true });
  textoRemoto = null;
  pendiente = false;
  persistir();
  poner("local");
}

/** La app avisa de que el torneo ha cambiado aquí. */
export function cambio() {
  if (!nube.archivoId) return;
  cambios++;
  pendiente = true;
  persistir();
  if (!nube.puedeEditar) return poner("solo-lectura", "Solo tienes permiso de lectura: tus cambios no se guardan en Drive.");
  if (nube.estado === "conflicto") return;
  if (!D.conectado()) return poner("sin-sesion", "Tienes cambios sin subir a Drive: conecta para guardarlos.");
  poner("pendiente");
  clearTimeout(temporizador);
  temporizador = setTimeout(subir, ESPERA_SUBIDA);
}

async function subir() {
  if (ocupado) { temporizador = setTimeout(subir, 400); return; }
  if (!pendiente || nube.estado === "conflicto" || !nube.puedeEditar) return;
  ocupado = true;
  const numero = cambios;
  poner("guardando");
  try {
    const remoto = await D.info(nube.archivoId);
    if (String(remoto.version) !== nube.version) {
      // Algo ha cambiado en Drive. Si el contenido es el mismo (p. ej. han movido el
      // archivo), no pasa nada; si no, es otra persona: conflicto.
      const datosRemotos = await D.leer(nube.archivoId);
      const texto = JSON.stringify(datosRemotos);
      if (texto !== textoRemoto) {
        // Otra persona ha subido algo. Si estás escribiendo, se espera para no
        // quitarte el cursor al cargar la mezcla.
        if (hooks.pausar()) { reintentar = true; return poner("pendiente"); }
        if (!juntar(remoto, datosRemotos, texto)) return;
      }
      nube.version = String(remoto.version);
    }
    const datos = hooks.datos();
    const texto = JSON.stringify(datos);
    const nuevo = await D.escribir(nube.archivoId, datos);
    nube.version = String(nuevo.version);
    nube.ultimoGuardado = new Date();
    textoRemoto = texto;
    if (cambios === numero) pendiente = false;
    persistir();
    poner("al-dia");
  } catch (e) {
    fallo(e);
  } finally {
    ocupado = false;
    if (pendiente && (reintentar || nube.estado === "al-dia")) {
      clearTimeout(temporizador);
      temporizador = setTimeout(subir, ESPERA_SUBIDA);
    }
    reintentar = false;
  }
}

/** Mira si alguien ha cambiado el archivo; si no tienes cambios a medias, los carga. */
export async function comprobar() {
  if (!nube.archivoId || !D.conectado() || ocupado || nube.estado === "conflicto" || hooks.pausar()) return;
  ocupado = true;
  try {
    const remoto = await D.info(nube.archivoId);
    if (String(remoto.version) === nube.version) return;
    const datos = await D.leer(nube.archivoId);
    const texto = JSON.stringify(datos);
    nube.version = String(remoto.version);
    if (texto === textoRemoto) { persistir(); return; }
    if (pendiente) {
      // Tienes cambios sin subir: se juntan y la subida programada lleva la mezcla.
      if (juntar(remoto, datos, texto)) poner("pendiente");
      return;
    }
    textoRemoto = texto;
    persistir();
    hooks.alRecibir(datos, remoto.lastModifyingUser?.displayName ?? "otra persona");
    poner(nube.puedeEditar ? "al-dia" : "solo-lectura");
  } catch (e) {
    fallo(e);
  } finally {
    ocupado = false;
  }
}

/** Al conectar con un archivo ya conocido (p. ej. al volver a abrir la web). */
async function alEntrar() {
  ocupado = true;
  let subirDespues = false;
  try {
    const [remoto, datos] = await Promise.all([D.info(nube.archivoId), D.leer(nube.archivoId)]);
    const texto = JSON.stringify(datos);
    nube.puedeEditar = remoto.capabilities?.canEdit !== false;
    const nadieTocó = String(remoto.version) === nube.version || texto === textoRemoto;
    if (pendiente && nadieTocó) {
      // Tus cambios hechos sin conexión: se suben (después de soltar el candado).
      nube.version = String(remoto.version);
      textoRemoto = texto;
      persistir();
      poner("pendiente");
      subirDespues = true;
    } else if (pendiente) {
      if (juntar(remoto, datos, texto)) { poner("pendiente"); subirDespues = true; }
    } else {
      nube.version = String(remoto.version);
      nube.ultimoGuardado = new Date();
      textoRemoto = texto;
      persistir();
      if (texto !== JSON.stringify(hooks.datos())) hooks.alRecibir(datos, remoto.lastModifyingUser?.displayName ?? "otra persona");
      poner(nube.puedeEditar ? "al-dia" : "solo-lectura");
    }
  } catch (e) {
    fallo(e);
  } finally {
    ocupado = false;
  }
  if (subirDespues) await subir();
}

/** Resolver un conflicto: "drive" (usar lo de Drive) o "mio" (sobrescribir Drive con lo mío). */
export function resolver(opcion) {
  const c = nube.conflicto;
  if (!c) return;
  nube.conflicto = null;
  nube.version = c.version;
  textoRemoto = c.texto;
  if (opcion === "drive") {
    pendiente = false;
    persistir();
    hooks.alRecibir(c.datos, c.quien);
    poner("al-dia");
  } else {
    persistir();
    poner("pendiente");
    pendiente = true;
    subir();
  }
}
