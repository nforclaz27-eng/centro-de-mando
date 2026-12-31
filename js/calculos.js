// Cuentas de hábitos, fechas y orden. No tocan la pantalla.
import {clave, desde, SEM, CORTO, PESO, plural} from "./util.js";

export const dm = d => d.getDate() + "/" + (d.getMonth() + 1);
export function lunes(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; }
export function finSem(l) { const f = new Date(l); f.setDate(f.getDate() + 6); return f; }
export function enSemana(h, l) { const a = clave(l), b = clave(finSem(l)); return h.hechos.filter(k => k >= a && k <= b).length; }
const tocaDia = (h, d) => h.tipo === "fijo" ? h.dias.includes(d.getDay()) : true;

// Fijo: días seguidos, contando solo los que tocan. Variable: semanas cumplidas seguidas. Lo de hoy o esta semana suma, pero no corta.
export function racha(h, hoy) {
  const set = new Set(h.hechos), d = hoy ? new Date(hoy) : new Date();
  let n = 0;
  if (h.tipo === "fijo") {
    if (!h.dias.length) return 0;
    for (let i = 0; i < 400; i++) {
      if (h.dias.includes(d.getDay())) { if (set.has(clave(d))) n++; else if (i > 0) break; }
      d.setDate(d.getDate() - 1);
    }
    return n;
  }
  const w = lunes(d);
  if (enSemana(h, w) >= h.veces) n++;
  for (let i = 0; i < 60; i++) { w.setDate(w.getDate() - 7); if (enSemana(h, w) >= h.veces) n++; else break; }
  return n;
}
export const tipoDe = h => h.tipo === "variable" ? "semana" : h.dias.length === 7 ? "diario" : "dias";
export function describir(h) {
  const t = tipoDe(h);
  if (t === "semana") return plural(h.veces, "vez", "veces") + " por semana";
  if (t === "diario") return "Todos los días";
  const s = SEM.filter(x => h.dias.includes(x));
  if (s.length === 5 && !h.dias.includes(0) && !h.dias.includes(6)) return "Lunes a viernes";
  return s.map(x => CORTO[x]).join(", ");
}
export function habitosDel(habitos, d) { const k = clave(d), l = lunes(d); return habitos.filter(h => tocaDia(h, d) && (h.tipo === "fijo" || enSemana(h, l) < h.veces || h.hechos.includes(k))); }
export function fechaLinda(k) {
  if (!k) return "";
  const m = new Date(), a = new Date(); m.setDate(m.getDate() + 1); a.setDate(a.getDate() - 1);
  if (k === clave()) return "Hoy"; if (k === clave(m)) return "Mañana"; if (k === clave(a)) return "Ayer";
  const x = desde(k), otro = x.getFullYear() !== new Date().getFullYear();
  return CORTO[x.getDay()] + " " + dm(x) + (otro ? "/" + String(x.getFullYear()).slice(2) : "");
}
const fk = t => t.fecha || "9999";
export const ordenTareas = (a, b) => (a.hecha - b.hecha) || (PESO[a.prioridad] - PESO[b.prioridad]) || (fk(a) < fk(b) ? -1 : fk(a) > fk(b) ? 1 : 0) || (a.creada - b.creada);
