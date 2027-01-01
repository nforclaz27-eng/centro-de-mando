// Forma de los datos, lectura de versiones anteriores, validación de respaldos y marcas para sincronizar.
import {uid, clon, clave, esFecha, esObj, PESO} from "./util.js";

const RECOMPENSAS = ["banco", "lotes", "ganado", "gastado", "inicioDia", "bonus", "sesion", "uso", "log"];
// Partes que se comparan enteras: gana la modificada más tarde.
export const PARTES = {
  agenda: {leer: s => s.agenda.ajustes, poner: (s, v) => { s.agenda.ajustes = v; }},
  ajustes: {leer: s => s.pomodoro.ajustes, poner: (s, v) => { s.pomodoro.ajustes = v; }},
  recompensas: {leer: s => Object.fromEntries(RECOMPENSAS.map(k => [k, s.pomodoro[k]])), poner: (s, v) => { Object.assign(s.pomodoro, v); }},
  planes: {leer: s => s.planes, poner: (s, v) => { s.planes = v; }},
  gym: {leer: s => s.gym, poner: (s, v) => { s.gym = v; }},
  estudio: {leer: s => s.estudio, poner: (s, v) => { s.estudio = v; }}
};
// Cuándo se tocó un elemento. Si nunca se editó acá, vale su propia fecha.
export const modDe = x => x.mod || Math.max(x.creada || 0, x.hechaEn || 0, x.creado || 0);
export const leerJSON = txt => JSON.parse(String(txt).replace(/^\uFEFF/, ""), (k, v) => k === "__proto__" ? undefined : v);

// Sube cuando un dispositivo sin actualizar podría pisar algo nuevo: ese deja de sincronizar hasta actualizarse.
export const ESQUEMA = 3; // 3: Oraciones
export const VERSION = 8; // misma versión que el Centro original: los respaldos sirven en los dos

// Los id de las áreas iniciales son fijos para que no se dupliquen entre dispositivos.
const areasBase = () => ["Facultad", "Personal", "Trabajo", "Salud"].map(n => ({id: "area-" + n.toLowerCase(), nombre: n}));
const ajustesBase = () => ({trabajo: 25, corto: 5, largo: 15, ciclo: 4, sonido: true, horaObjetivo: ""});
const agendaBase = () => ({ajustes: {desde: 540, hasta: 1320}, fijos: [], bloques: []}); // horario útil, horarios fijos y bloques del día
const LIMITES = {trabajo: [1, 120], corto: [1, 60], largo: [1, 90], ciclo: [1, 12]};

export function nuevo() {
  return {version: VERSION, actualizado: 0, bandeja: [], tareas: [], areas: areasBase(), habitos: [], dias: {},
    pomodoro: {ajustes: ajustesBase(), conteo: {}, minutos: {}, bloques: {}, banco: 0, lotes: [], ganado: {}, gastado: {}, inicioDia: {}, bonus: {},
      sesion: {abierta: false, redes: 0, dia: ""}, uso: null, timer: null, log: []},
    agenda: agendaBase(), oraciones: {carpetas: [], fotos: []}, planes: {}, gym: {rutinas: [], activa: "", sesion: null}, estudio: {planes: [], ajustes: {}},
    borrados: {}, mods: {}, esquema: ESQUEMA};
}

const objetos = l => Array.isArray(l) ? l.filter(esObj) : [];
const texto = (x, max) => String(x == null ? "" : x).slice(0, max);
export const nombreCarpeta = x => texto(x, 200).normalize("NFC").replace(/\s+/g, " ").trim().slice(0, 60).trim();
const nroPositivo = x => { const n = Number(x); return isFinite(n) && n > 0 ? n : 0; };

function limpiarTimer(t) {
  if (!esObj(t) || !["trabajo", "corto", "largo"].includes(t.modo) || !t.id) return null;
  const total = nroPositivo(t.total); if (!total) return null;
  if (t.corriendo && !nroPositivo(t.fin)) return null;
  return Object.assign({}, t, {total, restante: Math.min(total, nroPositivo(t.restante)), fin: nroPositivo(t.fin), corriendo: !!t.corriendo,
    inicio: nroPositivo(t.inicio), ciclo: Math.floor(nroPositivo(t.ciclo))});
}

