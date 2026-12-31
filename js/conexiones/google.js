// Conexión con Google a través del servidor chico (servidor/worker.js), que guarda cifrado el permiso.
// Acá quedan la sesión de este dispositivo y el acceso de una hora. Cada conexión usa los suyos.
import {SERVIDOR} from "../config.js";
import {leerLS, ponerLS} from "../estado.js";

const PRE = "centro-de-mando:", IDA = PRE + "ida", CERRAR = PRE + "por-cerrar"; // sesiones que falta cerrar en el servidor
const accesoDe = con => PRE + "acceso:" + con, sesionDe = con => PRE + "sesion:" + con;
const base64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export const configurado = () => !!SERVIDOR;
async function pedir(ruta, datos, sesion) {
  let r; try { r = await fetch(SERVIDOR + ruta, {method: "POST", body: JSON.stringify(datos || {}), headers: Object.assign({"Content-Type": "application/json"}, sesion ? {Authorization: "Bearer " + sesion} : {}), credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(25000)}); }
  catch (e) { throw {tipo: "red"}; }
  let j = {}; try { j = await r.json(); } catch (e) {}
  if (r.ok) return j;
  throw {tipo: j.error === "vuelta" || j.error === "permiso" || j.error === "sesion" ? j.error : "servidor"};
}
const ordenar = j => ({t: j.acceso, vence: Date.now() + (Number(j.dura) - 60) * 1000});

// ---------- Ida y vuelta a Google ----------
// Devuelve la dirección a la que hay que ir. Lo que prueba que la vuelta es de este navegador queda guardado acá.
export async function preparar({mail, elegir, conexion}) {
  const secreto = base64(crypto.getRandomValues(new Uint8Array(32))), reto = base64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secreto)));
  const {url, estado} = await pedir("/entrar", {reto, elegir: !!elegir, conexion: conexion || "drive"});
  if (!ponerLS(IDA, {secreto, estado, con: conexion || "drive", ts: Date.now(), hash: location.hash})) throw {tipo: "espacio"};
  const u = new URL(url); if (mail && !elegir) u.searchParams.set("login_hint", mail); // el mail va a Google, no al servidor
  return u.href;
}
// Al abrir la app: ¿viene de Google? Limpia la dirección enseguida y devuelve lo que trajo, o null.
export function leerVuelta() {
  const q = new URLSearchParams(location.search); if (!q.has("state") || !(q.has("code") || q.has("error"))) return null;
  const ida = leerLS(IDA); ponerLS(IDA, null);
  const bien = ida && ida.estado === q.get("state") && Date.now() - ida.ts < 15 * 60000;
  history.replaceState(null, "", location.pathname + ((bien && ida.hash) || ""));
  const con = (bien && ida.con) || "drive"; if (!bien) return {con, error: "vuelta"};
  return q.has("error") ? {con, error: q.get("error") === "access_denied" ? "permiso" : "google"} : {con, codigo: q.get("code"), estado: ida.estado, secreto: ida.secreto};
}
// Cambia lo que trajo Google por {sesion, acceso}. Todavía no guarda nada: falta saber de quién es la cuenta.
export async function canjear(vuelta) {
  if (vuelta.error) throw {tipo: vuelta.error};
  const j = await pedir("/canjear", {codigo: vuelta.codigo, estado: vuelta.estado, secreto: vuelta.secreto});
  return {sesion: j.sesion, acceso: ordenar(j)};
}

// ---------- Sesión y accesos ----------
const mia = (clave, quien) => { const x = leerLS(clave); return x && x.de === quien ? x : null; };
const vigente = (con, quien) => { const a = mia(accesoDe(con), quien); return a && a.vence > Date.now() ? a.t : null; };
export const haySesion = (con, quien) => !!mia(sesionDe(con), quien);
export const puede = (con, quien) => haySesion(con, quien) || !!vigente(con, quien);
export function guardar(con, quien, {sesion, acceso}) {
  const antes = leerLS(sesionDe(con));
  if (!ponerLS(sesionDe(con), {de: quien, s: sesion})) throw {tipo: "espacio"};
  ponerLS(accesoDe(con), Object.assign({de: quien}, acceso));
  if (antes && antes.s) cerrar(antes.s);
}
// {t, nuevo}: el acceso guardado si todavía sirve, o uno nuevo del servidor sin molestar a la persona.
export async function acceso(con, quien) {
  const t = vigente(con, quien); if (t) return {t, nuevo: false};
  const s = mia(sesionDe(con), quien); if (!s) throw {tipo: "vencido"};
  let j, mal; try { j = await pedir("/acceso", {}, s.s); } catch (e) { mal = e; }
  const ahora = mia(sesionDe(con), quien); if (!ahora || ahora.s !== s.s) throw {tipo: "cancelada"}; // se desconectó o reconectó mientras tanto
  if (mal) { if (mal.tipo !== "sesion") throw mal; ponerLS(sesionDe(con), null); throw {tipo: "vencido"}; }
  const a = ordenar(j); ponerLS(accesoDe(con), Object.assign({de: quien}, a));
  return {t: a.t, nuevo: true};
}
export const descartar = ({sesion}) => { cerrar(sesion); }; // la persona dijo que no: la sesión nueva no se usa
export const olvidarAcceso = con => ponerLS(accesoDe(con), null);
// Corta este dispositivo, o todos los de la cuenta. Acá es inmediato; si no hay conexión, el servidor se entera después.
export function salir(con, todos) {
  const s = leerLS(sesionDe(con)); ponerLS(accesoDe(con), null); ponerLS(sesionDe(con), null);
  return s && s.s ? cerrar(s.s, todos) : Promise.resolve(true);
}
function cerrar(s, todos) { ponerLS(CERRAR, (leerLS(CERRAR) || []).filter(x => x.s !== s).concat({s, todos: !!todos})); return cerrarPendientes(); }
export async function cerrarPendientes() {
  let bien = true;
  for (const x of leerLS(CERRAR) || []) {
    try { await pedir("/cerrar", {todos: x.todos}, x.s); } catch (e) { bien = false; continue; }
    const quedan = (leerLS(CERRAR) || []).filter(y => y.s !== x.s); ponerLS(CERRAR, quedan.length ? quedan : null);
  }
  return bien;
}
