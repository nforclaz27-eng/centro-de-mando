// Lo que está a medio escribir sobrevive a la recarga cuando la app se actualiza.
// Va en sessionStorage: es de esta ventana sola, no se sincroniza y se borra apenas se devuelve.
import {$} from "./util.js";

const CLAVE = "centro-de-mando:borrador";
const CAMPOS = ["i-t-txt", "i-t-area", "i-t-prio", "i-t-fecha", "i-t-hora", "i-t-dur", "i-t-subs", "i-prio", "s-prio-tarea", "i-nota", "i-rapida", "i-distrae", "i-area", "i-carpeta", "i-captura", "i-buscar", "t-json"];
const EDITAR = ["e-txt", "e-area", "e-prio", "e-fecha", "e-hora", "e-dur", "e-subs"];
const DE_TEXTO = "textarea,select,input:not([type=checkbox],[type=file],[type=range])";

const leer = ids => Object.fromEntries(ids.filter(id => $(id)).map(id => [id, $(id).value]));
const poner = (campos, ids) => ids.forEach(id => { const n = $(id), v = campos && campos[id]; if (!n || typeof v !== "string" || n.value === v) return;
  const era = n.value; n.value = v; if (n.tagName === "SELECT" && n.value !== v) n.value = era; // esa opción ya no existe
  n.dispatchEvent(new Event(n.tagName === "SELECT" ? "change" : "input", {bubbles: true})); });

export const escribiendo = () => { const a = document.activeElement; return !document.hidden && document.hasFocus() && !!a && a.matches(DE_TEXTO); };

// Prioridades y áreas se editan en el lugar y se guardan al salir del campo: acá se sale por la persona.
export async function soltarCampo() {
  const a = document.activeElement; if (!a || !a.matches("[data-slot],[data-act=area-n]")) return;
  const cambio = a.value !== (a.dataset.era ?? a.defaultValue); let aviso = false; const ver = () => { aviso = true; };
  a.addEventListener("change", ver); a.blur(); a.removeEventListener("change", ver);
  if (cambio && !aviso) a.dispatchEvent(new Event("change", {bubbles: true}));
  await new Promise(r => setTimeout(r, 60));
}
export function guardarBorrador(vista) {
  const a = document.activeElement, foco = a && a.id && a.matches(DE_TEXTO) ? {id: a.id, pos: a.matches("textarea,[type=text],[type=search],input:not([type])") ? a.selectionStart : null} : null;
  try { sessionStorage.setItem(CLAVE, JSON.stringify({vista, foco, y: window.scrollY, campos: leer(CAMPOS), editar: $("d-tarea").open ? leer(EDITAR) : null})); return true; }
  catch (e) { return false; }
}
export function tomarBorrador() {
  try { const t = sessionStorage.getItem(CLAVE); sessionStorage.removeItem(CLAVE); const b = t && JSON.parse(t); return b && b.vista ? b : null; } catch (e) { return null; }
}
export const ponerCampos = b => poner(b.campos, CAMPOS);
export const ponerEdicion = b => poner(b.editar, EDITAR);
export function volverAlLugar(b) {
  window.scrollTo(0, b.y || 0);
  const n = b.foco && $(b.foco.id); if (!n || !n.offsetParent) return;
  n.focus({preventScroll: true}); if (b.foco.pos != null) try { n.setSelectionRange(b.foco.pos, b.foco.pos); } catch (e) {}
}