// Lee cualquier versión anterior. Lo que todavía no tiene pantalla (planes, gym, estudio, recompensas) se conserva tal cual.
export function migrar(d) {
  if (!esObj(d)) return nuevo();
  const v = Number(d.version) || 1;
  const o = Object.assign(nuevo(), clon(d));
  o.bandeja = objetos(o.bandeja); o.tareas = objetos(o.tareas); o.habitos = objetos(o.habitos);
  o.areas = Array.isArray(d.areas) ? objetos(o.areas) : areasBase();
  ["dias", "planes", "borrados", "mods"].forEach(k => { if (!esObj(o[k])) o[k] = {}; });

  // Un id faltante se arma con la posición: importar el mismo respaldo en dos equipos da los mismos id.
  const ident = (lista, pre) => { const vistos = new Set(); lista.forEach((x, i) => {
    let id = typeof x.id === "string" || typeof x.id === "number" ? String(x.id) : "";
    if (!id || vistos.has(id)) id = pre + i + "-" + (Number(x.creada || x.creado) || 0);
    while (vistos.has(id)) id += "x";
    x.id = id; vistos.add(id); }); };
  ident(o.bandeja, "b"); ident(o.tareas, "t"); ident(o.areas, "a"); ident(o.habitos, "h");

  o.bandeja.forEach(b => { b.texto = texto(b.texto, 300); b.creado = nroPositivo(b.creado); });
  o.areas.forEach(a => { a.nombre = texto(a.nombre, 40); });
  o.tareas.forEach(t => {
    t.texto = texto(t.texto, 200);
    if (!(typeof t.prioridad === "string" && Object.hasOwn(PESO, t.prioridad))) t.prioridad = "media";
    if (!esFecha(t.fecha)) t.fecha = "";
    if (typeof t.area !== "string") t.area = "";
    t.subtareas = objetos(t.subtareas); ident(t.subtareas, "s");
    t.subtareas.forEach(s => { s.texto = texto(s.texto, 200); s.hecha = !!s.hecha; });
    t.hecha = !!t.hecha; t.creada = nroPositivo(t.creada); t.hechaEn = nroPositivo(t.hechaEn);
    if ("duracion" in t && !nroPositivo(t.duracion)) delete t.duracion; // minutos, opcional
  });
  o.habitos.forEach(h => {
    h.nombre = texto(h.nombre, 80);
    h.hechos = Array.isArray(h.hechos) ? [...new Set(h.hechos.filter(esFecha))] : [];
    h.dias = Array.isArray(h.dias) ? [...new Set(h.dias.map(Number).filter(x => Number.isInteger(x) && x >= 0 && x <= 6))] : [];
    h.veces = Math.min(7, Math.max(1, Math.round(Number(h.veces)) || 3));
    if (h.tipo !== "variable") h.tipo = "fijo";
    if (!esObj(h.marcas)) h.marcas = {};
  });
  Object.keys(o.dias).forEach(k => {
    if (!esFecha(k) || !esObj(o.dias[k])) { delete o.dias[k]; return; }
    const pr = o.dias[k].prioridades = objetos(o.dias[k].prioridades);
    pr.forEach((p, i) => { p.id = p.id ? String(p.id) : "p-" + k + "-" + i; p.texto = texto(p.texto, 200); p.hecha = !!p.hecha; p.tareaId = typeof p.tareaId === "string" ? p.tareaId : ""; });
  });

  // Antes del esquema 2, importar fechaba todo en el momento de importar. Se quita esa fecha para que no le gane a ediciones reales.
  if ((Number(d.esquema) || 1) < 2) {
    const de = l => new Set(l.map(x => x.mod).filter(Boolean)), enAreas = de(o.areas), resto = de([...o.tareas, ...o.habitos, ...o.bandeja]);
    [...o.areas, ...o.tareas, ...o.habitos, ...o.bandeja].forEach(x => { if (enAreas.has(x.mod) && resto.has(x.mod)) delete x.mod; });
  }
  o.esquema = ESQUEMA;
  [...o.areas, ...o.tareas, ...o.habitos, ...o.bandeja, ...Object.values(o.dias).flatMap(x => x.prioridades)].forEach(x => { if ("mod" in x && !nroPositivo(x.mod)) delete x.mod; });
  o.habitos.forEach(h => Object.entries(h.marcas).forEach(([k, m]) => { if (!esFecha(k) || !esObj(m) || !nroPositivo(m.ts)) delete h.marcas[k]; }));
  ["borrados", "mods"].forEach(n => Object.entries(o[n]).forEach(([k, ts]) => { if (!nroPositivo(ts)) delete o[n][k]; }));

  const p = esObj(o.pomodoro) ? o.pomodoro : {}, base = nuevo().pomodoro;
  const pn = Object.assign(base, p);
  ["conteo", "minutos", "bloques", "ganado", "gastado", "inicioDia", "bonus"].forEach(k => { if (!esObj(pn[k])) pn[k] = {}; });
  ["conteo", "minutos"].forEach(n => Object.keys(pn[n]).forEach(k => { pn[n][k] = nroPositivo(pn[n][k]); }));
  ["lotes", "log"].forEach(k => { if (!Array.isArray(pn[k])) pn[k] = []; });
  if (!esObj(pn.sesion)) pn.sesion = nuevo().pomodoro.sesion;
  Object.entries(pn.bloques).forEach(([id, b]) => { if (!esObj(b) || !esFecha(b.k) || !nroPositivo(b.min)) delete pn.bloques[id]; });
  pn.reinicio = nroPositivo(pn.reinicio);
  pn.ajustes = Object.assign(ajustesBase(), esObj(p.ajustes) ? p.ajustes : {});
  Object.entries(LIMITES).forEach(([k, [a, b]]) => { const n = Math.round(Number(pn.ajustes[k])); pn.ajustes[k] = n >= a && n <= b ? n : ajustesBase()[k]; });
  pn.ajustes.sonido = !!pn.ajustes.sonido;
  if (v < 6) Object.assign(pn, {banco: 0, lotes: [], ganado: {}, gastado: {}, log: [], uso: null}); // antes de la 6 no había puntos
  pn.timer = limpiarTimer(p.timer);
  o.pomodoro = pn;

  const ag = o.agenda = Object.assign(agendaBase(), esObj(o.agenda) ? o.agenda : {}), aj = esObj(ag.ajustes) ? ag.ajustes : {};
  const minuto = (x, max) => Number.isInteger(x) && x >= 0 && x <= max;
  ag.ajustes = minuto(aj.desde, 1439) && minuto(aj.hasta, 1440) && aj.hasta > aj.desde ? Object.assign({}, aj) : agendaBase().ajustes;
  ag.fijos = objetos(ag.fijos).filter(f => minuto(f.ini, 1439) && minuto(f.fin, 1440) && f.fin > f.ini); ident(ag.fijos, "f");
  ag.fijos.forEach(f => { f.nombre = texto(f.nombre, 80); f.dias = Array.isArray(f.dias) ? [...new Set(f.dias.filter(x => minuto(x, 6)))] : []; });
  ag.bloques = objetos(ag.bloques).filter(b => esFecha(b.fecha) && minuto(b.ini, 1439) && minuto(b.fin, 2880) && b.fin > b.ini); ident(ag.bloques, "q");
  ag.bloques.forEach(b => { b.texto = texto(b.texto, 200); if (typeof b.tareaId !== "string") b.tareaId = ""; b.hecha = !!b.hecha; b.avisar = !!b.avisar; if (b.origen !== "plan") b.origen = "mano"; b.creado = nroPositivo(b.creado); });
  [...ag.fijos, ...ag.bloques].forEach(x => { if ("mod" in x && !nroPositivo(x.mod)) delete x.mod; });

  // Acá van solo nombres y títulos: las imágenes están aparte, en js/fotos.js y en Drive.
  const or = o.oraciones = Object.assign({}, esObj(o.oraciones) ? o.oraciones : {}), unicos = l => { const v = new Set(); return objetos(l).filter(x => typeof x.id === "string" && /^[\w-]{1,60}$/.test(x.id) && !v.has(x.id) && v.add(x.id)); };
  or.carpetas = unicos(or.carpetas); or.fotos = unicos(or.fotos);
  or.carpetas.forEach(c => { c.nombre = nombreCarpeta(c.nombre) || "Sin nombre"; });
  or.fotos.forEach(f => { f.titulo = texto(f.titulo, 120); if (typeof f.carpeta !== "string") f.carpeta = ""; });
  [...or.carpetas, ...or.fotos].forEach(x => { x.creada = nroPositivo(x.creada); if ("mod" in x && !nroPositivo(x.mod)) delete x.mod; });

  if (!esObj(o.gym)) o.gym = nuevo().gym;
  if (!esObj(o.estudio)) o.estudio = nuevo().estudio;
  o.version = VERSION;
  return o;
}
export const limitar = (campo, n) => Math.min(LIMITES[campo][1], Math.max(LIMITES[campo][0], n));

