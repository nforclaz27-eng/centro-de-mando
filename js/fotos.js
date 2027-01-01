// Fotos de Oraciones guardadas en el dispositivo (IndexedDB). No sabe de pantallas ni de Drive.
// La foto y su miniatura van separadas: para dibujar la grilla alcanza con las miniaturas.
const PIXELES = 5.5e6, LADO = 8000, MINI = 360, TOPE = 4.5e6; // alcanza para leer una hoja escrita; TOPE: lo que acepta Drive en un solo envío
let base = null;
const abrir = () => base || (base = new Promise((ok, no) => { const r = indexedDB.open("centro-oraciones", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("foto"); r.result.createObjectStore("mini"); };
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); base = null; }; ok(r.result); };
  r.onerror = () => no(r.error); r.onblocked = () => no(new Error("bloqueada")); }).catch(e => { base = null; throw e; }));
async function usar(modo, f) { const b = await abrir(); return new Promise((ok, no) => { const t = b.transaction(["foto", "mini"], modo), r = f(t.objectStore("foto"), t.objectStore("mini"));
  t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error || new Error("no se guardó")); }); }

// Qué hay en este dispositivo, para no preguntarle a la base en cada dibujo.
export const aca = {fotos: new Set(), minis: new Set()};
export async function cargar() { const [f, m] = await Promise.all([usar("readonly", f => f.getAllKeys()), usar("readonly", (f, m) => m.getAllKeys())]); aca.fotos = new Set(f); aca.minis = new Set(m); }
export async function guardar(id, {foto, mini}) {
  await usar("readwrite", (f, m) => { if (foto) f.put(foto, id); if (mini) m.put(mini, id); }); // las dos juntas o ninguna
  if (foto) aca.fotos.add(id); if (mini) aca.minis.add(id);
}
export const leerFoto = id => usar("readonly", f => f.get(id));
export const leerMini = id => usar("readonly", (f, m) => m.get(id));
export async function borrar(ids) { if (!ids.length) return; await usar("readwrite", (f, m) => { ids.forEach(i => { f.delete(i); m.delete(i); }); }); ids.forEach(i => { aca.fotos.delete(i); aca.minis.delete(i); }); }

async function abrirImagen(archivo) { // respeta la orientación con la que se sacó
  try { return await createImageBitmap(archivo); } catch (e) {}
  const url = URL.createObjectURL(archivo), i = new Image(); // Safari abre así algunos formatos (HEIC)
  try { i.src = url; await i.decode(); if (!i.naturalWidth) throw 0; return i; } catch (e) { throw {tipo: "formato"}; } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
}
const medidas = b => [b.naturalWidth || b.width, b.naturalHeight || b.height];
async function pasarAJpg(img, k, calidad) {
  const [w, h] = medidas(img), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const x = c.getContext("2d"); if (!x) throw {tipo: "formato"};
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, c.width, c.height);
  const b = await new Promise(r => c.toBlob(r, "image/jpeg", calidad)); if (!b) throw {tipo: "formato"};
  return {b, w: c.width, h: c.height};
}
const miniatura = async img => { const [w, h] = medidas(img); return (await pasarAJpg(img, Math.min(1, MINI / Math.min(w, h), MINI * 4 / Math.max(w, h)), .76)).b; };
// Deja la foto lista para guardar: derecha, liviana y sin los datos ocultos que agrega la cámara (como la ubicación).
export async function preparar(archivo) {
  const img = await abrirImagen(archivo), [w, h] = medidas(img), k = Math.min(1, Math.sqrt(PIXELES / (w * h)), LADO / Math.max(w, h));
  try { let r = await pasarAJpg(img, k, .87); if (r.b.size > TOPE) r = await pasarAJpg(img, k, .7); if (r.b.size > TOPE) r = await pasarAJpg(img, k * .7, .7);
    return {foto: r.b, mini: await miniatura(img), ancho: r.w, alto: r.h}; }
  finally { if (img.close) img.close(); }
}
export async function hacerMini(blob) { const img = await abrirImagen(blob); try { return await miniatura(img); } finally { if (img.close) img.close(); } }
