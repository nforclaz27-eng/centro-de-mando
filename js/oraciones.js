// Oraciones: fotos ordenadas en carpetas. Direcciones: #oraciones, #oraciones/CARPETA y #oraciones/CARPETA/FOTO.
import {$, el, uid, plural} from "./util.js";
import {nombreCarpeta} from "./datos.js";
import {st, cambiar, guardado, cuenta} from "./estado.js";
import * as fotos from "./fotos.js";
import * as sincro from "./conexiones/sincro.js";

const SUELTAS = "sueltas"; // solo si en otro dispositivo borraron la carpeta mientras acá se sumaba una foto
let toast = () => {}, preguntar = async () => null, carpeta = "", foto = "", desdeGrilla = false, guardando = false, antesLista = "", antesFoto = "", avisoDe = "", elegida = "";
const O = () => st.oraciones;
const existe = id => O().carpetas.find(c => c.id === id);
const sueltas = () => O().fotos.filter(f => !existe(f.carpeta));
const fotosDe = id => id === SUELTAS ? sueltas() : O().fotos.filter(f => f.carpeta === id);
const orden = () => O().carpetas.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, "es", {numeric: true}));
const nombreDe = id => id === SUELTAS ? "Sin carpeta" : (existe(id) || {}).nombre || "";
const svgNS = "http://www.w3.org/2000/svg";
function icono(n) { const s = document.createElementNS(svgNS, "svg"), u = document.createElementNS(svgNS, "use"); s.setAttribute("class", "i"); s.setAttribute("aria-hidden", "true"); u.setAttribute("href", "#i-" + n); s.append(u); return s; }

// ---------- Imágenes en pantalla ----------
const urls = new Map(); // miniaturas ya leídas
function mini(id, nombre) {
  const caja = el("span", {clase: "mini"});
  const poner = u => caja.replaceChildren(el("img", {src: u, alt: nombre || "", loading: "lazy", decoding: "async", draggable: "false"}));
  if (urls.has(id)) poner(urls.get(id));
  else { caja.append(icono(fotos.aca.minis.has(id) ? "imagen" : "espera"));
    if (fotos.aca.minis.has(id)) fotos.leerMini(id).then(b => { if (!b) return; if (!urls.has(id)) urls.set(id, URL.createObjectURL(b)); poner(urls.get(id)); }).catch(() => {}); }
  return caja;
}
function soltarUrls() { const hay = new Set(O().fotos.map(f => f.id)); urls.forEach((u, id) => { if (!hay.has(id)) { URL.revokeObjectURL(u); urls.delete(id); } }); }
const estadoDe = f => sincro.fotoEnDrive(f.id) ? "drive" : fotos.aca.fotos.has(f.id) ? "pendiente" : "falta";
const TEXTO = {drive: "Guardada en Drive", pendiente: "Pendiente de subir", falta: "Todavía no llegó la imagen"};

