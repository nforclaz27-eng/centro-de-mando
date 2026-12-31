// Ayudas generales: fechas, textos y creación segura de elementos.
export const $ = id => document.getElementById(id);
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const clon = o => JSON.parse(JSON.stringify(o));
export const esObj = x => !!x && typeof x === "object" && !Array.isArray(x);
const dos = n => String(n).padStart(2, "0");
export const clave = d => { const x = d || new Date(); return x.getFullYear() + "-" + dos(x.getMonth() + 1) + "-" + dos(x.getDate()); };
export const desde = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
export const esFecha = k => typeof k === "string" && /^\d{4}-\d{2}-\d{2}$/.test(k) && clave(desde(k)) === k;
export const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export const INI = ["D", "L", "M", "M", "J", "V", "S"];
export const CORTO = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
export const SEM = [1, 2, 3, 4, 5, 6, 0];
export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const PESO = {alta: 0, media: 1, baja: 2};
export const plural = (n, a, b) => n + " " + (n === 1 ? a : b);
export const lineas = txt => String(txt || "").split("\n").map(x => x.trim()).filter(Boolean).slice(0, 30);

// Crea un elemento. Los textos entran siempre como nodos de texto: nunca se interpretan como HTML.
export function el(tag, props, ...hijos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "clase") n.className = v;
    else if (k === "data") Object.entries(v).forEach(([a, b]) => { if (b != null) n.dataset[a] = b; });
    else if (k === "checked" || k === "value" || k === "disabled" || k === "selected") n[k] = v;
    else n.setAttribute(k, v === true ? "" : String(v));
  }
  hijos.flat(Infinity).forEach(h => { if (h != null && h !== false && h !== "") n.append(h); });
  return n;
}
