// Reglas para armar el día. No tocan la pantalla ni la red. Las horas son minutos desde las 0 (540 = 9:00).
import {uid, clave, desde, PESO} from "./util.js";

export const SIN_DURACION = 30, MARGEN = 15, TOPE = .7, PASO = 5;
const dos = n => String(n).padStart(2, "0");
export const aHora = m => dos(Math.floor(m / 60) % 24) + ":" + dos(m % 60);
export const aMinutos = t => { const x = /^(\d{1,2}):(\d{2})/.exec(t || ""); return x && x[1] < 24 && x[2] < 60 ? x[1] * 60 + Number(x[2]) : null; };
export const durar = m => m < 60 ? m + " min" : Math.floor(m / 60) + " h" + (m % 60 ? " " + m % 60 : "");
export const minutoDe = d => d.getHours() * 60 + d.getMinutes();
export const otroDia = (k, n) => { const d = desde(k); d.setDate(d.getDate() + n); return clave(d); };
export const sePisan = (a, b) => a.ini < b.fin && b.ini < a.fin;
const redondear = m => Math.ceil(m / PASO) * PASO;

export const hecho = (s, b) => { const t = b.tareaId && s.tareas.find(x => x.id === b.tareaId); return t ? t.hecha : !!b.hecha; };
export const textoDe = (s, b) => { const t = b.tareaId && s.tareas.find(x => x.id === b.tareaId); return t ? t.texto : b.texto; };
export const bloquePendiente = (s, tareaId) => s.agenda.bloques.filter(b => b.tareaId === tareaId && !hecho(s, b)).sort((a, b) => a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : b.ini - a.ini)[0];
export const fijosDe = (s, k) => s.agenda.fijos.filter(f => f.dias.includes(desde(k).getDay()));
// Un bloque puede pasar la medianoche si se lo estiró en Google: lo que sigue ocupa el día siguiente.
export const bloquesDe = (s, k) => { const ayer = otroDia(k, -1);
  return s.agenda.bloques.filter(b => b.fecha === k || (b.fecha === ayer && b.fin > 1440)).map(b => b.fecha === k ? {b, ini: b.ini, fin: b.fin} : {b, ini: 0, fin: b.fin - 1440}); };

// Todo lo que pasa un día, en orden. «eventos»: los de Google Calendar, ya pasados a minutos.
export function delDia(s, k, eventos) {
  return [...fijosDe(s, k).map(f => ({tipo: "fijo", id: f.id, texto: f.nombre, ini: f.ini, fin: f.fin, ocupa: true})),
    ...(eventos || []).map(e => ({tipo: "evento", id: e.id, texto: e.texto, ini: e.ini, fin: e.fin, ocupa: e.ocupa, todoElDia: e.todoElDia, de: e.de})),
    ...bloquesDe(s, k).map(({b, ini, fin}) => ({tipo: "bloque", id: b.id, texto: textoDe(s, b), ini, fin, ocupa: true, hecha: hecho(s, b), b}))]
    .sort((a, b) => (b.todoElDia ? 1 : 0) - (a.todoElDia ? 1 : 0) || a.ini - b.ini || a.fin - b.fin || (a.id < b.id ? -1 : 1));
}
export const choques = (dia, x, sinBloque) => dia.filter(y => y.ocupa && !y.todoElDia && !(y.tipo === "bloque" && y.id === sinBloque) && sePisan(x, y));

// «ya»: el momento actual, {hoy, min}. Lo que «Reorganizar» puede mover: bloques que puso la app, sin hacer,
// que son de ese día y no empezaron, o que quedaron atrás.
export const momento = d => { const x = d || new Date(); return {hoy: clave(x), min: minutoDe(x)}; };
const paso = (b, ya) => b.fecha < ya.hoy || (b.fecha === ya.hoy && b.fin <= ya.min);
export const movible = (s, b, k, ya) => b.origen === "plan" && !hecho(s, b) && (paso(b, ya) || (b.fecha === k && !(k === ya.hoy && b.ini <= ya.min)));
const arranque = (s, k, ya) => Math.max(s.agenda.ajustes.desde, k === ya.hoy ? ya.min : 0);

// Huecos libres dentro del horario útil, dejando el margen alrededor de cada cosa.
export function huecos(ocupado, ini, fin) {
  const l = ocupado.map(o => ({ini: o.ini - MARGEN, fin: o.fin + MARGEN})).sort((a, b) => a.ini - b.ini), r = []; let p = ini;
  for (const o of l) { if (o.ini > p) r.push({ini: p, fin: Math.min(o.ini, fin)}); p = Math.max(p, o.fin); if (p >= fin) break; }
  if (p < fin) r.push({ini: p, fin});
  return r.map(h => ({ini: redondear(h.ini), fin: h.fin})).filter(h => h.fin > h.ini);
}
const orden = (a, b) => { const fa = a.fecha || "9999", fb = b.fecha || "9999"; return fa < fb ? -1 : fa > fb ? 1 : PESO[a.prioridad] - PESO[b.prioridad] || a.creada - b.creada || (a.id < b.id ? -1 : 1); };

