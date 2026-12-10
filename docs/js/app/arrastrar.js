// Arrastrar y soltar con ratón, dedo o lápiz (Pointer Events), sin librerías.
//
//   Lo que se arrastra lleva  data-arrastrar="juez"  o  data-arrastrar="equipo".
//   Donde se suelta lleva     data-soltar="..."      (sala, juez, presidir, banquillo, equipo).
//
// Quién acepta qué lo decide `acepta(origen, destino)`, y qué pasa al soltar,
// `alSoltar(origen, destino)`; los dos reciben los data-* (dataset) de cada elemento.
// Un clic sin mover sigue siendo un clic normal (seleccionar y pulsar otro).

const UMBRAL = 6;          // píxeles que hay que mover para que empiece el arrastre
const BORDE = 70;          // cerca del borde de la ventana, la página se desplaza sola
const VELOCIDAD = 14;

export function activarArrastre({ acepta, alSoltar }) {
  let inicio = null;       // { x, y, el, id }
  let fantasma = null;     // copia que sigue al puntero
  let destino = null;
  let puntero = null;      // última posición, para el desplazamiento automático
  let animacion = null;
  let ignorarClick = false;

  function buscarDestino(x, y) {
    let el = document.elementFromPoint(x, y);
    while (el) {
      el = el.closest("[data-soltar]");
      if (!el) return null;
      if (el !== inicio.el && acepta(inicio.el.dataset, el.dataset)) return el;
      el = el.parentElement;
    }
    return null;
  }

  function marcar(nuevo) {
    if (nuevo === destino) return;
    destino?.classList.remove("destino");
    destino = nuevo;
    destino?.classList.add("destino");
  }

  function mover(x, y) {
    puntero = { x, y };
    fantasma.style.transform = `translate(${x + 14}px, ${y + 10}px)`;
    marcar(buscarDestino(x, y));
  }

  function desplazar() {
    if (!fantasma) return;
    const { y } = puntero;
    const paso = y < BORDE ? -VELOCIDAD : y > innerHeight - BORDE ? VELOCIDAD : 0;
    if (paso) {
      scrollBy(0, paso);
      marcar(buscarDestino(puntero.x, puntero.y));
    }
    animacion = requestAnimationFrame(desplazar);
  }

  function empezar() {
    fantasma = inicio.el.cloneNode(true);
    fantasma.removeAttribute("id");
    fantasma.classList.add("fantasma");
    fantasma.setAttribute("aria-hidden", "true");
    document.body.append(fantasma);
    inicio.el.classList.add("origen");
    document.body.classList.add("arrastrando");
    animacion = requestAnimationFrame(desplazar);
  }

  function terminar() {
    cancelAnimationFrame(animacion);
    fantasma?.remove();
    inicio?.el.classList.remove("origen");
    marcar(null);
    document.body.classList.remove("arrastrando");
    fantasma = null;
    inicio = null;
  }

  document.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0 || !ev.isPrimary) return;
    const el = ev.target.closest("[data-arrastrar]");
    if (el) inicio = { x: ev.clientX, y: ev.clientY, el, id: ev.pointerId };
  });

  document.addEventListener("pointermove", (ev) => {
    if (!inicio || ev.pointerId !== inicio.id) return;
    if (!fantasma) {
      if (Math.hypot(ev.clientX - inicio.x, ev.clientY - inicio.y) < UMBRAL) return;
      empezar();
    }
    ev.preventDefault();
    mover(ev.clientX, ev.clientY);
  });

  document.addEventListener("pointerup", (ev) => {
    if (!inicio || ev.pointerId !== inicio.id) return;
    if (!fantasma) { inicio = null; return; }
    const origen = { ...inicio.el.dataset };
    const sitio = destino ? { ...destino.dataset } : null;
    terminar();
    // El navegador lanza un clic justo después de soltar: que no cuente.
    ignorarClick = true;
    setTimeout(() => { ignorarClick = false; }, 0);
    if (sitio) alSoltar(origen, sitio);
  });

  document.addEventListener("pointercancel", () => { if (inicio) terminar(); });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && fantasma) { ev.stopPropagation(); terminar(); }
  }, true);
  document.addEventListener("click", (ev) => {
    if (!ignorarClick) return;
    ignorarClick = false;
    ev.stopPropagation();
    ev.preventDefault();
  }, true);
}
