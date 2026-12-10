// Mezcla de tres vías para cuando dos personas cambian el torneo a la vez.
//
// base: lo último que los dos teníais en común (lo que había en Drive la última vez que
//       coincidiste), mio: lo que tienes tú ahora, suyo: lo que hay ahora en Drive.
//
// Si cada uno ha tocado cosas distintas (tú metes el resultado del Aula 1 y otra persona
// el del Aula 2; tú añades un equipo y otra persona un juez), se juntan las dos cosas.
// Si los dos habéis cambiado lo mismo de forma distinta, lanza Choque y la app pregunta
// con qué versión quedarse.

export class Choque extends Error {
  constructor(ruta) {
    super(`Los dos habéis cambiado lo mismo (${ruta || "todo"}).`);
    this.ruta = ruta;
  }
}

const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const esObjeto = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const conIds = (lista) => lista.every((x) => esObjeto(x) && x.id != null);

export function fusionar(base, mio, suyo, ruta = "") {
  if (igual(mio, suyo)) return mio;
  if (igual(base, mio)) return suyo;     // solo ha cambiado lo suyo
  if (igual(base, suyo)) return mio;     // solo ha cambiado lo mío

  if (esObjeto(base) && esObjeto(mio) && esObjeto(suyo)) {
    const resultado = {};
    const claves = [...Object.keys(suyo), ...Object.keys(mio).filter((k) => !(k in suyo))];
    for (const k of claves) {
      const v = fusionar(base[k], mio[k], suyo[k], ruta ? `${ruta}.${k}` : k);
      if (v !== undefined) resultado[k] = v;
    }
    return resultado;
  }

  if (Array.isArray(base) && Array.isArray(mio) && Array.isArray(suyo)) {
    if (conIds(base) && conIds(mio) && conIds(suyo)) return porId(base, mio, suyo, ruta);
    return porPosicion(base, mio, suyo, ruta);
  }

  throw new Choque(ruta);
}

/** Listas de cosas con id (equipos, jueces, oradores): se emparejan por id. */
function porId(base, mio, suyo, ruta) {
  const B = new Map(base.map((x) => [x.id, x]));
  const M = new Map(mio.map((x) => [x.id, x]));
  const S = new Map(suyo.map((x) => [x.id, x]));
  const ids = [...suyo.map((x) => x.id), ...mio.map((x) => x.id).filter((id) => !S.has(id))];
  const resultado = [];
  for (const id of ids) {
    const b = B.get(id), m = M.get(id), s = S.get(id);
    const aqui = `${ruta}[${id}]`;
    if (b === undefined) {
      // nuevo: lo ha añadido uno de los dos (o los dos lo mismo)
      if (m !== undefined && s !== undefined && !igual(m, s)) throw new Choque(aqui);
      resultado.push(m ?? s);
    } else if (m === undefined && s === undefined) {
      // borrado por los dos
    } else if (m === undefined) {
      if (!igual(s, b)) throw new Choque(aqui);   // lo borraste y la otra persona lo cambió
    } else if (s === undefined) {
      if (!igual(m, b)) throw new Choque(aqui);   // lo borraron y tú lo cambiaste
    } else {
      resultado.push(fusionar(b, m, s, aqui));
    }
  }
  return resultado;
}

/** Listas sin id (rondas, salas de una ronda): se emparejan por posición; si alguien
 *  ha añadido al final (una ronda nueva), se añade. */
function porPosicion(base, mio, suyo, ruta) {
  const n = base.length;
  if (mio.length < n || suyo.length < n) throw new Choque(ruta);   // alguien ha quitado algo
  const resultado = base.map((b, i) => fusionar(b, mio[i], suyo[i], `${ruta}[${i}]`));
  const extraMio = mio.slice(n), extraSuyo = suyo.slice(n);
  if (extraMio.length && extraSuyo.length && !igual(extraMio, extraSuyo)) throw new Choque(ruta);
  return resultado.concat(extraSuyo.length ? extraSuyo : extraMio);
}
