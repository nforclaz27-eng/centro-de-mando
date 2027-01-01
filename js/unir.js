// Une los datos de dos dispositivos, elemento por elemento. Da lo mismo en qué orden se unan.
import {clon} from "./util.js";
import {PARTES, modDe} from "./datos.js";

// Texto estable para comparar: no depende del orden de los campos ni de la hora de guardado.
export const canon = x => JSON.stringify(x, (k, v) => k === "actualizado" ? undefined
  : v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(c => [c, v[c]])) : v);
const mayor = (x, y) => { const a = canon(x) || "", b = canon(y) || ""; return a.length !== b.length ? a.length > b.length : a >= b; };
const elegir = (x, y, mx, my) => mx !== my ? (mx > my ? x : y) : mayor(x, y) ? x : y;
const porId = (p, q) => p.id < q.id ? -1 : 1;
const claves = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();

function unirHabito(x, y) {
  const h = Object.assign({}, elegir(x, y, modDe(x), modDe(y))), marcas = {}, hechos = new Set();
  claves(x.marcas, y.marcas).forEach(k => { const a = x.marcas[k], b = y.marcas[k];
    marcas[k] = !a ? b : !b ? a : a.ts !== b.ts ? (a.ts > b.ts ? a : b) : a.v ? a : b; });
  [...x.hechos, ...y.hechos].forEach(k => { if (!marcas[k]) hechos.add(k); });   // sin marca: cumplido en cualquiera de los dos
  Object.entries(marcas).forEach(([k, m]) => { if (m.v) hechos.add(k); });       // con marca: manda la última, también si desmarca
  h.marcas = marcas; h.hechos = [...hechos].sort();
  return h;
}
function unirLista(a, b, borrados, unirDos) {
  const mb = new Map(b.map(x => [x.id, x])), ya = new Set(a.map(x => x.id));
  return a.map(x => { const y = mb.get(x.id); return !y ? x : unirDos ? unirDos(x, y) : elegir(x, y, modDe(x), modDe(y)); })
    .concat(b.filter(y => !ya.has(y.id)))
    .filter(x => !(borrados[x.id] >= modDe(x)));
}
function unirPomodoro(a, b, prim) {
  const r = Math.max(a.reinicio || 0, b.reinicio || 0), bloques = {}, conteo = {}, minutos = {};
  // Lo contado sin detalle (viene de un respaldo) no se suma dos veces: vale el mayor. Los bloques propios se unen por id.
  const lado = p => { const vale = (p.reinicio || 0) === r, c = vale ? Object.assign({}, p.conteo) : {}, m = vale ? Object.assign({}, p.minutos) : {};
    Object.entries(p.bloques).forEach(([id, x]) => { if (vale) { c[x.k] = (c[x.k] || 0) - 1; m[x.k] = (m[x.k] || 0) - x.min; }
      if (vale || x.ts > r) bloques[id] = bloques[id] ? elegir(bloques[id], x, 0, 0) : x; });
    return {c, m}; };
  const A = lado(a), B = lado(b);
  claves(A.c, B.c).forEach(k => { const n = Math.max(0, A.c[k] || 0, B.c[k] || 0); if (n) conteo[k] = n; });
  claves(A.m, B.m).forEach(k => { const n = Math.max(0, A.m[k] || 0, B.m[k] || 0); if (n) minutos[k] = n; });
  Object.values(bloques).forEach(x => { conteo[x.k] = (conteo[x.k] || 0) + 1; minutos[x.k] = (minutos[x.k] || 0) + x.min; });
  const vivo = t => t && (Number(t.rev) || 1) > r ? t : null, ta = vivo(a.timer), tb = vivo(b.timer), rev = t => t ? Number(t.rev) || 1 : 0;
  return Object.assign({}, prim, {bloques, conteo, minutos, reinicio: r, timer: elegir(ta, tb, rev(ta), rev(tb))});
}

export function unir(x, y) {
  let [a, b] = [clon(x), clon(y)];
  if ((b.actualizado || 0) > (a.actualizado || 0) || ((b.actualizado || 0) === (a.actualizado || 0) && !mayor(a, b))) [a, b] = [b, a]; // «a» es el más reciente: manda en el orden
  const o = Object.assign({}, b, a), borrados = {};
  claves(a.borrados, b.borrados).forEach(k => { borrados[k] = Math.max(a.borrados[k] || 0, b.borrados[k] || 0); });
  o.bandeja = unirLista(a.bandeja, b.bandeja, borrados).sort((p, q) => p.creado - q.creado || (p.id < q.id ? -1 : 1));
  o.tareas = unirLista(a.tareas, b.tareas, borrados).sort((p, q) => p.creada - q.creada || (p.id < q.id ? -1 : 1));
  o.areas = unirLista(a.areas, b.areas, borrados);
  o.habitos = unirLista(a.habitos, b.habitos, borrados, unirHabito);
  o.agenda = Object.assign({}, b.agenda, a.agenda, {fijos: unirLista(a.agenda.fijos, b.agenda.fijos, borrados).sort(porId), bloques: unirLista(a.agenda.bloques, b.agenda.bloques, borrados).sort(porId)});
  const porFecha = (p, q) => p.creada - q.creada || porId(p, q);
  o.oraciones = Object.assign({}, b.oraciones, a.oraciones, {carpetas: unirLista(a.oraciones.carpetas, b.oraciones.carpetas, borrados).sort(porFecha), fotos: unirLista(a.oraciones.fotos, b.oraciones.fotos, borrados).sort(porFecha)});
  o.dias = {};
  claves(a.dias, b.dias).forEach(k => {
    const da = a.dias[k], db = b.dias[k], l = unirLista((da || {}).prioridades || [], (db || {}).prioridades || [], borrados);
    const menor = {}; l.forEach(p => { if (p.tareaId && !(menor[p.tareaId] <= p.id)) menor[p.tareaId] = p.id; }); // la misma tarea elegida en los dos: queda una
    o.dias[k] = Object.assign({}, db, da, {prioridades: l.filter(p => !p.tareaId || menor[p.tareaId] === p.id)});
  });
  const quedan = [o.bandeja, o.tareas, o.areas, o.habitos, o.agenda.fijos, o.agenda.bloques, o.oraciones.carpetas, o.oraciones.fotos, ...Object.values(o.dias).map(d => d.prioridades)].flat();
  quedan.forEach(e => { delete borrados[e.id]; });
  o.borrados = borrados;
  o.pomodoro = unirPomodoro(a.pomodoro, b.pomodoro, Object.assign({}, b.pomodoro, a.pomodoro));
  o.mods = {};
  claves(a.mods, b.mods).forEach(k => { o.mods[k] = Math.max(a.mods[k] || 0, b.mods[k] || 0); });
  Object.entries(PARTES).forEach(([n, p]) => p.poner(o, elegir(p.leer(a), p.leer(b), a.mods[n] || 0, b.mods[n] || 0)));
  o.actualizado = Math.max(a.actualizado || 0, b.actualizado || 0);
  return clon(o);
}