// Revisa un respaldo antes de tocar nada. Devuelve {datos} o {error}.
export function leerRespaldo(txt) {
  let d; try { d = leerJSON(txt); } catch (e) { return {error: "El archivo no es un respaldo válido o está incompleto."}; }
  if (!esObj(d) || !Array.isArray(d.tareas)) return {error: "Ese archivo no parece un respaldo del Centro de mando."};
  if ((Number(d.version) || 1) > VERSION) return {error: "El respaldo es de una versión más nueva de la app. Actualizala y probá de nuevo."};
  const campo = {bandeja: "texto", tareas: "texto", areas: "nombre", habitos: "nombre"};
  for (const [lista, c] of Object.entries(campo)) {
    if (d[lista] === undefined) continue;
    if (!Array.isArray(d[lista]) || d[lista].some(x => !esObj(x) || typeof x[c] !== "string")) return {error: "El respaldo está dañado en «" + lista + "»."};
  }
  for (const k of ["dias", "pomodoro", "planes", "agenda", "gym", "estudio", "oraciones"]) if (d[k] !== undefined && !esObj(d[k])) return {error: "El respaldo está dañado en «" + k + "»."};
  let datos; try { datos = migrar(d); } catch (e) { return {error: "No pude leer ese respaldo: tiene datos con un formato inesperado."}; }
  datos.pomodoro.timer = null; // un temporizador viejo no tiene que seguir corriendo
  return {datos};
}

