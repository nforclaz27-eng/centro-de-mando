// Lleva la conexión con Calendar: cuándo mirar, en qué estado está, conectar y desconectar. Va aparte de la de Drive.
import {st, cuenta, aplicarExterno, refrescar, alCambiar, leerLS, ponerLS} from "../estado.js";
import {clave, desde} from "../util.js";
import {otroDia} from "../organizador.js";
import * as google from "./google.js";
import {crearDrive} from "./drive.js";
import {crearCalendar, idEvento} from "./calendar.js";
import {conciliar, lugarDe} from "./conciliar.js";

const CLAVE = "centro-de-mando:calendar", DIAS = 14; // {de, cal, vistos, tirados, eventos, mudos, ultima}. Queda solo en este dispositivo.
let fallo = "", reloj = null, oyente = () => {}, enCurso = null, otraVez = false, lista = null, lejos = {};
export const alCambiarCalendario = fn => { oyente = fn; };
const meta = () => { const m = leerLS(CLAVE), c = cuenta(); return m && c && m.de === c.id ? m : null; };
const cambiarMeta = (de, fn) => { const m = meta(); if (m && m.de === de) { fn(m); ponerLS(CLAVE, m); } };

export const conectado = () => google.configurado() && !!meta() && !!cuenta().conectada;
const puede = () => { const c = cuenta(); return !!c && google.puede("calendar", c.id); };
export function estado() {
  if (!conectado()) return {e: "no"};
  const m = meta();
  return {e: !puede() ? "reconectar" : !navigator.onLine || fallo === "red" ? "sinred" : fallo ? "error" : "ok", fallo, ultima: m.ultima || 0, mudos: m.mudos || []};
}
export const FALLOS = {apagada: "Falta activar Google Calendar en el proyecto de la app.", servidor: "No pude renovar el acceso a Google. Se reintenta solo.", google: "Google Calendar respondió con un error. Se reintenta solo."};

// ---------- Eventos para mostrar ----------
const enVentana = k => k >= clave() && k < otroDia(clave(), DIAS);
function partir(l, k) { // de eventos a minutos de ese día
  const a = desde(k).getTime(), b = desde(otroDia(k, 1)).getTime(), min = t => Math.round((t - a) / 60000);
  return (l || []).flatMap(e => e.dia ? (e.dia <= k && k < (e.diaFin || otroDia(e.dia, 1)) ? [{id: e.id, texto: e.texto, de: e.de, ini: 0, fin: 1440, todoElDia: true, ocupa: false}] : [])
    : e.desde < b && e.hasta > a ? [{id: e.id, texto: e.texto, de: e.de, ini: Math.max(0, min(e.desde)), fin: Math.min(1440, min(e.hasta)), ocupa: e.ocupa}] : []);
}
export const eventosDe = k => conectado() ? partir(enVentana(k) ? meta().eventos : lejos[k], k) : [];
// Asegura los eventos de un día lejano. false: no se pudo mirar.
export async function traer(k) {
  if (!conectado() || enVentana(k) || lejos[k]) return true;
  try { const a = await google.acceso("calendar", cuenta().id), r = await leerOtros(crearCalendar(a.t), desde(k), desde(otroDia(k, 1))); lejos[k] = r.eventos; return true; } catch (e) { return false; }
}
const simple = de => e => ({id: e.id, texto: e.texto, desde: e.desde, hasta: e.hasta, dia: e.dia, diaFin: e.diaFin, ocupa: e.ocupa, de});
async function leerOtros(api, a, b) {
  const mudos = [], cal = (meta() || {}).cal;
  if (!lista || Date.now() - lista.ts > 600000) lista = {ts: Date.now(), l: await api.calendarios()};
  const partes = await Promise.all(lista.l.filter(c => c.ver && c.id !== cal && !c.propio).map(async c => {
    try { return (await api.eventos(c.id, a, b)).filter(e => e.vivo && !e.rechazado).map(simple(c.nombre)); }
    catch (e) { if (e.tipo === "noesta" || e.estado === 403) { mudos.push(c.nombre); return []; } throw e; } // uno que no deja leer no frena a los demás
  }));
  const vistos = new Set(); // un mismo evento puede estar en dos calendarios
  return {mudos, eventos: partes.flat().filter(e => { const c = e.id + "|" + e.desde + e.dia; return !vistos.has(c) && vistos.add(c); })};
}