// ---------- Dibujar ----------
export function render() {
  const n = O().fotos.length, nc = O().carpetas.length, p = sincro.fotosPendientes();
  $("or-t").textContent = nc ? plural(nc, "carpeta", "carpetas") + " · " + plural(n, "foto", "fotos") : "Creá tu primera carpeta";
  $("or-s").textContent = p ? plural(p, "pendiente", "pendientes") + " de subir" : ""; $("or-s").hidden = !p;
  renderAgregar(); soltarUrls();
  if (document.body.dataset.v !== "oraciones") return;
  renderLista(); renderFoto();
}
function renderLista() {
  const dentro = !!carpeta, l = dentro ? fotosDe(carpeta) : [], cs = orden(), s = sueltas(), estado = sincro.estado().e;
  $("or-h").textContent = dentro ? nombreDe(carpeta) : "Oraciones";
  $("or-res").textContent = dentro ? plural(l.length, "foto", "fotos") : cs.length ? plural(cs.length, "carpeta", "carpetas") + " · " + plural(O().fotos.length, "foto", "fotos") : "Fotos ordenadas en carpetas";
  $("or-volver").setAttribute("href", dentro ? "#oraciones" : "#inicio"); $("or-volver").setAttribute("aria-label", dentro ? "Volver a las carpetas" : "Volver al inicio");
  $("or-editar").hidden = !dentro || carpeta === SUELTAS;
  $("or-nueva").hidden = dentro; $("or-nueva-t").textContent = cs.length ? "Nueva carpeta" : "Creá tu primera carpeta";
  $("or-sumar").hidden = !dentro || carpeta === SUELTAS; $("or-carpetas").hidden = dentro || (!cs.length && !s.length); $("or-grilla").hidden = !dentro || !l.length; $("or-vacia").hidden = !dentro || !!l.length;
  if (avisoDe !== carpeta && !guardando) decir("");
  const p = l.filter(f => estadoDe(f) === "pendiente").length;
  $("or-nube").hidden = !dentro || !l.length;
  $("or-nube").textContent = p ? (estado === "no" ? "Guardadas en este dispositivo. Para subirlas, conectá Google Drive en Ajustes." : plural(p, "foto pendiente", "fotos pendientes") + " de subir a tu Drive.") : "Están en tu Drive, en «Centro de mando › Oración».";
  const firma = JSON.stringify([carpeta, O(), l.map(f => [estadoDe(f), fotos.aca.minis.has(f.id)]), fotos.aca.minis.size]); if (firma === antesLista) return; antesLista = firma;
  const foco = document.activeElement && document.activeElement.dataset.orId;
  if (dentro) $("or-grilla").replaceChildren(...l.map((f, i) => { const e = estadoDe(f), n = f.titulo || "Foto " + (i + 1);
    return el("a", {clase: "foto", href: "#oraciones/" + carpeta + "/" + f.id, data: {orId: f.id}, "aria-label": n + ". " + TEXTO[e]}, mini(f.id),
      el("span", {clase: "nube", data: {e}, title: TEXTO[e]}, icono(e === "drive" ? "nube" : "espera")), f.titulo && el("span", {clase: "tit"}, f.titulo)); }));
  else $("or-carpetas").replaceChildren(...cs.concat(s.length ? [{id: SUELTAS, nombre: "Sin carpeta"}] : []).map(c => { const d = fotosDe(c.id), tapa = d.slice().reverse().find(f => fotos.aca.minis.has(f.id));
    return el("a", {clase: "carpeta", href: "#oraciones/" + c.id, data: {orId: c.id}}, tapa ? mini(tapa.id) : el("span", {clase: "mini"}, icono("cruz")), el("b", null, c.nombre), el("small", null, plural(d.length, "foto", "fotos"))); }));
  if (foco) { const n = document.querySelector(`#v-oraciones [data-or-id="${foco}"]`); if (n) n.focus({preventScroll: true}); }
}
function renderAgregar() {
  const cs = orden(), s = $("or-donde");
  $("or-ag-no").hidden = !!cs.length; $("or-ag").hidden = !cs.length;
  s.replaceChildren(el("option", {value: ""}, "Elegí la carpeta…"), ...cs.map(c => el("option", {value: c.id}, c.nombre)));
  if (!existe(elegida)) elegida = "";
  s.value = elegida || (cs.length === 1 ? cs[0].id : ""); activarAgregar(); // con varias, la elige la persona cada vez
}
function activarAgregar() { const no = !$("or-donde").value; ["or-ag-cam", "or-ag-gal"].forEach(i => { $(i).disabled = no; $(i).parentNode.classList.toggle("apagado", no); }); }

