// Algoritmo húngaro: dada una matriz de costes, empareja filas con columnas
// minimizando el coste total. Es lo que hace scipy.optimize.linear_sum_assignment
// (y la librería munkres que usa Tabbycat).
//
// Admite matrices rectangulares: se rellenan con ceros hasta hacerlas cuadradas y
// solo se devuelven las parejas reales. Con más filas que columnas, algunas filas se
// quedan sin pareja; con más columnas que filas, sobran columnas.

/**
 * @param {number[][]} C  matriz de costes (filas x columnas), números finitos
 * @returns {[number, number][]}  parejas [fila, columna], ordenadas por fila
 */
export function asignar(C) {
  const n0 = C.length;
  const m0 = n0 ? C[0].length : 0;
  if (!n0 || !m0) return [];
  const n = Math.max(n0, m0);
  const coste = (i, j) => (i < n0 && j < m0 ? C[i][j] : 0);

  // Versión O(n³) con potenciales (índices desde 1; la columna 0 es auxiliar).
  const u = new Float64Array(n + 1);
  const v = new Float64Array(n + 1);
  const p = new Int32Array(n + 1);   // p[j] = fila asignada a la columna j
  const way = new Int32Array(n + 1);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Float64Array(n + 1).fill(Infinity);
    const usada = new Uint8Array(n + 1);
    do {
      usada[j0] = 1;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (usada[j]) continue;
        const cur = coste(i0 - 1, j - 1) - u[i0] - v[j];
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= n; j++) {
        if (usada[j]) { u[p[j]] += delta; v[j] -= delta; } else { minv[j] -= delta; }
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }

  const parejas = [];
  for (let j = 1; j <= n; j++) {
    if (p[j] - 1 < n0 && j - 1 < m0) parejas.push([p[j] - 1, j - 1]);
  }
  return parejas.sort((a, b) => a[0] - b[0]);
}