// ---------- Una vuelta ----------
async function calendarioPropio(api, quien) {
  const m = meta(); if (m.cal) return m.cal;
  const buscar = async () => (await api.calendarios()).filter(c => c.propio).map(c => c.id).sort()[0];
  let cal = await buscar(); if (!cal) { const nuevo = await api.crearCalendario(); cal = await buscar() || nuevo; }
  cambiarMeta(quien, x => { x.cal = cal; x.vistos = {}; x.tirados = {}; }); lista = null;
  return cal;
}
async function vuelta(api, quien) {
  const seguir = () => { const c = cuenta(); if (!c || c.id !== quien || !conectado()) throw {tipo: "cancelada"}; refrescar(); };
  let cal = await calendarioPropio(api, quien), corte = otroDia(clave(), -1), l;
  try { l = await api.eventos(cal, desde(corte), null, true); }
  catch (e) { if (e.tipo !== "noesta") throw e; seguir(); cambiarMeta(quien, x => { x.cal = ""; }); cal = await calendarioPropio(api, quien); l = await api.eventos(cal, desde(corte), null, true); } // borraron el calendario: se arma de nuevo
  const mapa = new Map(l.map(e => [e.id, e]));
  for (let paso = 0; paso < 3; paso++) {
    seguir();
    const r = conciliar(st, mapa, meta(), corte), anotar = (b, v) => cambiarMeta(quien, x => { x.vistos[b] = v; delete x.tirados[b]; });
    const puesto = (b, mod, v, lugar) => { const id = idEvento(b.id); anotar(b.id, [...v, mod]); mapa.set(id, Object.assign({id, bloque: b.id}, mapa.get(id), {vivo: true, mod}, lugar && {lugar: {fecha: b.fecha, ini: b.ini, fin: b.fin}})); };
    let mas = false;
    if (r.tomar.length || r.sacar.length) aplicarExterno(s => {
      r.tomar.forEach(t => { const b = s.agenda.bloques.find(x => x.id === t.id); if (b && lugarDe(b) === t.era) Object.assign(b, {fecha: t.fecha, ini: t.ini, fin: t.fin}); });
      const fuera = new Set(r.sacar.filter(t => s.agenda.bloques.some(b => b.id === t.id && lugarDe(b) === t.era)).map(t => t.id));
      if (fuera.size) s.agenda.bloques = s.agenda.bloques.filter(b => !fuera.has(b.id)); });
    const quedo = new Map(st.agenda.bloques.map(b => [b.id, lugarDe(b)])); // si cambió justo ahora, se resuelve en la próxima vuelta
    Object.entries(r.vistos).forEach(([b, v]) => { if (quedo.get(b) === v[0]) anotar(b, v); });
    r.sacar.forEach(t => cambiarMeta(quien, x => { delete x.vistos[t.id]; }));
    for (const id of r.mirar) { seguir(); mapa.set(id, await api.uno(cal, id)); mas = true; }
    for (const b of r.crear) { seguir(); const mod = await api.crear(cal, b); if (mod) puesto(b, mod, [lugarDe(b), b.texto, b.avisar], true); else { const e = await api.uno(cal, idEvento(b.id)); if (e) { mapa.set(e.id, e); mas = true; } } }
    for (const {b, que} of r.cambiar) { seguir(); const mod = await api.cambiar(cal, b, que), v = (meta() || {vistos: {}}).vistos[b.id] || [lugarDe(b), b.texto, b.avisar]; puesto(b, mod, [que.lugar ? lugarDe(b) : v[0], que.texto ? b.texto : v[1], que.avisar ? b.avisar : v[2]], que.lugar); }
    for (const e of r.quitar) { seguir(); await api.borrar(cal, e.id); e.vivo = false; cambiarMeta(quien, x => { delete x.vistos[e.bloque]; x.tirados[e.bloque] = 1; }); }
    if (!mas) break;
  }
  const hoy = clave(), otros = await leerOtros(api, desde(hoy), desde(otroDia(hoy, DIAS))); seguir();
  const mios = new Set(st.agenda.bloques.map(b => b.id)), sueltos = l.filter(e => e.vivo && !(e.bloque && (mios.has(e.bloque) || st.borrados[e.bloque]))).map(simple("Organizador"));
  cambiarMeta(quien, x => { x.eventos = otros.eventos.concat(sueltos); x.mudos = otros.mudos; const hay = new Set(l.map(e => e.bloque)); Object.keys(x.tirados).forEach(b => { if (!hay.has(b)) delete x.tirados[b]; }); x.ultima = Date.now(); });
  lejos = {};
}
const conCandado = fn => navigator.locks ? navigator.locks.request("centro-de-mando:calendar", {ifAvailable: true}, c => c ? fn() : "ocupado") : fn();
export function programar(ms) { clearTimeout(reloj); if (conectado()) reloj = setTimeout(sincronizar, ms); }
export function sincronizar() { if (enCurso) { otraVez = true; return enCurso; } enCurso = correr().finally(() => { enCurso = null; if (otraVez) { otraVez = false; programar(1500); } oyente(); }); return enCurso; }
async function correr() {
  clearTimeout(reloj);
  if (!conectado() || !navigator.onLine || !puede()) return;
  const quien = cuenta().id; let recien = false;
  try {
    const r = await conCandado(async () => { const a = await google.acceso("calendar", quien); recien = a.nuevo; await vuelta(crearCalendar(a.t), quien); });
    if (r === "ocupado") { programar(3000); return; }
    fallo = "";
  } catch (e) {
    const tipo = (e && e.tipo) || "google";
    if (tipo === "vencido") { fallo = ""; const c = cuenta(); if (c && c.id === quien) { if (recien) google.salir("calendar"); else { google.olvidarAcceso("calendar"); if (puede()) programar(500); } } }
    else if (tipo !== "cancelada") { fallo = ["red", "apagada", "servidor"].includes(tipo) ? tipo : "google"; programar(30000); }
  }
}
// Con datos frescos antes de organizar. Si tarda, se sigue con lo último que se vio.
export const alDia = ms => Promise.race([sincronizar(), new Promise(r => setTimeout(r, ms))]);

