// Temporizador. Todo sale de st.pomodoro.timer (con hora de fin), así sigue corriendo aunque se cierre la app.
import {uid, clave} from "./util.js";
import {st, cambiar} from "./estado.js";

export const MODOS = {trabajo: "Foco", corto: "Descanso", largo: "Descanso largo"};
const rev = () => Date.now() + Math.random();
const listo = (aj, modo, ciclo) => ({id: uid(), rev: rev(), modo, total: aj[modo] * 60000, restante: aj[modo] * 60000, fin: 0, corriendo: false, inicio: 0, ciclo: ciclo || 0, est: null});
let inicial = null;

export function actual() {
  const P = st.pomodoro;
  const t = P.timer || (inicial = inicial || listo(P.ajustes, "trabajo", 0));
  if (!t.corriendo && !t.inicio) { const total = P.ajustes[t.modo] * 60000; return Object.assign({}, t, {total, restante: total}); } // sin empezar: toma los ajustes de ahora
  return t;
}
export const restante = t => t.corriendo ? Math.max(0, t.fin - Date.now()) : t.restante;
export const empezado = t => t.corriendo || !!t.inicio;
const poner = (t, aviso) => { cambiar(s => { s.pomodoro.timer = Object.assign({}, t, {rev: rev()}); }, aviso); };

export function alternar() {
  const t = actual(), ahora = Date.now();
  if (t.corriendo) { if (t.fin <= ahora) return; poner(Object.assign({}, t, {corriendo: false, restante: t.fin - ahora, fin: 0})); }
  else poner(Object.assign({}, t, {corriendo: true, fin: ahora + t.restante, inicio: t.inicio || ahora}));
}
export function cambiarModo(modo) { poner(listo(st.pomodoro.ajustes, modo, actual().ciclo)); }
export function reiniciar() { const t = actual(); poner(listo(st.pomodoro.ajustes, t.modo, t.ciclo)); }
export function sumar10() {
  const t = actual(); if (t.modo !== "trabajo" || !empezado(t)) return false;
  poner(Object.assign({}, t, {total: t.total + 600000, restante: t.restante + 600000, fin: t.corriendo ? t.fin + 600000 : 0})); return true;
}
function siguiente(aj, t) {
  if (t.modo !== "trabajo") return listo(aj, "trabajo", t.ciclo);
  const c = t.ciclo + 1;
  return c >= aj.ciclo ? listo(aj, "largo", 0) : listo(aj, "corto", c);
}
// Cierre automático: queda fechado cuando terminó, para no pisar un bloque que ya arrancó en otro dispositivo.
export const alTerminar = (aj, x) => Object.assign(siguiente(aj, x), {rev: x.fin + 0.5});
export function saltar() { const t = actual(); cambiar(s => { s.pomodoro.timer = siguiente(s.pomodoro.ajustes, t); }, "Saltaste el " + MODOS[t.modo].toLowerCase()); }

// Cierra un bloque terminado. El id evita contarlo dos veces si la app está abierta en dos lugares.
export function revisar() {
  const t = st.pomodoro.timer;
  if (!t || !t.corriendo || t.fin > Date.now()) return null;
  let r = null;
  cambiar(s => {
    const P = s.pomodoro, x = P.timer;
    if (!x || x.id !== t.id || !x.corriendo || x.fin > Date.now()) return; // otra ventana ya lo cerró o lo cambió
    r = {modo: x.modo, tarde: Date.now() - x.fin > 5000, min: Math.round(x.total / 60000)};
    if (x.modo === "trabajo" && !P.bloques[x.id]) {
      const k = clave(new Date(x.fin));
      P.bloques[x.id] = {k, min: r.min, ts: x.fin};
      P.conteo[k] = (P.conteo[k] || 0) + 1;
      P.minutos[k] = (P.minutos[k] || 0) + r.min;
    }
    P.timer = alTerminar(P.ajustes, x);
  });
  return r;
}