// ---------- Direcciones ----------
// Devuelve true si cambió de pantalla (y hay que ir arriba).
export function ruta([c, f]) {
  const era = carpeta; carpeta = c && (c === SUELTAS ? sueltas().length : existe(c)) ? c : ""; foto = carpeta && f && fotosDe(carpeta).some(x => x.id === f) ? f : "";
  if ((c || "") !== carpeta || (f || "") !== foto) location.replace("#" + ["oraciones", carpeta, foto].filter(Boolean).join("/")); // lo borraron o el enlace es viejo
  if (!foto) cerrarVisor();
  render(); return era !== carpeta;
}
export function salir() { carpeta = foto = ""; cerrarVisor(); }

// ---------- Carpetas ----------
function errorDeNombre(n, id) { return !n ? "Poné un nombre." : n.toLowerCase() === "sin carpeta" || O().carpetas.some(c => c.id !== id && c.nombre.toLowerCase() === n.toLowerCase()) ? "Ya hay una carpeta con ese nombre." : ""; }
let editando = "";
function editarCarpeta() { const c = existe(carpeta); if (!c) return; editando = c.id; $("oc-nombre").value = c.nombre; $("oc-err").textContent = ""; $("d-carpeta").showModal(); }
async function borrarCarpeta() {
  const id = editando, c = existe(id); if (!c) { $("d-carpeta").close(); return; } const n = fotosDe(id).length;
  if (n && !await preguntar("¿Borrar «" + c.nombre + "»?", [n === 1 ? "Se borra también la foto que tiene adentro." : "Se borran también las " + n + " fotos que tiene adentro.", cuenta() ? "En tu Drive van a la papelera." : "Como no están en Drive, después de «Deshacer» no se pueden recuperar."], [["Borrar " + (n === 1 ? "la carpeta y la foto" : "la carpeta y las " + n + " fotos"), true, "peligro"], ["Cancelar", false]])) return;
  $("d-carpeta").close(); location.replace("#oraciones");
  cambiar(s => { const o = s.oraciones; o.carpetas = o.carpetas.filter(x => x.id !== id); o.fotos = o.fotos.filter(f => f.carpeta !== id); }, "Borraste la carpeta"); limpiarLuego();
}

// ---------- Sumar fotos ----------
function decir(t, mal) { avisoDe = carpeta; $("or-msg").textContent = t; $("or-msg").hidden = !t; $("or-msg").className = "salida" + (mal ? " mal" : ""); }
async function sumar(archivos, donde) {
  if (!archivos.length || guardando) return;
  if (!existe(donde)) { toast("Elegí primero una carpeta."); return; } // nunca se guarda una foto suelta
  guardando = true; document.body.classList.add("or-guardando"); let ok = 0, sinLugar = false, sinCarpeta = false; const mal = [];
  if (carpeta !== donde || document.body.dataset.v !== "oraciones") { location.hash = "#oraciones/" + donde; await new Promise(r => setTimeout(r, 50)); }
  const nombre = nombreDe(donde);
  try {
    for (let i = 0; i < archivos.length; i++) {
      decir(archivos.length === 1 ? "Guardando la foto…" : "Guardando " + (i + 1) + " de " + archivos.length + "…");
      let p; try { p = await fotos.preparar(archivos[i]); } catch (e) { mal.push(archivos[i].name || "una foto"); continue; }
      const id = uid();
      try { await fotos.guardar(id, p); } catch (e) { sinLugar = true; break; }
      if (!existe(donde)) { await fotos.borrar([id]).catch(() => {}); sinCarpeta = true; break; }
      cambiar(s => { s.oraciones.fotos.push({id, carpeta: donde, titulo: "", creada: Date.now(), ancho: p.ancho, alto: p.alto}); });
      if (!guardado) { sinLugar = true; break; }
      ok++;
    }
  } finally { guardando = false; document.body.classList.remove("or-guardando"); }
  const t = []; if (ok && (mal.length || sinLugar || sinCarpeta)) t.push(ok === 1 ? "Guardé 1 foto." : "Guardé " + ok + " fotos.");
  if (mal.length) t.push("No pude abrir " + mal.slice(0, 4).map(n => "«" + n + "»").join(", ") + (mal.length > 4 ? " y " + (mal.length - 4) + " más" : "") + ". Probá con JPG o PNG.");
  if (sinLugar) t.push("No queda lugar en este dispositivo. Lo que ya tenías sigue guardado.");
  if (sinCarpeta) t.push("Borraron esa carpeta en otro dispositivo.");
  decir(t.join(" "), true); if (!t.length) { decir(""); toast((ok === 1 ? "Foto guardada" : ok + " fotos guardadas") + " en «" + nombre + "»."); }
  render();
}