// Arma la propuesta del día «k». No cambia nada: devuelve qué pondría y qué no entra.
export function proponer(s, k, eventos, ya) {
  const A = s.agenda.ajustes, mover = s.agenda.bloques.filter(b => movible(s, b, k, ya)), sueltos = new Set(mover.map(b => b.id));
  const ocupado = delDia(s, k, eventos).filter(x => x.ocupa && !x.todoElDia && !(x.tipo === "bloque" && sueltos.has(x.id)));
  const ini = arranque(s, k, ya), libres = huecos(ocupado, ini, A.hasta);
  // El tiempo libre se mide sin los márgenes; de eso se usa como mucho el 70 %.
  let usado = 0, libre = 0, p = ini;
  ocupado.slice().sort((a, b) => a.ini - b.ini).forEach(o => { libre += Math.max(0, Math.min(o.ini, A.hasta) - p); p = Math.max(p, o.fin); }); libre += Math.max(0, A.hasta - p);
  const tope = Math.floor(libre * TOPE), conLugar = new Set(s.agenda.bloques.filter(b => !sueltos.has(b.id) && !paso(b, ya)).map(b => b.tareaId));
  const items = [], sobran = [];
  s.tareas.filter(t => !t.hecha && !conLugar.has(t.id)).sort(orden).forEach(t => {
    const dura = t.duracion || SIN_DURACION, h = usado + dura <= tope && libres.find(x => x.fin - x.ini >= dura);
    if (!h) { sobran.push(t.id); return; }
    items.push({tareaId: t.id, ini: h.ini, fin: h.ini + dura}); usado += dura; h.ini = redondear(h.ini + dura + MARGEN);
  });
  return {k, items: items.sort((a, b) => a.ini - b.ini), sobran, libre, tope, usado};
}
// Primer lugar libre de un día para una sola cosa, o null.
export function lugar(s, k, eventos, dura, ya, sinBloque) {
  const A = s.agenda.ajustes, h = huecos(delDia(s, k, eventos).filter(x => x.ocupa && !x.todoElDia && !(x.tipo === "bloque" && x.id === sinBloque)), arranque(s, k, ya), A.hasta).find(x => x.fin - x.ini >= dura);
  return h ? {ini: h.ini, fin: h.ini + dura} : null;
}
// Qué partes de una propuesta (ya tocada a mano) se superponen con algo o entre sí. Devuelve los índices.
export function malPuestos(s, p, eventos, ya) {
  const dia = delDia(s, p.k, eventos).filter(x => x.ocupa && !x.todoElDia && !(x.tipo === "bloque" && movible(s, x.b, p.k, ya)));
  return p.items.map((x, i) => dia.some(y => sePisan(x, y)) || p.items.some((y, j) => j !== i && sePisan(x, y)) ? i : -1).filter(i => i >= 0);
}
// Pasa la propuesta aceptada a bloques. Reusa el bloque que ya tenía cada tarea; así en Google se mueve en vez de duplicarse.
export function aplicar(s, p, ya) {
  const viejos = s.agenda.bloques.filter(b => movible(s, b, p.k, ya)), quedan = new Set();
  p.items.forEach(x => {
    const t = s.tareas.find(y => y.id === x.tareaId && !y.hecha); if (!t) return;
    const b = viejos.find(y => y.tareaId === t.id && !quedan.has(y.id));
    if (b) { Object.assign(b, {fecha: p.k, ini: x.ini, fin: x.fin, texto: t.texto}); quedan.add(b.id); }
    else quedan.add(nuevoBloque(s, {fecha: p.k, ini: x.ini, fin: x.fin, texto: t.texto, tareaId: t.id, origen: "plan"}).id);
  });
  const fuera = new Set(viejos.filter(b => !quedan.has(b.id)).map(b => b.id));
  s.agenda.bloques = s.agenda.bloques.filter(b => !fuera.has(b.id));
}
export function nuevoBloque(s, o) {
  const b = {id: uid(), fecha: o.fecha, ini: o.ini, fin: o.fin, texto: o.texto, tareaId: o.tareaId || "", hecha: false, avisar: !!o.avisar, origen: o.origen === "plan" ? "plan" : "mano", creado: Date.now()};
  s.agenda.bloques.push(b); return b;
}