// Importar un respaldo trae sus carpetas y títulos, pero no saca las fotos que ya están.
export function sumarOraciones(ahora, respaldo) {
  const por = new Map(ahora.carpetas.map(c => [c.nombre.toLowerCase(), c.id])), ids = new Set(ahora.carpetas.map(c => c.id)), cambio = new Map();
  const vienen = respaldo.carpetas.filter(c => { const otra = por.get(c.nombre.toLowerCase()); if (ids.has(c.id) || !otra) return true; cambio.set(c.id, otra); return false; }); // mismo nombre: es la misma carpeta
  const juntar = (a, b) => { const m = new Map(b.map(x => [x.id, x])), ya = new Set(a.map(x => x.id)); return a.map(x => m.get(x.id) || x).concat(b.filter(x => !ya.has(x.id))); };
  return {carpetas: juntar(ahora.carpetas, vienen), fotos: juntar(ahora.fotos, respaldo.fotos.map(f => cambio.has(f.carpeta) ? Object.assign({}, f, {carpeta: cambio.get(f.carpeta)}) : f))};
}
export const contar = s => ({tareas: s.tareas.length, habitos: s.habitos.length, notas: s.bandeja.length});
export const hayDatos = s => !!(s.bandeja.length || s.tareas.length || s.habitos.length || s.agenda.fijos.length || Object.keys(s.dias).length || s.oraciones.carpetas.length || s.oraciones.fotos.length || (s.gym.rutinas || []).length || (s.estudio.planes || []).length);

const haceDias = n => { const d = new Date(); d.setDate(d.getDate() - n); return d; };
// Recorta lo muy viejo. No deja marcas de borrado: todos los dispositivos recortan igual.
export function podar(s) {
  const ks = Object.keys(s.dias).sort(); while (ks.length > 60) delete s.dias[ks.shift()];
  const hechas = s.tareas.filter(t => t.hecha).sort((a, b) => (b.hechaEn || 0) - (a.hechaEn || 0));
  if (hechas.length > 300) { const fuera = new Set(hechas.slice(300).map(t => t.id)); s.tareas = s.tareas.filter(t => !fuera.has(t.id)); }
  const kb = clave(haceDias(60)); s.agenda.bloques = s.agenda.bloques.filter(b => b.fecha >= kb);
  const kl = clave(haceDias(400)), kc = clave(haceDias(120)), tl = haceDias(400).getTime();
  s.habitos.forEach(h => { h.hechos = h.hechos.filter(k => k >= kl); Object.keys(h.marcas).forEach(k => { if (k < kl) delete h.marcas[k]; }); });
  ["conteo", "minutos"].forEach(n => Object.keys(s.pomodoro[n]).forEach(k => { if (k < kc) delete s.pomodoro[n][k]; }));
  Object.entries(s.pomodoro.bloques).forEach(([id, b]) => { if (!b || !(b.k >= kc)) delete s.pomodoro.bloques[id]; });
  Object.entries(s.borrados).forEach(([id, ts]) => { if (!(ts > tl)) delete s.borrados[id]; });
}

