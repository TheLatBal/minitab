// Lo que puede ver cualquiera. La pantalla pública y el archivo publico.json salen de aquí.
//
// Nunca salen: el grupo de cada sala, quién ha subido, el nivel de los jueces, ni nada
// de rondas sin publicar. Las salas se listan por nombre (el sorteo ya les dio nombre
// al azar), para que el orden no delate quién va primero.

import { tabEquipos, tabOradores } from "./clasificacion.js";
import { POSICIONES, equipo, juez, orador } from "./modelo.js";

export function vistaPublica(t) {
  const rondas = [];
  for (const r of t.rondas) {
    if (!r.sorteo_publicado) continue;
    const debates = [...r.debates].sort((a, b) => a.sala.localeCompare(b.sala, "es", { numeric: true }))
      .map((d) => {
        const fila = {
          sala: d.sala,
          equipos: Object.fromEntries(POSICIONES.map((p) => [p, equipo(t, d.equipos[p]).nombre])),
          jueces: d.jueces.map((j) => juez(t, j).nombre),        // el primero preside
          trainees: d.trainees.map((j) => juez(t, j).nombre),
        };
        if (r.resultados_publicados && d.resultado && r.fase === "semifinales") {
          fila.pasan = POSICIONES.filter((p) => d.resultado.puestos[p] === 1).map((p) => equipo(t, d.equipos[p]).nombre);
        } else if (r.resultados_publicados && d.resultado && r.eliminatoria) {
          const ganadora = POSICIONES.find((p) => d.resultado.puestos[p] === 1);
          fila.ganador = equipo(t, d.equipos[ganadora]).nombre;
        } else if (r.resultados_publicados && d.resultado) {
          fila.resultado = Object.fromEntries(POSICIONES.map((p) => {
            const res = { puesto: d.resultado.puestos[p] };
            if (t.puntuaciones_oradores_publicas) {
              res.oradores = d.resultado.oradores[p].map((oid, k) =>
                [orador(t, oid)[0].nombre, d.resultado.puntuaciones[p][k]]);
            }
            return [p, res];
          }));
        }
        return fila;
      });
    rondas.push({ ronda: r.fase === "semifinales" ? "Semifinales" : r.eliminatoria ? "Final" : r.numero, debates });
  }

  const vista = { torneo: t.nombre, actualizado: new Date().toISOString(), rondas };
  const mostrarSumas = t.puntuaciones_oradores_publicas || t.tab_oradores_publico;
  if (t.tab_equipos_publico) {
    vista.tab_equipos = tabEquipos(t, true).map((f) => ({
      puesto: f.puesto, equipo: f.equipo, puntos: f.puntos,
      ...(mostrarSumas ? { suma_oradores: f.suma_oradores } : {}),
    }));
  }
  if (t.tab_oradores_publico) {
    vista.tab_oradores = tabOradores(t, true, t.top_oradores);
  }
  return vista;
}
