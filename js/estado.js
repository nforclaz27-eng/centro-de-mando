// Estado de la app: se guarda primero en el dispositivo y avisa a la pantalla cuando cambia.
import {clon} from "./util.js";
import {nuevo, migrar, podar, sellar} from "./datos.js";

const LS = "centro-de-mando:datos", COPIA = "centro-de-mando:copia", DANADO = "centro-de-mando:danado";
export let st = nuevo();
export let guardado = true;   // false si el navegador no deja guardar
export let primeraVez = true;
export let ilegible = false; // había datos guardados pero no se pudieron leer
let crudo = null, previo = null;
const oyentes = [];
export const alCambiar = fn => oyentes.push(fn);
const avisar = info => oyentes.forEach(f => f(info || {}));

function leer() { try { return localStorage.getItem(LS); } catch (e) { guardado = false; return null; } }
function adoptar(txt) {
  try { st = migrar(JSON.parse(txt)); crudo = txt; primeraVez = false; return true; }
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
window.addEventListener("storage", e => { if (e.key === LS && refrescar()) avisar({externo: true}); });

// Todo cambio pasa por acá. Con «aviso» se ofrece Deshacer.
export function cambiar(fn, aviso) {
  refrescar();
  const antes = clon(st);
  fn(st);
  sellar(antes, st, Date.now());
  podar(st);
  previo = antes;
  guardar();
  avisar({aviso});
}
export function deshacer() {
  if (!previo) return;
  if (refrescar()) { avisar({externo: true}); return; }
  const antes = st; st = previo; previo = null;
  sellar(antes, st, Date.now());
  podar(st);
  guardar(); avisar({deshecho: true});
}
export function reemplazar(datos, aviso) {
  try { localStorage.setItem(COPIA, JSON.stringify(st)); } catch (e) {}
  cambiar(s => { Object.keys(s).forEach(k => { delete s[k]; }); Object.assign(s, clon(datos)); }, aviso);
}
export function borrarTodo(aviso) {
  try { localStorage.removeItem(COPIA); localStorage.removeItem(DANADO); } catch (e) {}
  const n = nuevo();
  cambiar(s => { Object.keys(s).forEach(k => { delete s[k]; }); Object.assign(s, n); }, aviso);
}