// Compara el antes y el después de un cambio y anota qué se modificó y qué se borró, elemento por elemento.
// Con esto la sincronización puede unir dispositivos sin pisar el archivo entero.
const firma = (x, sin) => JSON.stringify(x, (k, v) => sin.includes(k) ? undefined : v);
// Lo que vuelve al deshacer tiene que ganarle a lo que quizás ya se sincronizó.
export function revivirPomodoro(antes, ahora, ts) {
  const a = antes.pomodoro, p = ahora.pomodoro;
  if ((a.reinicio || 0) > (p.reinicio || 0)) p.reinicio = Math.max(ts, a.reinicio + 1);
  if (p.timer && ((a.timer || {}).id !== p.timer.id || p.reinicio >= p.timer.rev)) p.timer.rev = Math.max(ts, (Number((a.timer || {}).rev) || 0) + 1, (p.reinicio || 0) + 1);
}
// Un cambio siempre queda después de lo que reemplaza, aunque el reloj del dispositivo atrase.
// Con «natural» (importar sin cuenta) los elementos conservan su propia fecha.
export function sellar(antes, ahora, ts, natural) {
  const luego = x => Math.max(ts, (x || 0) + 1);
  ahora.borrados = Object.assign({}, antes.borrados);
  const lista = (va, vn, sin, extra) => {
    const m = new Map((va || []).map(x => [x.id, x]));
    (vn || []).forEach(x => {
      const v = m.get(x.id); m.delete(x.id);
      if (!v) { if (!natural) x.mod = luego(ahora.borrados[x.id]); delete ahora.borrados[x.id]; return; }
      if (natural) return;
      if (firma(x, sin) !== firma(v, sin)) x.mod = luego(modDe(v)); else if (v.mod) x.mod = v.mod;
      if (extra) extra(v, x);
    });
    m.forEach((v, id) => { ahora.borrados[id] = luego(Math.max(modDe(v), ahora.borrados[id] || 0)); });
  };
  ["bandeja", "tareas", "areas"].forEach(l => lista(antes[l], ahora[l], ["mod"]));
  ["fijos", "bloques"].forEach(l => lista(antes.agenda[l], ahora.agenda[l], ["mod"]));
  ["carpetas", "fotos"].forEach(l => lista(antes.oraciones[l], ahora.oraciones[l], ["mod"]));
  lista(antes.habitos, ahora.habitos, ["mod", "hechos", "marcas"], (v, x) => {
    const cuando = k => luego((v.marcas[k] || {}).ts);
    x.marcas = Object.assign({}, v.marcas);
    const a = new Set(v.hechos), b = new Set(x.hechos);
    b.forEach(k => { if (!a.has(k)) x.marcas[k] = {v: true, ts: cuando(k)}; });
    a.forEach(k => { if (!b.has(k)) x.marcas[k] = {v: false, ts: cuando(k)}; });
  });
  new Set(Object.keys(antes.dias).concat(Object.keys(ahora.dias))).forEach(k =>
    lista((antes.dias[k] || {}).prioridades, (ahora.dias[k] || {}).prioridades, ["mod"]));
  ahora.mods = Object.assign({}, antes.mods);
  Object.entries(PARTES).forEach(([n, p]) => { if (JSON.stringify(p.leer(antes)) !== JSON.stringify(p.leer(ahora))) ahora.mods[n] = luego(antes.mods[n]); });
  ahora.actualizado = luego(antes.actualizado);
}

export function nuevaTarea(s, txt, o) {
  o = o || {};
  const t = {id: uid(), texto: texto(txt, 200), prioridad: Object.hasOwn(PESO, o.prioridad || "") ? o.prioridad : "media", fecha: esFecha(o.fecha) ? o.fecha : "", area: o.area || "",
    subtareas: (o.subtareas || []).map(x => ({id: uid(), texto: texto(x, 200), hecha: false})), hecha: false, creada: Date.now(), hechaEn: 0};
  if (nroPositivo(o.duracion)) t.duracion = nroPositivo(o.duracion);
  s.tareas.push(t); return t;
}
