// Números aleatorios con semilla, para que un sorteo se pueda repetir igual si hace falta.

/** Devuelve un generador con random(), shuffle(), sample() y choice(). Sin semilla, usa Math.random. */
export function crearAzar(semilla) {
  let random = Math.random;
  if (semilla !== undefined && semilla !== null) {
    // mulberry32: pequeño y suficiente para barajar
    let a = Math.floor(Number(semilla) * 2 ** 32) >>> 0 || (Number(semilla) >>> 0);
    random = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const shuffle = (lista) => {
    for (let i = lista.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [lista[i], lista[j]] = [lista[j], lista[i]];
    }
    return lista;
  };
  return {
    random,
    shuffle,
    sample: (lista, k) => shuffle([...lista]).slice(0, k),
    choice: (lista) => lista[Math.floor(random() * lista.length)],
  };
}
