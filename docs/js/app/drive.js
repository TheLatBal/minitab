// Google Drive desde el navegador, sin servidor:
//   - Google Identity Services (token de acceso) para entrar con la cuenta de cada persona
//   - Google Picker para que elija carpeta o archivo
//   - Drive API v3 para leer y escribir el archivo del torneo
//
// Permiso pedido: drive.file. La web solo ve los archivos que crea ella o que la persona
// elige en el Picker; nunca el resto de su Drive.

import { CONFIG_DRIVE } from "./config-drive.js";

const PERMISO = "https://www.googleapis.com/auth/drive.file";
const API = "https://www.googleapis.com/drive/v3";
const SUBIDA = "https://www.googleapis.com/upload/drive/v3";
const CARPETA = "application/vnd.google-apps.folder";
const CAMPOS = "id,name,version,modifiedTime,lastModifyingUser(displayName,emailAddress),webViewLink,parents,capabilities(canEdit)";

let token = null;
let caduca = 0;
let clienteToken = null;
let listo = null;

export class SinSesion extends Error {
  constructor() { super("La sesión de Google ha caducado: pulsa «Conectar con Google Drive»."); }
}

export const driveConfigurado = () => Boolean(CONFIG_DRIVE.clientId && CONFIG_DRIVE.apiKey && CONFIG_DRIVE.appId);
export const conectado = () => Boolean(token) && Date.now() < caduca;
export const scriptsListos = () => Boolean(window.google?.accounts?.oauth2 && window.google?.picker);

function cargarScript(src) {
  return new Promise((ok, mal) => {
    if (document.querySelector(`script[src="${src}"]`)) return ok();
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = ok;
    s.onerror = () => mal(new Error(`No se ha podido cargar ${src}. ¿Hay conexión a internet?`));
    document.head.append(s);
  });
}

/** Carga las librerías de Google. Conviene llamarlo pronto: el botón de conectar tiene que
 *  abrir la ventana de Google en el mismo clic, sin esperar a descargar nada. */
export function preparar() {
  listo ??= (async () => {
    await Promise.all([
      cargarScript("https://accounts.google.com/gsi/client"),
      cargarScript("https://apis.google.com/js/api.js"),
    ]);
    await new Promise((ok) => window.gapi.load("picker", ok));
  })();
  return listo;
}

/** Abre la ventana de Google para entrar. Llamar desde un clic: si las librerías aún no
 *  han terminado de cargar, se espera un momento (el clic sigue contando unos segundos). */
export async function conectar() {
  if (!scriptsListos()) {
    try {
      await preparar();
    } catch (e) {
      listo = null;   // para reintentar la descarga en el próximo clic
      throw e;
    }
  }
  return pedirToken();
}

function pedirToken() {
  return new Promise((ok, mal) => {
    clienteToken ??= window.google.accounts.oauth2.initTokenClient({
      client_id: CONFIG_DRIVE.clientId,
      scope: PERMISO,
      callback: () => {},
    });
    clienteToken.callback = (r) => {
      if (r.error) return mal(new Error(`Google no ha dado permiso (${r.error}).`));
      token = r.access_token;
      caduca = Date.now() + (Number(r.expires_in || 3600) - 60) * 1000;
      ok();
    };
    clienteToken.error_callback = (e) =>
      mal(new Error(e?.type === "popup_closed" ? "Has cerrado la ventana de Google sin terminar."
        : e?.type === "popup_failed_to_open" ? "El navegador ha bloqueado la ventana de Google: permite las ventanas emergentes de esta web."
          : "No se ha podido conectar con Google."));
    clienteToken.requestAccessToken({ prompt: "" });
  });
}