// ---------- Foto en pantalla completa ----------
let vista = {z: 1, x: 0, y: 0}, urlFoto = "", dedos = new Map(), gesto = null, toque = 0;
const caja = () => $("of-caja"), img = () => $("of-img");
function aplicarVista() { const c = caja(), i = img(), mx = Math.max(0, (i.clientWidth * vista.z - c.clientWidth) / 2), my = Math.max(0, (i.clientHeight * vista.z - c.clientHeight) / 2);
  vista.x = Math.max(-mx, Math.min(mx, vista.x)); vista.y = Math.max(-my, Math.min(my, vista.y));
  i.style.transform = `translate(${vista.x}px,${vista.y}px) scale(${vista.z})`; $("of-zoom").setAttribute("aria-pressed", String(vista.z > 1)); $("of-zoom").setAttribute("aria-label", vista.z > 1 ? "Ver entera" : "Acercar"); }
function zoom(z, px, py) { z = Math.max(1, Math.min(6, z)); const r = caja().getBoundingClientRect(), dx = (px ?? r.left + r.width / 2) - r.left - r.width / 2, dy = (py ?? r.top + r.height / 2) - r.top - r.height / 2, k = z / vista.z;
  vista = {z, x: dx - (dx - vista.x) * k, y: dy - (dy - vista.y) * k}; aplicarVista(); }
function soltarFoto() { if (urlFoto) URL.revokeObjectURL(urlFoto); urlFoto = ""; }
function cerrarVisor() { foto = ""; antesFoto = ""; if ($("d-foto").open) $("d-foto").close(); if ($("d-foto-ed").open) $("d-foto-ed").close(); img().removeAttribute("src"); soltarFoto(); }
function renderFoto() {
  if (!foto) return;
  const l = fotosDe(carpeta), i = l.findIndex(f => f.id === foto);
  if (i < 0) { toast("Esa foto se borró en otro dispositivo."); cerrar(); return; }
  const f = l[i], e = estadoDe(f);
  $("of-n").textContent = (i + 1) + " de " + l.length; $("of-e").textContent = TEXTO[e]; $("of-tit").textContent = f.titulo; $("of-tit").hidden = !f.titulo;
  $("of-ant").disabled = i === 0; $("of-sig").disabled = i === l.length - 1; img().alt = f.titulo || "Foto " + (i + 1);
  if (!$("d-foto").open) $("d-foto").showModal();
  if (antesFoto !== foto) { antesFoto = foto; mostrar(foto); }
}
async function mostrar(id) {
  vista = {z: 1, x: 0, y: 0}; dedos.clear(); gesto = null; img().style.transform = ""; soltarFoto(); $("of-msg").hidden = true; $("of-otra").hidden = true;
  if (urls.has(id)) img().src = urls.get(id); else img().removeAttribute("src");
  const aviso = (t, otra) => { if (foto !== id) return; $("of-msg-t").textContent = t; $("of-msg").hidden = false; $("of-otra").hidden = !otra; };
  let b = null; try { b = await fotos.leerFoto(id); } catch (e) {}
  if (!b) { aviso("Bajando de tu Drive…");
    try { b = await sincro.bajarFoto(id); } catch (e) { aviso(e.tipo === "noesta" ? "La imagen no está en este dispositivo ni en tu Drive. Si la sacaste con otro, abrí la app ahí para que se suba." : "No pude bajar la foto completa. Hace falta internet la primera vez que la abrís acá.", true); return; } }
  if (foto !== id) return;
  soltarFoto(); urlFoto = URL.createObjectURL(b); img().src = urlFoto; $("of-msg").hidden = true;
  img().decode().catch(() => aviso("No pude mostrar esta foto.", true));
}
function pasar(n) { const l = fotosDe(carpeta), f = l[l.findIndex(x => x.id === foto) + n]; if (f) location.replace("#oraciones/" + carpeta + "/" + f.id); }
function cerrar() { cerrarVisor(); if (desdeGrilla) { desdeGrilla = false; history.back(); } else location.replace("#oraciones/" + carpeta); }
function editarFoto() { const f = O().fotos.find(x => x.id === foto); if (!f) return; $("oe-tit").value = f.titulo;
  $("oe-carpeta").replaceChildren(...(existe(f.carpeta) ? [] : [el("option", {value: ""}, "Elegí una carpeta")]), ...orden().map(c => el("option", {value: c.id, selected: c.id === f.carpeta}, c.nombre))); $("d-foto-ed").showModal(); }
