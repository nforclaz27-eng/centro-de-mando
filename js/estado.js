// Estado de la app: se guarda primero en el dispositivo y avisa cuando cambia.
// Cada cuenta de Google tiene sus propios datos: los de una nunca se mezclan con los de otra.
import {clon} from "./util.js";
import {nuevo, migrar, podar, sellar, revivirPomodoro, leerJSON, sumarOraciones} from "./datos.js";
import {unir, canon} from "./unir.js";

const PRE = "centro-de-mando:", LS = PRE + "datos", COPIA = PRE + "copia", DANADO = PRE + "danado", CUENTA = PRE + "cuenta";
export let st = nuevo();
export let guardado = true;   // false si el navegador no deja guardar
export let primeraVez = true;
export let ilegible = false; // había datos guardados pero no se pudieron leer
let crudo = null, previo = null;
const oyentes = [];
export const alCambiar = fn => oyentes.push(fn);
const avisar = info => oyentes.forEach(f => f(info || {}));

export const leerLS = k => { try { const t = localStorage.getItem(k); return t ? JSON.parse(t) : null; } catch (e) { return null; } };
export const ponerLS = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
export const cuenta = () => leerLS(CUENTA); // {id, mail, conectada}: de quién son los datos de este dispositivo

function leer() { try { return localStorage.getItem(LS); } catch (e) { guardado = false; return null; } }
function adoptar(txt) {
  try { st = migrar(leerJSON(txt)); crudo = txt; primeraVez = false; return true; }
  catch (e) { try { localStorage.setItem(DANADO, txt); } catch (e2) {} ilegible = true; return false; } // no se pisa: queda una copia de lo ilegible
}
function guardar() {
  const txt = JSON.stringify(st);
  try { localStorage.setItem(LS, txt); crudo = txt; guardado = true; } catch (e) { guardado = false; }
  primeraVez = false;
}
export function iniciar() { const t = leer(); if (t) adoptar(t); }

// Si otra ventana de la app guardó algo, se toma antes de seguir.
export function refrescar() {
  const t = leer();
  if (t === null || t === crudo) return false;
  if (!adoptar(t)) return false;
  previo = null; return true;
}
export function alVolver() { avisar({externo: refrescar()}); }
window.addEventListener("storage", e => { if (e.key === LS && refrescar()) avisar({externo: true}); else if (e.key && e.key.startsWith(PRE)) avisar({ajeno: true}); });

// Todo cambio pasa por acá. Con «aviso» se ofrece Deshacer.
export function cambiar(fn, aviso, natural) {
  refrescar();
  const antes = clon(st);
  fn(st);
  sellar(antes, st, Date.now(), natural);
  podar(st);
  previo = antes;
  guardar();
  avisar({aviso, local: true});
}
// Cambios que llegan de Google Calendar: se guardan sin tapar el Deshacer de la persona, que también los conserva.
export function aplicarExterno(fn) {
  refrescar();
  const ts = Date.now(), poner = s => { const antes = clon(s); fn(s); sellar(antes, s, ts); };
  poner(st); if (previo) poner(previo);
  guardar(); avisar({remoto: true, local: true});
}
export function deshacer() {
  if (!previo) return;
  if (refrescar()) { avisar({externo: true}); return; }
  const antes = st; st = previo; previo = null;
  sellar(antes, st, Date.now());
  revivirPomodoro(antes, st, Date.now());
  podar(st);
  guardar(); avisar({local: true});
}

// ---------- Copia anterior ----------
const id = () => (cuenta() || {}).id || "";
function guardarCopia(siempre) { const c = leerLS(COPIA); if (!siempre && c && c.de === id() && Date.now() - c.ts < 3600000) return; ponerLS(COPIA, {de: id(), ts: Date.now(), datos: st}); } // al sincronizar, una por hora alcanza
export const copiaAnterior = () => { const c = leerLS(COPIA); return c && c.datos && c.de === id() ? c : null; };

const vaciarEn = (s, datos) => { Object.keys(s).forEach(k => { delete s[k]; }); Object.assign(s, clon(datos)); };
export function reemplazar(datos, aviso) {
  guardarCopia(true); refrescar();
  datos = Object.assign({}, datos, {oraciones: sumarOraciones(st.oraciones, datos.oraciones)});
  const c = cuenta(); // con cuenta, lo importado tiene que ganarle a lo que hay en Drive
  cambiar(s => { vaciarEn(s, datos); if (c) s.pomodoro.reinicio = Date.now(); }, aviso, !c);
}
export function borrarTodo(aviso) {
  ponerLS(COPIA, null); ponerLS(DANADO, null);
  cambiar(s => { vaciarEn(s, nuevo()); s.pomodoro.reinicio = Date.now(); }, aviso);
}

// ---------- Sincronización y cuentas ----------
export function unirRemotos(lista, siempreCopia) {
  refrescar();
  let m = st; lista.forEach(r => { m = unir(m, r); });
  podar(m);
  if (canon(m) === canon(st)) return false;
  guardarCopia(siempreCopia);
  if (previo) lista.forEach(r => { previo = unir(previo, r); }); // así Deshacer no pierde lo que llegó del otro dispositivo
  st = m; guardar(); avisar({remoto: true});
  return true;
}
const aparte = quien => LS + "@" + quien;
// Pasa el dispositivo a otra cuenta: guarda aparte lo de la anterior y trae lo de la nueva, si había.
export function cambiarDueno(nueva) {
  refrescar();
  const act = cuenta(), guardada = leerLS(aparte(nueva.id));
  if (act && act.id !== nueva.id) {
    if (!ponerLS(aparte(act.id), st)) throw {tipo: "espacio"};
    st = guardada ? migrar(guardada) : nuevo(); previo = null; guardar();
  } else if (!act && guardada) { st = unir(st, migrar(guardada)); previo = null; guardar(); }
  if (!ponerLS(CUENTA, Object.assign({}, nueva, {conectada: true}))) throw {tipo: "espacio"};
  if (guardada) ponerLS(aparte(nueva.id), null);
  avisar({externo: true});
}
export function marcarConectada(si) { const c = cuenta(); if (c) ponerLS(CUENTA, Object.assign(c, {conectada: si})); }
export function vaciarDispositivo() { // no deja marcas de borrado: lo de Drive no se toca
  [COPIA, DANADO, CUENTA].forEach(k => ponerLS(k, null));
  st = nuevo(); previo = null; guardar(); avisar({externo: true});
}
