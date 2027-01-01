// Lleva la conexión con Drive: cuándo sincronizar, en qué estado está, conectar y desconectar.
import {st, cuenta, cambiarDueno, marcarConectada, vaciarDispositivo, unirRemotos, refrescar, alCambiar, leerLS, ponerLS} from "../estado.js";
import {hayDatos} from "../datos.js";
import * as google from "./google.js";
import {crearDrive} from "./drive.js";
import {ronda} from "./ronda.js";
import {rondaFotos} from "./fotos-drive.js";
import * as fotos from "../fotos.js";

const META = "centro-de-mando:sync"; // {id, rev, pendiente, ultima}
const FOTOS = "centro-de-mando:fotos-drive"; // {de, raiz, c, f}: qué archivo de Drive es cada carpeta y cada foto
const meta = () => leerLS(META) || {};
const cambiarMeta = m => ponerLS(META, Object.assign(meta(), m));
let fallo = "", reloj = null, oyente = () => {}, ocupado = false, otraVez = false;
export const alCambiarEstado = fn => { oyente = fn; };

// ---------- Fotos de Oraciones ----------
const mapaFotos = () => { const m = leerLS(FOTOS), c = cuenta(); return m && c && m.de === c.id ? m : {de: c && c.id, raiz: "", c: {}, f: {}}; };
let memoria = null; // evita releer el mapa por cada foto que se dibuja
const mapaMem = () => memoria || (memoria = mapaFotos());
export const fotoEnDrive = id => !!mapaMem().f[id];
export const fotosPendientes = () => st.oraciones.fotos.filter(f => fotos.aca.fotos.has(f.id) && !fotoEnDrive(f.id)).length;
let enCurso = false; // queda algo de fotos por acomodar en Drive
const vuelta = {firma: "", falta: false, proxima: 0, espera: 45000};
const firmaFotos = () => JSON.stringify([(cuenta() || {}).id, st.oraciones]);
function tocaFotos() {
  const m = mapaFotos(), hay = st.oraciones.carpetas.length || st.oraciones.fotos.length || m.raiz || Object.keys(m.f).length;
  if (!hay && !vuelta.firma) return false;
  if (firmaFotos() !== vuelta.firma) { vuelta.espera = 45000; return true; }
  return fotosPendientes() > 0 || (vuelta.falta && Date.now() >= vuelta.proxima);
}
async function sincronizarFotos(drive, vigente) {
  const firma = firmaFotos(), fin = Date.now() + 60000;
  const otra = await rondaFotos(drive, {estado: () => st, mapa: mapaFotos, anotar: m => { memoria = null; ponerLS(FOTOS, m); }, tengo: id => fotos.aca.fotos.has(id), leer: fotos.leerFoto,
    faltaMini: id => !fotos.aca.minis.has(id), ponerMini: async (id, b) => { try { await fotos.guardar(id, {mini: await fotos.hacerMini(b)}); } catch (e) { if (!e || e.tipo !== "formato") throw {tipo: "espacio"}; } },
    vigente, cortar: () => !!meta().pendiente || Date.now() > fin, avisar: () => oyente()});
  const avance = [fotosPendientes(), fotos.aca.minis.size].join(); vuelta.seguidas = avance === vuelta.avance ? (vuelta.seguidas || 0) + 1 : 0; vuelta.avance = avance;
  if (otra && vuelta.seguidas < 8) return true; // si Drive no termina de quedar igual, no insiste sin parar
  vuelta.firma = firma; vuelta.falta = st.oraciones.fotos.some(f => !fotos.aca.minis.has(f.id)); // otro dispositivo todavía la está subiendo
  if (vuelta.falta) { vuelta.proxima = Date.now() + vuelta.espera - 5000; vuelta.espera = Math.min(vuelta.espera * 2, 1800000); }
  return false;
}
// La foto completa se baja recién cuando se abre, y queda guardada en el dispositivo.
export async function bajarFoto(id, otra) {
  const c = cuenta(), arch = mapaMem().f[id]; if (!arch) throw {tipo: "noesta"};
  if (!conectada() || !puede() || !navigator.onLine) throw {tipo: "red"};
  let b; try { b = await crearDrive((await google.acceso("drive", c.id)).t).fotos.bajar(arch); }
  catch (e) { if (e.tipo !== "vencido" || otra) throw e; google.olvidarAcceso("drive"); return bajarFoto(id, true); }
  try { await fotos.guardar(id, {foto: b}); } catch (e) {} // sin lugar: se ve igual, pero no queda guardada
  return b;
}
window.addEventListener("storage", e => { if (e.key === FOTOS || e.key === null) memoria = null; });

export const conectada = () => google.configurado() && !!(cuenta() || {}).conectada;
const puede = () => { const c = cuenta(); return !!c && google.puede("drive", c.id); };
export function estado() {
  if (!conectada()) return {e: "no"};
  const m = meta(), base = {mail: cuenta().mail, ultima: m.ultima || 0, pendiente: !!m.pendiente || enCurso || fotosPendientes() > 0};
  const e = !navigator.onLine ? "sinred" : !puede() ? "reconectar" : fallo === "red" ? "sinred" : fallo ? "error" : base.pendiente ? "pendiente" : "ok";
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
  ocupado = true; let r, recien = false, masFotos = false;
  try {
    r = await conCandado(async () => {
      const a = await google.acceso("drive", quien); recien = a.nuevo;
      const drive = crearDrive(a.t), vigente = () => { const c = cuenta(); if (!c || c.id !== quien || !c.conectada) throw {tipo: "cancelada"}; refrescar(); };
      await ronda(drive, {
      estado: () => st,
      unir: l => unirRemotos(l, !meta().ultima),
      visto: meta, pendiente: () => !!meta().pendiente,
      vigente,
      listo: (id, rev, txt) => cambiarMeta({id, rev, pendiente: JSON.stringify(st) !== txt, ultima: Date.now()})
      });
      if (tocaFotos()) { if (st.oraciones.fotos.length || Object.keys(mapaFotos().f).length) enCurso = true; oyente(); masFotos = await sincronizarFotos(drive.fotos, vigente); }
      enCurso = masFotos; // primero los datos: así nadie más ve una foto sin saber de qué carpeta es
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
  else if (masFotos) { otraVez = false; programar(400); }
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
      if (!act || otra) { cambiarDueno(yo); ponerLS(META, {pendiente: true}); memoria = null; } else { marcarConectada(true); cambiarMeta({pendiente: true}); }
      google.guardar("drive", yo.id, acc);
    }, true);
  } catch (e) { google.descartar(acc); throw e; }
  fallo = ""; oyente(); sincronizar();
  return true;
}
// Devuelve false si el servidor todavía no se enteró: se le avisa apenas se pueda.
export async function desconectar({borrarDeAca, todos}) {
  marcarConectada(false); enCurso = false; const aviso = google.salir("drive", todos); clearTimeout(reloj); fallo = "";
  const ids = [...st.oraciones.fotos.map(f => f.id), ...Object.keys(st.borrados)].filter(i => fotos.aca.fotos.has(i) || fotos.aca.minis.has(i));
  if (borrarDeAca) await conCandado(() => { ponerLS(META, null); ponerLS(FOTOS, null); memoria = null; vaciarDispositivo(); }, true);
  if (borrarDeAca) await fotos.borrar(ids).catch(() => {});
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