export function desconectar() {
  if (token && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(token, () => {});
  token = null;
  caduca = 0;
}

async function pedir(url, opciones = {}) {
  if (!conectado()) throw new SinSesion();
  const r = await fetch(url, { ...opciones, headers: { Authorization: `Bearer ${token}`, ...(opciones.headers ?? {}) } });
  if (r.status === 401) { token = null; throw new SinSesion(); }
  if (!r.ok) {
    let detalle = "";
    try { detalle = (await r.json()).error?.message ?? ""; } catch { /* sin detalle */ }
    const e = new Error(r.status === 404
      ? "Drive no encuentra el archivo, o no te deja abrirlo con esta web. Vuelve a elegirlo con «Abrir un torneo de Drive»."
      : r.status === 403 ? `Drive no te deja hacer esto (${detalle || "sin permiso"}). ¿Tienes permiso de edición en la carpeta?`
        : `Drive ha respondido con un error ${r.status}${detalle ? `: ${detalle}` : ""}.`);
    e.estado = r.status;
    throw e;
  }
  return r;
}

const conDrives = "supportsAllDrives=true";

/** Datos del archivo: nombre, versión (sube con cada cambio), quién lo tocó, enlace... */
export async function info(id) {
  return (await pedir(`${API}/files/${id}?fields=${CAMPOS}&${conDrives}`)).json();
}

export async function leer(id) {
  return (await pedir(`${API}/files/${id}?alt=media&${conDrives}`)).json();
}

export async function crearCarpeta(nombre) {
  return (await pedir(`${API}/files?fields=id,name,webViewLink&${conDrives}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: nombre, mimeType: CARPETA }),
  })).json();
}

/** Crea el archivo del torneo (en una carpeta, si se da). Devuelve sus datos. */
export async function crearArchivo(nombre, datos, carpetaId = null) {
  const limite = `minitab${Math.random().toString(36).slice(2)}`;
  const metadatos = { name: nombre, mimeType: "application/json", appProperties: { minitab: "1" } };
  if (carpetaId) metadatos.parents = [carpetaId];
  const cuerpo = [
    `--${limite}`, "Content-Type: application/json; charset=UTF-8", "", JSON.stringify(metadatos),
    `--${limite}`, "Content-Type: application/json", "", JSON.stringify(datos),
    `--${limite}--`, "",
  ].join("\r\n");
  return (await pedir(`${SUBIDA}/files?uploadType=multipart&fields=${CAMPOS}&${conDrives}`, {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${limite}` },
    body: cuerpo,
  })).json();
}

/** Sobrescribe el contenido del archivo. Devuelve los datos nuevos (con la versión nueva). */
export async function escribir(id, datos) {
  return (await pedir(`${SUBIDA}/files/${id}?uploadType=media&fields=${CAMPOS}&${conDrives}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(datos),
  })).json();
}

function abrirSelector(vistas, titulo, seleccionables) {
  return new Promise((ok) => {
    const p = window.google.picker;
    const constructor = new p.PickerBuilder()
      .setDeveloperKey(CONFIG_DRIVE.apiKey)
      .setAppId(CONFIG_DRIVE.appId)
      .setOAuthToken(token)
      .setLocale("es")
      .setTitle(titulo)
      .setSelectableMimeTypes(seleccionables)
      .enableFeature(p.Feature.SUPPORT_DRIVES)
      .setCallback((d) => {
        if (d.action === p.Action.PICKED) ok(d.docs[0]);
        else if (d.action === p.Action.CANCEL) ok(null);
      });
    for (const v of vistas) constructor.addView(v);
    constructor.build().setVisible(true);
  });
}

/** Elegir el archivo de un torneo (también de carpetas compartidas contigo). */
export function elegirArchivo() {
  if (!conectado()) return Promise.reject(new SinSesion());
  const p = window.google.picker;
  const json = "application/json";
  return abrirSelector([
    new p.DocsView(p.ViewId.DOCS).setMimeTypes(json).setOwnedByMe(false),
    new p.DocsView(p.ViewId.DOCS).setMimeTypes(json).setIncludeFolders(true),
    new p.DocsView(p.ViewId.DOCS).setMimeTypes(json).setIncludeFolders(true).setEnableDrives(true),
  ], "Elige el archivo del torneo (minitab - ….json)", json);
}

/** Elegir una carpeta donde guardar el torneo. */
export function elegirCarpeta() {
  if (!conectado()) return Promise.reject(new SinSesion());
  const p = window.google.picker;
  return abrirSelector([
    new p.DocsView(p.ViewId.FOLDERS).setMimeTypes(CARPETA).setIncludeFolders(true).setSelectFolderEnabled(true),
    new p.DocsView(p.ViewId.FOLDERS).setMimeTypes(CARPETA).setOwnedByMe(false).setSelectFolderEnabled(true),
    new p.DocsView(p.ViewId.FOLDERS).setMimeTypes(CARPETA).setEnableDrives(true).setSelectFolderEnabled(true),
  ], "Elige la carpeta donde guardar el torneo", CARPETA);
}

export const enlaceCarpeta = (id) => `https://drive.google.com/drive/folders/${id}`;
