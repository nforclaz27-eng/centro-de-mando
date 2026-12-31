// Lleva la conexión con Drive: cuándo sincronizar, en qué estado está, conectar y desconectar.
import {st, cuenta, cambiarDueno, marcarConectada, vaciarDispositivo, unirRemotos, refrescar, alCambiar, leerLS, ponerLS} from "../estado.js";
import {hayDatos} from "../datos.js";
import * as google from "./google.js";
import {crearDrive} from "./drive.js";
import {ronda} from "./ronda.js";

const META = "centro-de-mando:sync"; // {id, rev, pendiente, ultima}
const meta = () => leerLS(META) || {};
const cambiarMeta = m => ponerLS(META, Object.assign(meta(), m));
let fallo = "", reloj = null, oyente = () => {}, ocupado = false, otraVez = false;
export const alCambiarEstado = fn => { oyente = fn; };

export const conectada = () => google.configurado() && !!(cuenta() || {}).conectada;
const puede = () => { const c = cuenta(); return !!c && google.puede("drive", c.id); };
export function estado() {
  if (!conectada()) return {e: "no"};
  const m = meta(), base = {mail: cuenta().mail, ultima: m.ultima || 0, pendiente: !!m.pendiente};
  const e = !navigator.onLine ? "sinred" : !puede() ? "reconectar" : fallo === "red" ? "sinred" : fallo ? "error" : m.pendiente ? "pendiente" : "ok";
  return Object.assign(base, {e, fallo});
}
export const TEXTO = {ok: "Sincronizado", pendiente: "Pendiente", sinred: "Sin conexión", reconectar: "Volver a conectar", error: "Pendiente"};
export const FALLOS = {lleno: "Tu Drive está lleno. Los cambios quedan en este dispositivo.", version: "Hay datos de una versión más nueva de la app. Actualizala para seguir sincronizando.",
  servidor: "No pude renovar el acceso a Google. Los cambios quedan guardados acá y se reintenta solo.",
  google: "Google respondió con un error. Los cambios quedan guardados acá y se reintenta solo.", espacio: "No queda espacio en este dispositivo para guardar."};

const conCandado = (fn, esperar) => navigator.locks ? navigator.locks.request("centro-de-mando:sync", esperar ? {} : {ifAvailable: true}, l => l ? fn() : "ocupado") : fn(); // una sola ventana sincroniza a la vez
export function programar(ms) { clearTimeout(reloj); if (conectada()) reloj = setTimeout(sincronizar, ms); }

export async function sincronizar() {
  clearTimeout(reloj);
  if (!conectada()) return;
  if (ocupado) { otraVez = true; return; }
  const quien = cuenta().id;
  if (!navigator.onLine || !puede()) { oyente(); return; }
  ocupado = true; let r, recien = false;
  try {
    r = await conCandado(async () => {
      const a = await google.acceso("drive", quien); recien = a.nuevo;
      return ronda(crearDrive(a.t), {
      estado: () => st,
      unir: l => unirRemotos(l, !meta().ultima),
      visto: meta, pendiente: () => !!meta().pendiente,
      vigente: () => { const c = cuenta(); if (!c || c.id !== quien || !c.conectada) throw {tipo: "cancelada"}; refrescar(); },
      listo: (id, rev, txt) => cambiarMeta({id, rev, pendiente: JSON.stringify(st) !== txt, ultima: Date.now()})
      });
    });
    fallo = "";
  } catch (e) {
    const tipo = (e && e.tipo) || "google";
    if (tipo === "vencido") { // con un acceso recién sacado ya no hay qué renovar: hace falta la persona
      const c = cuenta(); fallo = "";
      if (c && c.id === quien) { if (recien) google.salir("drive"); else google.olvidarAcceso("drive"); }
      if (!recien && puede()) programar(500);
    }
    else if (tipo !== "cancelada") fallo = tipo === "noesta" ? "google" : tipo;
    if (tipo !== "vencido" && tipo !== "cancelada" && tipo !== "version") programar(tipo === "noesta" ? 2000 : 30000);
  } finally { ocupado = false; }
  if (r === "ocupado") programar(3000);
  else if (otraVez || (!fallo && meta().pendiente && puede())) { otraVez = false; programar(1500); }
  oyente();
}

// Conectar es ir a Google y volver. Primera mitad: a qué dirección hay que ir.
export const irAGoogle = elegir => { const c = cuenta(); return google.preparar({mail: c && c.mail, elegir: elegir || !c}); };
// Segunda mitad, ya de vuelta. «confirmar(motivo, mail)» pregunta antes de unir o de cambiar de cuenta.
export async function conectar({vuelta, confirmar}) {
  const acc = await google.canjear(vuelta); let yo, act, otra;
  try {
    yo = await crearDrive(acc.acceso.t).yo(); act = cuenta(); otra = act && act.id !== yo.id;
    if (otra ? !await confirmar("otra", yo.mail, act.mail) : !act && hayDatos(st) && !await confirmar("unir", yo.mail)) { google.descartar(acc); return false; }
    await conCandado(() => {
      if (!act || otra) { cambiarDueno(yo); ponerLS(META, {pendiente: true}); } else { marcarConectada(true); cambiarMeta({pendiente: true}); }
      google.guardar("drive", yo.id, acc);
    }, true);
  } catch (e) { google.descartar(acc); throw e; }
  fallo = ""; oyente(); sincronizar();
  return true;
}
// Devuelve false si el servidor todavía no se enteró: se le avisa apenas se pueda.
export async function desconectar({borrarDeAca, todos}) {
  marcarConectada(false); const aviso = google.salir("drive", todos); clearTimeout(reloj); fallo = "";
  if (borrarDeAca) await conCandado(() => { ponerLS(META, null); vaciarDispositivo(); }, true);
  oyente(); return aviso;
}

export function iniciarSincro() {
  alCambiar(({local}) => { if (!local || !cuenta()) return; cambiarMeta({pendiente: true}); if (conectada()) { programar(2000); oyente(); } }); // agrupa cambios seguidos
  const volver = () => { google.cerrarPendientes(); if (fallo === "red") fallo = ""; oyente(); sincronizar(); };
  window.addEventListener("online", volver);
  window.addEventListener("offline", () => oyente());
  document.addEventListener("visibilitychange", () => { if (!document.hidden || meta().pendiente) sincronizar(); }); // al volver baja; al salir sube lo que falte
  setInterval(() => { if (!document.hidden && conectada()) { oyente(); if (puede()) sincronizar(); } }, 45000);
  if (google.configurado() && navigator.onLine) google.cerrarPendientes();
  if (conectada()) sincronizar();
}
export const leerVuelta = google.leerVuelta;
export const haySesion = () => { const c = cuenta(); return !!c && google.haySesion("drive", c.id); };