function borrarFoto() { const id = foto; $("d-foto-ed").close(); cerrar(); cambiar(s => { s.oraciones.fotos = s.oraciones.fotos.filter(f => f.id !== id); }, "Borraste la foto"); limpiarLuego(); }

// Lo borrado se saca del dispositivo cuando ya no se puede deshacer.
let tLimpiar = null;
export function limpiarLuego() { clearTimeout(tLimpiar); tLimpiar = setTimeout(limpiar, 31000); }
async function limpiar() { const viejo = Date.now() - 30000, ids = [...new Set([...fotos.aca.fotos, ...fotos.aca.minis])].filter(i => st.borrados[i] && st.borrados[i] < viejo); if (ids.length) await fotos.borrar(ids).catch(() => {}); }

export const abierto = () => guardando || $("d-carpeta").open || $("d-foto-ed").open;
export async function iniciar(h) {
  ({toast, preguntar} = h);
  $("f-carpeta").addEventListener("submit", e => { e.preventDefault(); const n = nombreCarpeta($("i-carpeta").value), m = errorDeNombre(n); $("or-err").textContent = m; if (m) { $("i-carpeta").focus(); return; }
    const id = uid(); $("i-carpeta").value = ""; $("i-carpeta").blur(); cambiar(s => s.oraciones.carpetas.push({id, nombre: n, creada: Date.now()})); location.hash = "#oraciones/" + id; });
  $("i-carpeta").addEventListener("input", () => { $("or-err").textContent = ""; });
  $("or-editar").addEventListener("click", editarCarpeta); $("oc-borrar").addEventListener("click", borrarCarpeta);
  $("f-carpeta-ed").addEventListener("submit", e => { e.preventDefault(); const id = editando, n = nombreCarpeta($("oc-nombre").value), m = errorDeNombre(n, id); $("oc-err").textContent = m; if (m) return;
    $("d-carpeta").close(); const c = existe(id); if (!c) toast("Esa carpeta se borró en otro dispositivo."); else if (c.nombre !== n) cambiar(s => { const x = s.oraciones.carpetas.find(y => y.id === id); if (x) x.nombre = n; }, "Carpeta renombrada"); });
  ["d-carpeta", "d-foto-ed"].forEach(x => $(x).addEventListener("click", e => { if (e.target === $(x) || e.target.closest("[data-cerrar]")) $(x).close(); }));
  [["or-cam", () => carpeta], ["or-gal", () => carpeta], ["or-ag-cam", () => $("or-donde").value], ["or-ag-gal", () => $("or-donde").value]].forEach(([i, donde]) => $(i).addEventListener("change", e => { const l = [...e.target.files], d = donde(); e.target.value = ""; if (l.length) elegida = ""; sumar(l, d); }));
  $("or-donde").addEventListener("change", e => { elegida = e.target.value; activarAgregar(); });
  $("or-grilla").addEventListener("click", e => { if (e.target.closest("a") && !e.ctrlKey && !e.metaKey) desdeGrilla = true; });
  $("of-cerrar").addEventListener("click", cerrar); $("d-foto").addEventListener("cancel", e => { if (e.target === $("d-foto")) { e.preventDefault(); cerrar(); } });
  $("of-ant").addEventListener("click", () => pasar(-1)); $("of-sig").addEventListener("click", () => pasar(1)); $("of-zoom").addEventListener("click", () => zoom(vista.z > 1 ? 1 : 2.5)); $("of-editar").addEventListener("click", editarFoto); $("of-otra").addEventListener("click", () => mostrar(foto));
  $("d-foto").addEventListener("keydown", e => { if (e.target.closest("#d-foto-ed")) return; if (e.key === "ArrowLeft") pasar(-1); else if (e.key === "ArrowRight") pasar(1); else if (e.key === "+") zoom(vista.z * 1.5); else if (e.key === "-") zoom(vista.z / 1.5); });
  $("f-foto-ed").addEventListener("submit", e => { e.preventDefault(); const id = foto, t = $("oe-tit").value.trim(), c = $("oe-carpeta").value, f = O().fotos.find(x => x.id === id); if (!f) return; $("d-foto-ed").close();
    const mueve = c && c !== f.carpeta && existe(c); if (!mueve && t === f.titulo) return; if (mueve) cerrar();
    cambiar(s => { const x = s.oraciones.fotos.find(y => y.id === id); if (!x) return; x.titulo = t; if (mueve) x.carpeta = c; }, mueve ? "Foto movida a «" + nombreDe(c) + "»" : undefined); });
  $("oe-borrar").addEventListener("click", borrarFoto);
  // dedos y mouse: dos dedos o doble toque para acercar, arrastrar para moverse, deslizar para pasar
  const c = caja(), medio = () => { const [a, b] = [...dedos.values()]; return {d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2}; };
  c.addEventListener("pointerdown", e => { if (e.target.closest("button")) return; c.setPointerCapture(e.pointerId); dedos.set(e.pointerId, {x: e.clientX, y: e.clientY}); gesto = dedos.size === 1 ? {x: e.clientX, y: e.clientY, movio: 0} : Object.assign(medio(), {dos: true}); });
  c.addEventListener("pointermove", e => { const p = dedos.get(e.pointerId); if (!p || !gesto) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (dedos.size === 2) { const m = medio(); vista.x += m.x - gesto.x; vista.y += m.y - gesto.y; zoom(vista.z * m.d / (gesto.d || 1), m.x, m.y); gesto = Object.assign(m, {dos: true}); }
    else if (!gesto.dos) { gesto.movio += Math.abs(dx) + Math.abs(dy); if (vista.z > 1) { vista.x += dx; vista.y += dy; aplicarVista(); } } });
  const fin = e => { if (!dedos.delete(e.pointerId) || dedos.size || !gesto) return; const g = gesto; gesto = null; if (g.dos || e.type === "pointercancel") return; const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (vista.z === 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { toque = 0; pasar(dx < 0 ? 1 : -1); return; }
    if (g.movio < 12) { if (Date.now() - toque < 320) { toque = 0; zoom(vista.z > 1 ? 1 : 2.5, e.clientX, e.clientY); } else toque = Date.now(); } };
  c.addEventListener("pointerup", fin); c.addEventListener("pointercancel", fin);
  c.addEventListener("wheel", e => { e.preventDefault(); zoom(vista.z * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX, e.clientY); }, {passive: false});
  window.addEventListener("resize", () => { if (foto) aplicarVista(); });
  window.addEventListener("online", () => { if (foto && !$("of-otra").hidden) mostrar(foto); });
  try { await fotos.cargar(); } catch (e) {}
  limpiar(); render();
}