// ---------- Conectar y desconectar ----------
export const irAGoogle = () => google.preparar({mail: (cuenta() || {}).mail, conexion: "calendar"});
export async function conectar(vuelta) {
  const acc = await google.canjear(vuelta);
  try {
    const yo = await crearDrive(acc.acceso.t).yo(), c = cuenta();
    if (!c || !c.conectada || c.id !== yo.id) throw {tipo: "otracuenta"};
    google.guardar("calendar", c.id, acc);
    if (!meta() && !ponerLS(CLAVE, {de: c.id, cal: "", vistos: {}, tirados: {}, eventos: [], ultima: 0})) throw {tipo: "espacio"};
  } catch (e) { google.descartar(acc); throw e; }
  fallo = ""; lista = null; oyente(); sincronizar();
}
export function desconectar() { const aviso = google.salir("calendar"); clearTimeout(reloj); fallo = ""; lista = null; lejos = {}; ponerLS(CLAVE, null); oyente(); return aviso; }

export function iniciarCalendario() {
  alCambiar(({local}) => { if (local) programar(1500); else programar(4000); });
  window.addEventListener("online", () => { if (fallo === "red") fallo = ""; oyente(); sincronizar(); });
  window.addEventListener("offline", () => oyente());
  document.addEventListener("visibilitychange", () => { if (!document.hidden) sincronizar(); });
  setInterval(() => { if (!document.hidden && conectado()) sincronizar(); }, 60000);
  if (conectado()) sincronizar();
}
