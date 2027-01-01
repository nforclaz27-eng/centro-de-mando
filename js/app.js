// Pantallas y acciones.
import {$, el, uid, clave, desde, esFecha, plural, lineas, DIAS, INI, SEM, MESES} from "./util.js";
import {leerRespaldo, contar, hayDatos, nuevaTarea, limitar} from "./datos.js";
import {escribiendo, soltarCampo, guardarBorrador, tomarBorrador, ponerCampos, ponerEdicion, volverAlLugar} from "./borradores.js";
import {st, guardado, primeraVez, ilegible, iniciar, cambiar, deshacer, reemplazar, borrarTodo, alCambiar, alVolver, copiaAnterior, cuenta} from "./estado.js";
import {racha, tipoDe, describir, habitosDel, fechaLinda, lunes, ordenTareas} from "./calculos.js";
import * as pomo from "./pomodoro.js";
import {CONEXIONES} from "./conexiones/index.js";
import * as sincro from "./conexiones/sincro.js";
import * as calendario from "./conexiones/calendario.js";
import * as dia from "./dia.js";
import * as oraciones from "./oraciones.js";
import {aHora, aMinutos, hecho, bloquePendiente, nuevoBloque, SIN_DURACION} from "./organizador.js";

const area = id => st.areas.find(a => a.id === id);
const buscarEn = (lista, id) => lista.find(x => x.id === id);
const prioridadesDe = (s, k) => (s.dias[k] && s.dias[k].prioridades) || [];
function diaDe(s, k) { if (!s.dias[k]) s.dias[k] = {prioridades: []}; return s.dias[k]; }
const irA = (id, txt) => el("a", {href: "#agregar", data: {ir: id}}, txt);
const vacio = (...h) => el("p", {clase: "vacio"}, ...h);
const poner = (id, ...h) => $(id).replaceChildren(...h.flat().filter(x => x != null && x !== false));
const casilla = (hecha, data, nombre) => el("input", {type: "checkbox", clase: "chk", checked: !!hecha, data, "aria-label": nombre});
const presionar = (sel, cond) => document.querySelectorAll(sel).forEach(b => b.setAttribute("aria-pressed", String(cond(b))));

// ---------- Avisos ----------
let tToast = null, accionToast = null;
function toast(t, boton, accion) {
  $("toast-t").textContent = t; $("toast-b").hidden = !boton; $("toast-b").textContent = boton || ""; accionToast = accion || null;
  $("toast").hidden = false; clearTimeout(tToast);
  tToast = setTimeout(cerrarToast, boton ? 7000 : 4000);
}
function cerrarToast() { $("toast").hidden = true; accionToast = null; }
$("toast-b").addEventListener("click", () => { const f = accionToast; cerrarToast(); if (f) f(); });
// El Deshacer visible siempre corresponde al último cambio: cualquier otro cambio lo cierra.
alCambiar(({aviso, remoto, ajeno}) => {
  if (ajeno) { pintarSincro(); return; } // otra ventana cambió algo de la conexión
  if (aviso) toast(aviso, "Deshacer", deshacer);
  else if (accionToast === deshacer && !remoto) cerrarToast();
  render();
});

// ---------- Dibujar ----------
let filtroArea = "todas", filtroEst = "pend", habDia = 0, diaActual = "";
const abiertas = new Set();
const claveFoco = n => n && n.dataset && n.dataset.act ? [n.dataset.act, n.dataset.id, n.dataset.s].join("|") : n && n.dataset && n.dataset.area ? "area|" + n.dataset.area : "";
function render() {
  const foco = claveFoco(document.activeElement), hoy = new Date(), k = diaActual = clave(hoy);
  $("fecha").textContent = DIAS[hoy.getDay()] + " " + hoy.getDate() + " de " + MESES[hoy.getMonth()];
  pintarSincro();
  renderInicio(hoy, k); renderTareas(k); renderHabitos(hoy); renderBandeja(); renderAgregar(k); dia.renderDia(); oraciones.render(); pintarPomo();
  if (foco) { const n = [...document.querySelectorAll("[data-act],[data-area]")].find(x => claveFoco(x) === foco && x.offsetParent); if (n) n.focus({preventScroll: true}); }
}
const svg = (tag, props, ...h) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); Object.entries(props).forEach(([a, b]) => n.setAttribute(a, b)); n.append(...h); return n; };
const icono = n => svg("svg", {class: "i", "aria-hidden": "true"}, svg("use", {href: "#i-" + n}));
function renderInicio(hoy, k) {
  const pr = prioridadesDe(st, k), ph = pr.filter(p => p.hecha).length;
  $("p-cuenta").textContent = pr.length ? ph + " de " + pr.length : "";
  renderSlots(pr, k);

  const pend = st.tareas.filter(t => !t.hecha).sort(ordenTareas), urgentes = pend.filter(t => t.fecha && t.fecha <= k), urg = urgentes.length;
  $("k-tareas").textContent = pend.length;
  $("s-tareas").textContent = !pend.length ? "Nada pendiente" : urg ? urg + " para hoy" : pend.length === 1 ? "pendiente" : "pendientes";
  $("s-tareas").title = urg ? "Para hoy o atrasadas" : "";
  const vistaT = urgentes.concat(pend.filter(t => !urgentes.includes(t)));
  poner("pv-tareas", vistaT.length ? vistaT.slice(0, 3).map(t => el("label", null, casilla(false, {act: "t-check", id: t.id}, "Marcar hecha: " + t.texto), el("span", null, t.texto), t.fecha && el("em", null, t.fecha < k ? "Atrasada" : fechaLinda(t.fecha))))
    : el("p", null, el("span", null, "Todo al día.")));
  poner("pv-tarea1", vistaT.length && el("p", null, el("span", null, vistaT[0].texto)));

  const hh = habitosDel(st.habitos, hoy), hd = hh.filter(h => h.hechos.includes(k)).length;
  $("k-habitos").textContent = st.habitos.length ? hd + "/" + hh.length : "0";
  $("s-habitos").textContent = !st.habitos.length ? "Creá el primero" : !hh.length ? "Hoy no te toca" : hd === hh.length ? "¡Día completo!" : hh.length - hd === 1 ? "Te falta 1" : "Te faltan " + (hh.length - hd);
  poner("pv-habitos", hh.filter(h => !h.hechos.includes(k)).slice(0, 2).map(h => el("label", null, casilla(false, {act: "h-tog", id: h.id, k}, "Marcar " + h.nombre + " como hecho hoy"), el("span", null, h.nombre))));
  const l = lunes(hoy), txtDia = [];
  poner("pv-semana", SEM.map((x, i) => { const f = new Date(l); f.setDate(f.getDate() + i); const kd = clave(f);
    const n = st.habitos.some(h => h.hechos.includes(kd)), faltan = st.habitos.some(h => h.tipo === "fijo" && h.dias.includes(x) && (h.desde || "0") <= kd && !h.hechos.includes(kd));
    if (kd <= k) txtDia.push(DIAS[x] + ": " + (n ? (faltan ? "a medias" : "completo") : "sin marcar"));
    return el("span", {clase: (n ? (faltan ? "medio" : "full") : "") + (kd === k ? " hoy" : "")}, el("i"), INI[x]); }));
  $("pv-semana").setAttribute("aria-label", "Semana de hábitos. " + txtDia.join(", "));

  const nb = st.bandeja.length;
  $("k-bandeja").textContent = nb;
  $("s-bandeja").textContent = !nb ? "Todo ordenado" : nb === 1 ? "nota por ordenar" : "notas por ordenar";
  poner("pv-bandeja", st.bandeja.slice(-3).reverse().map(b => el("p", null, el("span", null, b.texto))));

  // Avance del día: prioridades, hábitos y tareas de hoy, sin contar dos veces una tarea que ya es prioridad.
  const enPr = new Set(pr.map(p => p.tareaId).filter(Boolean)), hoy0 = desde(k).getTime();
  const tHoy = st.tareas.filter(t => !enPr.has(t.id) && (t.hecha ? t.hechaEn >= hoy0 : t.fecha && t.fecha <= k));
  const tot = pr.length + hh.length + tHoy.length, listas = ph + hd + tHoy.filter(t => t.hecha).length;
  $("prog").hidden = !tot; $("prog-n").textContent = listas + "/" + tot; $("prog").title = "Prioridades, hábitos y tareas de hoy";
  $("prog-v").style.strokeDashoffset = 100.5 * (1 - (tot ? listas / tot : 0)); $("prog-v").style.opacity = listas ? 1 : 0;
}
// Tres lugares para escribir, editar o tildar sin salir de Inicio.
let slotsAntes = "";
function renderSlots(pr, k) {
  const a = document.activeElement, enfoco = a && a.matches("[data-slot]") ? a : null;
  if (enfoco && enfoco.value !== enfoco.dataset.era) return; // no cortar lo que se está escribiendo
  const firma = JSON.stringify([k, pr.map(p => [p.id, p.texto, p.hecha])]); if (firma === slotsAntes) return; slotsAntes = firma;
  poner("l-prio", Array.from({length: Math.max(3, pr.length)}, (_, i) => { const p = pr[i];
    const campo = el("input", {type: "text", id: "slot-" + i, value: p ? p.texto : "", title: p && p.texto, placeholder: ["Lo más importante", "Segunda meta", "Tercera meta"][i], maxlength: 200, enterkeyhint: "done", autocomplete: "off",
      data: {slot: i, id: p ? p.id : "", era: p ? p.texto : "", k}, "aria-label": "Prioridad " + (i + 1) + (p ? "" : ", vacía")});
    return p ? el("div", {clase: "slot" + (p.hecha ? " hecha" : "")}, casilla(p.hecha, {act: "p-check", id: p.id}, "Marcar cumplida: " + p.texto), campo, el("button", {clase: "ico", data: {act: "p-del", id: p.id}, "aria-label": "Quitar " + p.texto}, icono("x")))
      : el("div", {clase: "slot vacia"}, el("span", {clase: "mas"}, icono("mas")), campo); }));
  if (enfoco && $(enfoco.id)) $(enfoco.id).focus({preventScroll: true});
}
function filaTarea(t) {
  const atrasada = !t.hecha && t.fecha && t.fecha < clave(), subs = t.subtareas, ab = abiertas.has(t.id), a = area(t.area), bq = !t.hecha && bloquePendiente(st, t.id);
  const meta = [
    t.prioridad !== "media" && el("span", {clase: "tag" + (t.prioridad === "alta" ? " alta" : "")}, t.prioridad === "alta" ? "Alta" : "Baja"),
    t.fecha && el("span", {clase: "tag" + (atrasada ? " atrasada" : "")}, (atrasada ? "Atrasada · " : "") + fechaLinda(t.fecha)),
    bq && bq.fecha >= clave() && el("span", null, (bq.fecha === t.fecha ? "" : fechaLinda(bq.fecha) + " ") + aHora(bq.ini)),
    a && filtroArea === "todas" && el("span", null, a.nombre),
    subs.length > 0 && el("button", {clase: "pasos", data: {act: "t-abrir", id: t.id}, "aria-expanded": String(ab)}, subs.filter(s => s.hecha).length + "/" + subs.length + " pasos " + (ab ? "▴" : "▾"))
  ].filter(Boolean);
  return [el("div", {clase: "fila tarea" + (t.hecha ? " hecha" : "")}, casilla(t.hecha, {act: "t-check", id: t.id}, "Marcar hecha: " + t.texto),
      el("div", {clase: "txt"}, el("button", {clase: "t-edit", data: {act: "t-edit", id: t.id}, title: "Editar"}, t.texto), meta.length > 0 && el("div", {clase: "meta"}, meta))),
    subs.length > 0 && ab && el("div", {clase: "subs"}, subs.map(s => el("label", {clase: "fila" + (s.hecha ? " hecha" : "")},
      casilla(s.hecha, {act: "s-check", id: t.id, s: s.id}, s.texto), el("span", {clase: "txt"}, el("span", {clase: "t"}, s.texto)))))];
}
function renderTareas(k) {
  const pend = st.tareas.filter(t => !t.hecha), sinArea = st.tareas.some(t => !area(t.area));
  if (filtroArea !== "todas" && !(filtroArea === "sin" ? sinArea : area(filtroArea))) filtroArea = "todas";
  $("t-res").textContent = plural(pend.length, "pendiente", "pendientes") + " · " + plural(st.tareas.length - pend.length, "hecha", "hechas");
  const del = (l, id) => id === "todas" ? l : l.filter(t => id === "sin" ? !area(t.area) : t.area === id);
  const chips = [{id: "todas", nombre: "Todas"}, ...st.areas, ...(sinArea ? [{id: "sin", nombre: "Sin área"}] : [])];
  poner("t-areas", chips.map(a => el("button", {clase: "chip", data: {area: a.id}, "aria-pressed": String(filtroArea === a.id)}, a.nombre + (a.id !== "todas" ? " · " + del(pend, a.id).length : ""))));
  presionar("[data-est]", b => b.dataset.est === filtroEst);
  const q = $("i-buscar").value.trim().toLowerCase();
  let lista = del(st.tareas.filter(t => t.hecha === (filtroEst === "hechas")), filtroArea);
  if (q) lista = lista.filter(t => t.texto.toLowerCase().includes(q) || t.subtareas.some(s => s.texto.toLowerCase().includes(q)));
  lista.sort(filtroEst === "hechas" ? (a, b) => b.hechaEn - a.hechaEn : ordenTareas);
  if (!lista.length) { poner("l-tareas", q ? vacio("No hay tareas con esa búsqueda.") : filtroEst === "hechas" ? vacio("Todavía no terminaste ninguna acá.") : vacio("No hay tareas pendientes. ", irA("a-tarea", "Agregar una tarea"))); return; }
  if (filtroEst === "hechas") { poner("l-tareas", lista.flatMap(filaTarea)); return; }
  const grupos = [["Atrasadas", lista.filter(t => t.fecha && t.fecha < k)], ["Para hoy", lista.filter(t => t.fecha === k)], ["El resto", lista.filter(t => !t.fecha || t.fecha > k)]].filter(g => g[1].length);
  poner("l-tareas", grupos.flatMap(([n, l]) => [(grupos.length > 1 || n !== "El resto") && el("div", {clase: "grupo"}, n), ...l.flatMap(filaTarea)]));
}
function renderHabitos(hoy) {
  const d = new Date(hoy); d.setDate(d.getDate() - habDia); const k = clave(d), cuando = habDia ? "ayer" : "hoy";
  presionar("[data-hdia]", b => Number(b.dataset.hdia) === habDia);
  const hh = habitosDel(st.habitos, d), hd = hh.filter(h => h.hechos.includes(k)).length;
  $("h-res").textContent = !st.habitos.length ? "Todavía no tenés hábitos" : hh.length ? hd + " de " + hh.length + " hechos " + cuando : habDia ? "Ayer no te tocaba ninguno" : "Hoy no te toca ninguno";
  $("h-ayuda").textContent = habDia ? "Para lo que hiciste ayer y te olvidaste de marcar." : "La racha cuenta solo los días que tocan, o las semanas cumplidas si elegiste veces por semana.";
  poner("l-habitos", hh.length ? hh.map(h => { const si = h.hechos.includes(k), r = racha(h, hoy), sem = h.tipo === "variable";
    return el("label", {clase: "fila" + (si ? " hecha" : "")}, casilla(si, {act: "h-tog", id: h.id, k}, h.nombre + ", hecho " + cuando),
      el("span", {clase: "txt"}, el("span", {clase: "t"}, h.nombre), el("span", {clase: "meta"}, describir(h))),
      el("span", {clase: "racha", "aria-label": "Racha: " + plural(r, sem ? "semana" : "día", sem ? "semanas" : "días")}, el("b", null, String(r)), el("span", null, sem ? (r === 1 ? "semana" : "semanas") : (r === 1 ? "día" : "días")))); })
    : st.habitos.length ? vacio(habDia ? "Ayer no te tocaba ningún hábito." : "Hoy no te toca ningún hábito. Día libre.") : vacio("Todavía no tenés hábitos. ", irA("a-habito", "Crear el primero")));
  poner("l-hab-ed", st.habitos.length ? st.habitos.map(h => el("div", {clase: "fila"}, el("span", {clase: "txt sangria"}, h.nombre, el("div", {clase: "meta"}, describir(h))),
    el("button", {clase: "ico", data: {act: "h-edit", id: h.id}, "aria-label": "Editar " + h.nombre}, "Editar"))) : vacio("Todavía no creaste ninguno."));
}
function renderBandeja() {
  poner("l-bandeja", st.bandeja.length ? st.bandeja.slice().reverse().map(b => el("div", {clase: "fila"}, el("span", {clase: "txt sangria"}, b.texto),
    el("button", {clase: "ico", data: {act: "bj-tarea", id: b.id}}, "A tareas"), el("button", {clase: "ico", data: {act: "bj-hoy", id: b.id}}, "A hoy"),
    el("button", {clase: "ico", data: {act: "bj-del", id: b.id}, "aria-label": "Borrar " + b.texto}, "✕"))) : vacio("Bandeja vacía. ", irA("a-rapido", "Anotar algo")));
}
const opcionesArea = sel => [el("option", {value: ""}, "Sin área"), ...st.areas.map(a => el("option", {value: a.id, selected: a.id === sel}, a.nombre))];
let areaElegida = null;
function renderAgregar(k) {
  const pr = prioridadesDe(st, k), lleno = pr.length >= 3;
  $("f-prio").hidden = lleno;
  $("p-lugar").textContent = lleno ? "Ya tenés 3 prioridades para hoy. Quitá una en Inicio si querés cambiarla." : "Prioridad " + (pr.length + 1) + " de 3. Aparecen arriba de los bloques.";
  const libres = st.tareas.filter(t => !t.hecha && !pr.some(p => p.tareaId === t.id)).sort(ordenTareas);
  $("f-prio-tarea").hidden = lleno || !libres.length;
  const traer = $("s-prio-tarea").value;
  poner("s-prio-tarea", el("option", {value: ""}, "O traé una tarea pendiente…"), libres.map(t => el("option", {value: t.id}, t.texto)));
  if (libres.some(t => t.id === traer)) $("s-prio-tarea").value = traer;
  if (areaElegida === null || (areaElegida && !area(areaElegida))) areaElegida = st.areas[0] ? st.areas[0].id : "";
  poner("i-t-area", opcionesArea(areaElegida)); $("i-t-area").value = areaElegida;
  if (!($("l-areas").contains(document.activeElement) && document.activeElement.matches("input"))) poner("l-areas", st.areas.length ? st.areas.map(a => el("div", {clase: "fila"}, el("input", {clase: "in plano", value: a.nombre, maxlength: 40, data: {act: "area-n", id: a.id}, "aria-label": "Nombre del área"}),
    el("span", {clase: "meta"}, plural(st.tareas.filter(t => t.area === a.id && !t.hecha).length, "tarea", "tareas")),
    el("button", {clase: "ico", data: {act: "area-del", id: a.id}, "aria-label": "Borrar área " + a.nombre}, "✕"))) : vacio("Sin áreas."));
}

// ---------- Navegación ----------
const VISTAS = ["inicio", "dia", "oraciones", "tareas", "habitos", "pomodoro", "bandeja", "ajustes", "agregar"];
let agTab = "a-tarea", vistaActual = "";
function ir() {
  const [h, ...resto] = location.hash.slice(1).split("/"), v = VISTAS.includes(h) ? h : "inicio";
  VISTAS.forEach(x => { $("v-" + x).hidden = x !== v; });
  document.body.dataset.v = v;
  document.querySelectorAll("nav a").forEach(a => a.dataset.a === v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  if (v === "agregar") mostrarAgregar();
  if (v === "dia") dia.renderDia();
  let arriba = true; if (v === "oraciones") arriba = oraciones.ruta(resto) || vistaActual !== v; else oraciones.salir();
  if (vistaActual && vistaActual !== v) $("main").focus({preventScroll: true});
  vistaActual = v; if (arriba) window.scrollTo(0, 0);
}
function mostrarAgregar() {
  document.querySelectorAll("#v-agregar > .seccion").forEach(s => { s.hidden = s.id !== agTab; });
  presionar("[data-salto]", b => b.dataset.salto === agTab);
  const b = document.querySelector(`[data-salto="${agTab}"]`); if (b) b.scrollIntoView({block: "nearest", inline: "center"});
}
window.addEventListener("hashchange", ir);
document.addEventListener("click", e => { const a = e.target.closest("[data-ir]"); if (!a) return; e.preventDefault(); agTab = a.dataset.ir; if (location.hash === "#agregar") ir(); else location.hash = "#agregar"; });
$("indice").addEventListener("click", e => { const b = e.target.closest("[data-salto]"); if (b) { agTab = b.dataset.salto; mostrarAgregar(); window.scrollTo(0, 0); } });

// ---------- Acciones ----------
const corto = t => "«" + (t.length > 28 ? t.slice(0, 28) + "…" : t) + "»";
function marcarTarea(s, t, v) { t.hecha = v; t.hechaEn = v ? Date.now() : 0; Object.values(s.dias).forEach(d => d.prioridades.forEach(p => { if (p.tareaId === t.id) p.hecha = v; })); s.agenda.bloques.forEach(b => { if (b.tareaId === t.id) { b.hecha = v; b.texto = t.texto; } }); } // el bloque queda como registro
const quitarTarea = (s, id) => { s.agenda.bloques = s.agenda.bloques.filter(b => b.tareaId !== id || hecho(s, b)); quitar(s.tareas, id); };
const quitar = (lista, id) => { const i = lista.findIndex(x => x.id === id); if (i >= 0) lista.splice(i, 1); };
$("main").addEventListener("click", e => {
  const b = e.target.closest("button,input[type=checkbox]"); if (!b) return;
  const d = b.dataset, id = d.id;
  if (d.area) { filtroArea = d.area; render(); return; }
  if (d.est) { filtroEst = d.est; render(); return; }
  if (d.hdia) { habDia = Number(d.hdia); render(); return; }
  const v = b.checked, k = clave();
  switch (d.act) {
    case "t-check": cambiar(s => { const t = buscarEn(s.tareas, id); if (t) marcarTarea(s, t, v); }, v ? "¡Bien ahí! Tarea hecha." : "Volvió a pendientes"); break;
    case "t-edit": abrirTarea(id); break;
    case "t-abrir": abiertas.has(id) ? abiertas.delete(id) : abiertas.add(id); render(); break;
    case "s-check": cambiar(s => { const t = buscarEn(s.tareas, id), x = t && buscarEn(t.subtareas, d.s); if (x) x.hecha = v; }); break;
    case "h-tog": cambiar(s => { const h = buscarEn(s.habitos, id); if (!h) return; h.hechos = h.hechos.filter(x => x !== d.k); if (v) h.hechos.push(d.k); }, !v ? "Desmarcado" : d.k === k ? "¡Registrado!" : "¡Registrado para ayer!"); break;
    case "h-edit": abrirHabito(id); break;
    case "p-check": cambiar(s => { const p = buscarEn(prioridadesDe(s, k), id); if (!p) return; p.hecha = v; const t = p.tareaId && buscarEn(s.tareas, p.tareaId); if (t) marcarTarea(s, t, v); }); break;
    case "p-del": cambiar(s => quitar(prioridadesDe(s, k), id), "Quitaste una prioridad"); break;
    case "bj-del": cambiar(s => quitar(s.bandeja, id), "Borrado de la bandeja"); break;
    case "bj-tarea": cambiar(s => { const x = buscarEn(s.bandeja, id); if (!x) return; nuevaTarea(s, x.texto); quitar(s.bandeja, id); }, "Pasado a tareas"); break;
    case "bj-hoy": { const lleno = prioridadesDe(st, k).length >= 3;
      cambiar(s => { const x = buscarEn(s.bandeja, id); if (!x) return; const t = nuevaTarea(s, x.texto, {prioridad: "alta", fecha: k}), pr = diaDe(s, k).prioridades;
        if (pr.length < 3) pr.push({id: uid(), texto: t.texto, hecha: false, tareaId: t.id}); quitar(s.bandeja, id); },
        lleno ? "Ya tenés 3 prioridades: quedó como tarea para hoy" : "Sumado a las prioridades de hoy"); break; }
    case "area-del": cambiar(s => { quitar(s.areas, id); s.tareas.forEach(t => { if (t.area === id) t.area = ""; }); }, "Área borrada. Sus tareas quedan sin área"); break;
  }
});
$("l-prio").addEventListener("keydown", e => { if (!e.target.matches("[data-slot]")) return;
  if (e.key === "Enter") { e.preventDefault(); e.target.blur(); }
  else if (e.key === "Escape") { e.target.value = e.target.dataset.era; e.target.blur(); } });
$("l-prio").addEventListener("change", e => { const t = e.target; if (!t.matches("[data-slot]")) return;
  const {id, era, k} = t.dataset, v = t.value.trim();
  setTimeout(() => { // espera a que el foco pase al próximo lugar
    if (v === era) { t.value = era; return; }
    t.value = t.dataset.era = v; slotsAntes = ""; // si el foco sigue ahí, no se guarda dos veces
    if (id && !buscarEn(prioridadesDe(st, k), id)) { render(); toast("Esa prioridad se quitó en otro dispositivo."); }
    else if (id && !v) cambiar(s => quitar(prioridadesDe(s, k), id), "Quitaste una prioridad");
    else if (id) cambiar(s => { const p = buscarEn(prioridadesDe(s, k), id); if (!p) return; p.texto = v; const x = p.tareaId && buscarEn(s.tareas, p.tareaId); if (!x) return;
      x.texto = v; Object.values(s.dias).forEach(d => d.prioridades.forEach(q => { if (q.tareaId === x.id) q.texto = v; })); }, "Prioridad actualizada");
    else sumarPrioridad(v, "");
  }, 0); });
$("k-play").addEventListener("click", () => $("po-play").click());
$("i-buscar").addEventListener("input", () => renderTareas(clave()));
$("i-t-area").addEventListener("change", e => { areaElegida = e.target.value; });
$("l-areas").addEventListener("change", e => { const {act, id} = e.target.dataset; if (act !== "area-n") return; const v = e.target.value.trim(); if (!v) { render(); return; } cambiar(s => { const a = buscarEn(s.areas, id); if (a) a.nombre = v; }, "Área renombrada"); });

// ---------- Formularios ----------
const enviar = (id, fn) => $(id).addEventListener("submit", e => { e.preventDefault(); fn(); });
const anotar = (campo, aviso) => { const v = $(campo).value.trim(); if (!v) return; $(campo).value = ""; cambiar(s => s.bandeja.push({id: uid(), texto: v, creado: Date.now()}), aviso); $(campo).focus(); };
enviar("f-bandeja", () => anotar("i-nota", "Anotado en la bandeja"));
enviar("f-rapida", () => anotar("i-rapida", "Anotado en la bandeja"));
enviar("f-distrae", () => anotar("i-distrae", "Anotado en tu bandeja. ¡Seguí!"));
let guardando = false;
enviar("f-tarea", async () => { const v = $("i-t-txt").value.trim(); if (!v || guardando) return;
  const o = {prioridad: $("i-t-prio").value, fecha: $("i-t-fecha").value, area: $("i-t-area").value, subtareas: lineas($("i-t-subs").value), duracion: Number($("i-t-dur").value)}, ini = aMinutos($("i-t-hora").value);
  let l = null;
  if (ini != null) { o.fecha = esFecha(o.fecha) ? o.fecha : clave(); l = {fecha: o.fecha, ini, fin: ini + (o.duracion || SIN_DURACION)};
    guardando = true; try { if (!await dia.confirmarLugar(l)) { $("i-t-hora").focus(); return; } } finally { guardando = false; } }
  cambiar(s => { const t = nuevaTarea(s, v, o); if (l) nuevoBloque(s, Object.assign({texto: t.texto, tareaId: t.id}, l)); }, l ? "Agendada para " + fechaLinda(l.fecha).toLowerCase() + " a las " + aHora(ini) : "Tarea agregada");
  ["i-t-txt", "i-t-fecha", "i-t-hora", "i-t-dur", "i-t-subs"].forEach(x => { $(x).value = ""; }); $("i-t-prio").value = "media"; $("i-t-txt").focus(); });
const sumarPrioridad = (texto, tareaId) => cambiar(s => { const pr = diaDe(s, clave()).prioridades; if (pr.length < 3) pr.push({id: uid(), texto, hecha: false, tareaId}); }, "Prioridad agregada");
enviar("f-prio", () => { const v = $("i-prio").value.trim(); if (!v) return; $("i-prio").value = ""; sumarPrioridad(v, ""); });
// Captura rápida: el + de la barra y el botón Agregar.
let qDest = "bandeja";
document.querySelectorAll("[data-captura]").forEach(b => b.addEventListener("click", () => { $("q-err").textContent = ""; $("velo-q").showModal(); $("i-captura").focus(); }));
document.querySelectorAll("[data-q]").forEach(b => b.addEventListener("click", () => { qDest = b.dataset.q; $("q-err").textContent = ""; presionar("[data-q]", x => x === b); $("i-captura").focus(); }));
document.querySelectorAll(".q-ac a").forEach(a => a.addEventListener("click", cerrarDialogos));
enviar("f-captura", () => { const v = $("i-captura").value.trim(); if (!v) return;
  if (qDest === "prio" && prioridadesDe(st, clave()).length >= 3) { $("q-err").textContent = "Ya tenés 3 prioridades para hoy."; return; }
  $("i-captura").value = ""; cerrarDialogos();
  if (qDest === "tarea") cambiar(s => nuevaTarea(s, v), "Tarea agregada");
  else if (qDest === "prio") sumarPrioridad(v, "");
  else cambiar(s => s.bandeja.push({id: uid(), texto: v, creado: Date.now()}), "Anotado en la bandeja"); });
enviar("f-prio-tarea", () => { const t = buscarEn(st.tareas, $("s-prio-tarea").value); if (t) sumarPrioridad(t.texto, t.id); });
enviar("f-area", () => { const v = $("i-area").value.trim(); if (!v) return; $("i-area").value = ""; cambiar(s => s.areas.push({id: uid(), nombre: v}), "Área agregada"); });

function formHabito(form, h, boton, b) { // «b»: lo que había a medio cargar
  const est = b ? {tipo: b.tipo, dias: b.dias, veces: b.veces} : {tipo: h ? tipoDe(h) : "diario", dias: h && h.tipo === "fijo" ? h.dias.slice() : [1, 3, 5], veces: h ? h.veces : 3};
  const nombre = el("input", {clase: "in entero", placeholder: "Ej: Leer 20 minutos", "aria-label": "Hábito", maxlength: 80, required: true, value: b ? b.nombre : h ? h.nombre : ""});
  form.borrador = () => ({nombre: nombre.value, tipo: est.tipo, dias: est.dias.slice(), veces: est.veces});
  const tipos = [["diario", "Todos los días", "Siempre"], ["dias", "Días fijos", "Los que elijas"], ["semana", "Por semana", "Cuando puedas"]].map(([t, a, b]) => el("button", {type: "button", data: {tipo: t}}, a, el("small", null, b)));
  const dias = el("div", {clase: "dsel", role: "group", "aria-label": "Días"}, SEM.map(x => el("button", {type: "button", data: {d: x}, "aria-label": DIAS[x]}, INI[x])));
  const num = el("b"), veces = el("div", {clase: "paso"}, el("button", {type: "button", data: {v: -1}, "aria-label": "Una menos"}, "−"), num, el("button", {type: "button", data: {v: 1}, "aria-label": "Una más"}, "+"), el("span", null, "por semana"));
  const err = el("p", {clase: "err", role: "alert", hidden: true}, "Elegí al menos un día.");
  form.replaceChildren(nombre, el("span", {clase: "subt"}, "¿Cuándo?"), el("div", {clase: "tipo", role: "group", "aria-label": "Frecuencia"}, tipos), dias, veces, err, el("button", {clase: "btn pri", type: "submit"}, boton));
  if (h) form.append(el("button", {clase: "btn", type: "button", data: {cerrar: ""}}, "Cancelar"), el("button", {clase: "btn peligro", type: "button", data: {borrar: ""}}, "Borrar hábito"));
  const pintar = () => {
    tipos.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.tipo === est.tipo)));
    dias.hidden = est.tipo !== "dias"; veces.hidden = est.tipo !== "semana"; err.hidden = true;
    [...dias.children].forEach(b => b.setAttribute("aria-pressed", String(est.dias.includes(Number(b.dataset.d)))));
    num.textContent = est.veces;
  };
  form.onclick = e => { const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.tipo) est.tipo = b.dataset.tipo;
    else if (b.dataset.d) { const d = Number(b.dataset.d); est.dias = est.dias.includes(d) ? est.dias.filter(x => x !== d) : est.dias.concat(d); }
    else if (b.dataset.v) est.veces = Math.min(7, Math.max(1, est.veces + Number(b.dataset.v)));
    else return;
    pintar(); };
  pintar();
  return () => { const n = nombre.value.trim(); if (!n) return null;
    if (est.tipo === "dias" && !est.dias.length) { err.hidden = false; return null; }
    return est.tipo === "semana" ? {nombre: n, tipo: "variable", dias: [], veces: est.veces} : {nombre: n, tipo: "fijo", dias: est.tipo === "diario" ? [0, 1, 2, 3, 4, 5, 6] : est.dias.slice().sort(), veces: est.veces}; };
}
let leerNuevo = formHabito($("f-habito"), null, "Crear hábito"), leerEditado = null, editando = null;
enviar("f-habito", () => { const d = leerNuevo(); if (!d) return; cambiar(s => s.habitos.push(Object.assign({id: uid(), hechos: [], marcas: {}, desde: clave(), creado: Date.now()}, d)), "Hábito creado"); leerNuevo = formHabito($("f-habito"), null, "Crear hábito"); });

// ---------- Edición ----------
function cerrarDialogos() { ["d-tarea", "d-habito", "velo-q"].forEach(x => { if ($(x).open) $(x).close(); }); editando = null; }
["d-tarea", "d-habito", "velo-q"].forEach(x => $(x).addEventListener("click", e => { if (e.target === $(x) || e.target.closest("[data-cerrar]")) cerrarDialogos(); }));
const SIN_TXT = "Duración (30 min)"; let horaEra = "";
dia.ponerDuracion($("i-t-dur"), 0, SIN_TXT);
function abrirTarea(id) { const t = buscarEn(st.tareas, id); if (!t) return; editando = id;
  $("e-txt").value = t.texto; $("e-area").replaceChildren(...opcionesArea(t.area)); $("e-area").value = area(t.area) ? t.area : ""; $("e-prio").value = t.prioridad; $("e-fecha").value = t.fecha;
  const b = bloquePendiente(st, id); horaEra = b && b.fecha === t.fecha ? aHora(b.ini) : ""; $("e-hora").value = horaEra; dia.ponerDuracion($("e-dur"), t.duracion, SIN_TXT);
  $("e-subs").value = t.subtareas.map(s => s.texto).join("\n"); $("d-tarea").showModal(); }
function subsDesde(txt, viejas) { const quedan = viejas.slice(); return lineas(txt).map(x => { x = x.slice(0, 200); const i = quedan.findIndex(s => s.texto.trim() === x); return i >= 0 ? quedan.splice(i, 1)[0] : {id: uid(), texto: x, hecha: false}; }); }
enviar("f-editar", async () => { const v = $("e-txt").value.trim(), id = editando; if (!v || !id) return;
  const n = {area: $("e-area").value, prioridad: $("e-prio").value, fecha: esFecha($("e-fecha").value) ? $("e-fecha").value : "", subs: $("e-subs").value}, dura = Number($("e-dur").value) || 0, hora = $("e-hora").value, ini = aMinutos(hora), viejo = bloquePendiente(st, id), sacar = !hora && !!horaEra;
  if (guardando) return; let l = null;
  if (ini != null) { n.fecha = n.fecha || clave(); l = {fecha: n.fecha, ini}; } else if (viejo && !sacar) l = {fecha: viejo.fecha, ini: viejo.ini};
  const cambioDura = dura !== ((buscarEn(st.tareas, id) || {}).duracion || 0);
  if (l) { l.fin = l.ini + (cambioDura || !viejo ? dura || SIN_DURACION : viejo.fin - viejo.ini);
    if (!viejo || viejo.fecha !== l.fecha || viejo.ini !== l.ini || viejo.fin !== l.fin) { guardando = true; try { if (!await dia.confirmarLugar(l, viejo && viejo.id)) return; } finally { guardando = false; } } }
  cerrarDialogos();
  if (!buscarEn(st.tareas, id)) { toast("Esa tarea se borró en otro dispositivo."); return; }
  cambiar(s => { const t = buscarEn(s.tareas, id); if (!t) return; Object.assign(t, {texto: v, area: n.area, prioridad: n.prioridad, fecha: n.fecha, subtareas: subsDesde(n.subs, t.subtareas)}); if (dura) t.duracion = dura; else delete t.duracion;
    const b = bloquePendiente(s, id); if (l && b) Object.assign(b, l, {texto: v}); else if (l) nuevoBloque(s, Object.assign({texto: v, tareaId: id}, l)); else if (sacar && b) quitar(s.agenda.bloques, b.id);
    Object.values(s.dias).forEach(d => d.prioridades.forEach(p => { if (p.tareaId === id) p.texto = v; })); }, "Tarea actualizada"); });
$("e-borrar").addEventListener("click", () => { const id = editando, t = buscarEn(st.tareas, id); cerrarDialogos(); if (t) cambiar(s => quitarTarea(s, id), "Borraste " + corto(t.texto)); });
function abrirHabito(id, b) { const h = buscarEn(st.habitos, id); if (!h) return; editando = id; leerEditado = formHabito($("f-editar-h"), h, "Guardar", b); $("d-habito").showModal(); }
$("f-editar-h").addEventListener("click", e => { if (!e.target.closest("[data-borrar]")) return; const id = editando, h = buscarEn(st.habitos, id); cerrarDialogos(); if (h) cambiar(s => quitar(s.habitos, id), "Borraste " + corto(h.nombre)); });
enviar("f-editar-h", () => { const d = leerEditado && leerEditado(), id = editando; if (!d || !id) return; cerrarDialogos(); if (!buscarEn(st.habitos, id)) { toast("Ese hábito se borró en otro dispositivo."); return; } cambiar(s => { const h = buscarEn(s.habitos, id); if (h) Object.assign(h, d); }, "Hábito actualizado"); });

// ---------- Pomodoro ----------
const fmt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); };
let actx = null;
function audio() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch (e) {} }
function sonar() { try { audio(); const t = actx.currentTime;
  [0, .35, .7].forEach((o, i) => { const os = actx.createOscillator(), g = actx.createGain(); os.frequency.value = i === 2 ? 880 : 660; g.gain.setValueAtTime(.0001, t + o); g.gain.exponentialRampToValueAtTime(.2, t + o + .02); g.gain.exponentialRampToValueAtTime(.0001, t + o + .3); os.connect(g); g.connect(actx.destination); os.start(t + o); os.stop(t + o + .32); }); } catch (e) {} }
const AVISO = "centro-de-mando:aviso";
const avisoActivo = () => { try { return "Notification" in window && Notification.permission === "granted" && localStorage.getItem(AVISO) === "1"; } catch (e) { return false; } };
async function notificar(txt) { if (!avisoActivo()) return; const o = {body: txt, icon: "iconos/icono-192.png", tag: "pomodoro"};
  try { const r = await navigator.serviceWorker.getRegistration(); if (r) await r.showNotification("Pomodoro", o); else new Notification("Pomodoro", o); } catch (e) {} }
function pintarPomo() {
  const P = st.pomodoro, t = pomo.actual(), r = pomo.restante(t), emp = pomo.empezado(t), k = clave(), n = P.conteo[k] || 0, foco = t.modo === "trabajo";
  $("po-t").textContent = fmt(r);
  $("po-barra").style.width = (1 - r / t.total) * 100 + "%";
  $("po-play").textContent = t.corriendo ? "Pausar" : emp ? "Seguir" : "Empezar";
  $("po-reset").disabled = !emp; $("po-mas").disabled = !(foco && emp);
  presionar("[data-modo]", b => b.dataset.modo === t.modo); presionar("[data-dur]", b => Number(b.dataset.dur) === P.ajustes.trabajo);
  $("po-ciclo").textContent = foco ? "Pomodoro " + (t.ciclo + 1) + " de " + P.ajustes.ciclo + " antes del descanso largo" : pomo.MODOS[t.modo];
  $("po-res").textContent = plural(n, "bloque", "bloques") + " hoy · " + Math.round(P.minutos[k] || 0) + " min de foco";
  $("k-pomodoro").textContent = fmt(r);
  $("s-pomodoro").textContent = t.corriendo ? pomo.MODOS[t.modo] + " en curso" : emp ? "En pausa" : plural(n, "bloque", "bloques") + " hoy";
  $("k-barra").style.width = (1 - r / t.total) * 100 + "%";
  $("k-play-t").textContent = $("po-play").textContent; $("k-play").setAttribute("aria-label", $("po-play").textContent + " Pomodoro");
  $("k-ic").setAttribute("href", t.corriendo ? "#i-pausa" : "#i-play");
  document.title = t.corriendo ? fmt(r) + " · " + pomo.MODOS[t.modo] : "Centro de mando";
  ["trabajo", "corto", "largo", "ciclo"].forEach(x => { $("aj-" + x).textContent = P.ajustes[x]; });
  $("po-sonido").checked = P.ajustes.sonido; $("po-aviso").checked = avisoActivo(); $("po-aviso-f").hidden = !("Notification" in window);
}
function latido() {
  if (clave() !== diaActual) render();
  const t = st.pomodoro.timer; if (!t || !t.corriendo) return;
  const r = pomo.revisar(); if (!r) { pintarPomo(); return; }
  const foco = r.modo === "trabajo";
  if (!r.tarde) { if (st.pomodoro.ajustes.sonido) sonar(); notificar(foco ? "¡Terminó el foco! Tomate un descanso." : "Terminó el descanso. ¡A enfocarse!"); }
  if (foco) toast(r.tarde ? "Completaste un bloque mientras no estabas." : "¡Bloque completado! Tomate un descanso."); else if (!r.tarde) toast("Terminó el descanso. ¡A enfocarse!");
}
poner("po-ajustes", [["trabajo", "Foco (min)"], ["corto", "Descanso (min)"], ["largo", "Descanso largo (min)"], ["ciclo", "Focos por ciclo"]].map(([k, l]) => el("div", {clase: "ajuste", role: "group", "aria-label": l}, el("span", null, l),
  el("div", {clase: "paso"}, el("button", {data: {aj: k, n: -1}, "aria-label": "Menos"}, "−"), el("b", {id: "aj-" + k}), el("button", {data: {aj: k, n: 1}, "aria-label": "Más"}, "+")))));
$("v-pomodoro").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  if (d.modo) pomo.cambiarModo(d.modo);
  else if (d.dur) { const t = pomo.actual(); if (t.modo === "trabajo" && pomo.empezado(t)) { toast("Cambialo cuando termine este foco."); return; } cambiar(s => { s.pomodoro.ajustes.trabajo = Number(d.dur); }); }
  else if (d.aj) cambiar(s => { s.pomodoro.ajustes[d.aj] = limitar(d.aj, s.pomodoro.ajustes[d.aj] + Number(d.n)); });
  else if (b.id === "po-play") { audio(); pomo.alternar(); }
  else if (b.id === "po-reset") pomo.reiniciar();
  else if (b.id === "po-saltar") pomo.saltar();
  else if (b.id === "po-mas") { if (pomo.sumar10()) toast("Foco extendido 10 minutos."); }
});
$("po-sonido").addEventListener("change", e => { const v = e.target.checked; cambiar(s => { s.pomodoro.ajustes.sonido = v; }); });
$("po-aviso").addEventListener("change", async e => { const v = e.target.checked; try {
  if (v && Notification.permission !== "granted" && await Notification.requestPermission() !== "granted") toast("El navegador tiene bloqueadas las notificaciones.");
  localStorage.setItem(AVISO, v ? "1" : "0"); } catch (err) {} pintarPomo(); });

// ---------- Respaldo ----------
function salida(tipo, ...h) { const o = $("o-resp"); o.className = "salida " + (tipo || ""); o.hidden = false; o.replaceChildren(...h); o.scrollIntoView({block: "nearest"}); }
const resumen = c => plural(c.tareas, "tarea", "tareas") + ", " + plural(c.habitos, "hábito", "hábitos") + " y " + plural(c.notas, "nota", "notas");
function descargar(datos, nombre) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 1)], {type: "application/json"}));
  const a = el("a", {href: url, download: nombre + ".json"}); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}
$("b-copia").addEventListener("click", () => { const c = copiaAnterior(); if (c) descargar(c.datos, "centro-de-mando-copia-" + clave(new Date(c.ts))); });
$("b-export").addEventListener("click", () => {
  descargar(st, "centro-de-mando-" + clave());
  salida("bien", "Respaldo descargado: " + resumen(contar(st)) + "." + (st.oraciones.fotos.length ? " Las fotos de Oraciones no van adentro: solo sus títulos y carpetas." : "")); });
$("b-copiar").addEventListener("click", async () => { const txt = JSON.stringify(st, null, 1);
  try { await navigator.clipboard.writeText(txt); salida("bien", "Respaldo copiado. Pegalo en un archivo o en tus notas."); } catch (e) { $("t-json").value = txt; $("t-json").select(); salida("", "No pude copiar solo: el texto quedó seleccionado arriba, copialo a mano."); } });
function proponerImportar(txt) {
  const r = leerRespaldo(txt); if (r.error) { salida("mal", r.error + " No cambié nada."); return; }
  const si = el("button", {clase: "btn pri", type: "button"}, "Importar"), no = el("button", {clase: "btn", type: "button"}, "Cancelar");
  si.onclick = () => { reemplazar(r.datos, "Respaldo importado"); $("t-json").value = ""; salida("bien", "Listo. Ahora tenés " + resumen(contar(st)) + "."); };
  no.onclick = () => { $("o-resp").hidden = true; };
  salida("", el("p", null, "El respaldo trae " + resumen(contar(r.datos)) + "." + (st.oraciones.fotos.length ? " Tus fotos de Oraciones no se tocan." : "") + (hayDatos(st) ? (cuenta() ? " Reemplaza lo que hay ahora, también en tu Drive y tus otros dispositivos: " : " Reemplaza lo que hay ahora en este dispositivo: ") + resumen(contar(st)) + "." : "")), el("div", {clase: "botones"}, si, no));
}
enviar("f-import", () => { const v = $("t-json").value.trim(); if (v) proponerImportar(v); });
$("i-file").addEventListener("change", async e => { const f = e.target.files[0]; if (!f) return; try { proponerImportar(await f.text()); } catch (err) { salida("mal", "No pude abrir ese archivo."); } e.target.value = ""; });
$("b-borrar").addEventListener("click", () => { $("borrar-t").textContent = "¿Seguro? Se borra todo lo de este dispositivo" + (st.oraciones.fotos.length ? ", incluidas tus " + plural(st.oraciones.fotos.length, "foto", "fotos") + " de Oraciones" : "") + (cuenta() ? ", y también lo de tu Drive y tus otros dispositivos" : "") + ". Mejor descargá un respaldo antes."; $("c-borrar").hidden = false; $("b-borrar-no").focus(); });
$("b-borrar-no").addEventListener("click", () => { $("c-borrar").hidden = true; });
$("b-borrar-si").addEventListener("click", () => { $("c-borrar").hidden = true; $("o-resp").hidden = true; borrarTodo("Borraste todo"); oraciones.limpiarLuego(); });

// ---------- Ajustes, bienvenida e instalación ----------
const hace = ts => { const m = Math.round((Date.now() - ts) / 60000); return !ts ? "todavía no" : m < 1 ? "recién" : m < 60 ? "hace " + m + " min" : fechaLinda(clave(new Date(ts))).toLowerCase() + " " + new Date(ts).toTimeString().slice(0, 5); };
let conexAntes = "";
function pintarSincro() {
  const s = sincro.estado(), si = s.e !== "no";
  $("sync").dataset.e = !guardado ? "error" : s.e;
  $("sync-t").textContent = !guardado ? "No se guarda" : si ? sincro.TEXTO[s.e] : "Ajustes";
  $("sync").setAttribute("aria-label", si || !guardado ? $("sync-t").textContent + ". Ver Ajustes" : "Ajustes");
  $("a-estado").textContent = !guardado ? "El navegador no deja guardar. Descargá un respaldo antes de cerrar." : s.e === "ok" ? "Guardado acá y en tu Drive." : si && s.pendiente ? "Guardado acá. Falta subir cambios a tu Drive." : "Todo guardado en este dispositivo.";
  $("a-datos").textContent = si ? "Quedan guardados en este dispositivo y en la carpeta «Centro de mando» de tu Drive." : "Quedan guardados en este navegador. Si borrás los datos del sitio, se pierden: exportá un respaldo cada tanto.";
  const c = copiaAnterior(); $("f-copia").hidden = !c; if (c) $("copia-t").textContent = "De antes de la última unión o importación (" + hace(c.ts) + ").";
  const dueno = !si && cuenta(), detalle = {ok: "Sincronizado " + hace(s.ultima) + ".", pendiente: "Subiendo cambios…", sinred: "Sin conexión. Se sincroniza solo cuando vuelva.", error: sincro.FALLOS[s.fallo] || sincro.FALLOS.google,
    reconectar: "Hay que aceptar de nuevo el permiso de Google." + (s.pendiente ? " Tus cambios están guardados acá y se suben al volver a conectar." : "")}[s.e];
  const cal = calendario.estado(), calDet = {ok: cal.ultima ? "Al día " + hace(cal.ultima) + "." : "Conectando…", sinred: "Sin conexión. Se actualiza solo cuando vuelva.", reconectar: "Hay que aceptar de nuevo el permiso de Google.", error: calendario.FALLOS[cal.fallo] || calendario.FALLOS.google}[cal.e];
  const firma = JSON.stringify([s.e, s.mail, detalle, dueno && dueno.mail, cal.e, cal.fallo, calDet]); if (firma === conexAntes) return; conexAntes = firma; // no redibujar bajo el dedo
  const deCal = () => [el("span", null, calDet || (si ? "Es opcional. Lee tus eventos y escribe solo en un calendario nuevo, «Organizador»." : "Primero conectá Google Drive.")),
    si && el("div", {clase: "botones"}, cal.e === "no" ? el("button", {clase: "btn pri", data: {con: "cal"}}, "Conectar Calendar") : [cal.e === "reconectar" ? el("button", {clase: "btn pri", data: {con: "cal"}}, "Volver a conectar") : el("button", {clase: "btn", data: {con: "cal-ahora"}, disabled: cal.e === "sinred"}, "Actualizar"), el("button", {clase: "btn", data: {con: "cal-salir"}}, "Desconectar")])];
  poner("l-conex", CONEXIONES.map(x => el("div", {clase: "conex"}, el("div", null, el("b", null, x.nombre), el("span", null, x.id === "drive" && si ? s.mail : x.detalle),
      x.id === "drive" && si && el("span", null, detalle), x.id === "drive" && dueno && el("span", null, "Los datos de este dispositivo son de " + (dueno.mail || "otra cuenta") + "."),
      x.id === "calendar" && x.disponible && deCal(),
      x.id === "drive" && x.disponible && el("div", {clase: "botones"}, !si ? el("button", {clase: "btn pri", data: {con: "conectar"}}, "Conectar con Google")
        : [s.e === "reconectar" ? el("button", {clase: "btn pri", data: {con: "reconectar"}}, "Volver a conectar") : el("button", {clase: "btn", data: {con: "ahora"}, disabled: s.e === "sinred"}, "Sincronizar"), el("button", {clase: "btn", data: {con: "salir"}}, "Desconectar")])),
    !x.disponible && el("span", {clase: "tag"}, "Próximamente"))));
}
// Pregunta con botones. Devuelve el valor elegido, o null si se cierra.
function preguntar(titulo, parrafos, botones) {
  return new Promise(ok => { const d = $("d-confirma"); let r = null;
    $("conf-t").textContent = titulo; poner("conf-c", parrafos.map(p => el("p", null, p)));
    poner("conf-b", botones.map(([t, v, clase]) => { const b = el("button", {clase: "btn " + (clase || ""), type: "button"}, t); b.onclick = () => { r = v; ok(v); d.close(); }; return b; }));
    const fin = () => { if (d.open) return; d.removeEventListener("close", fin); ok(r); }; // el cierre de una pregunta anterior puede llegar tarde: no cancela esta
    d.addEventListener("close", fin); if (d.open) d.close(); d.showModal(); });
}
const confirmar = (motivo, mail, anterior) => motivo === "otra"
  ? preguntar("Es otra cuenta", ["Los datos que ves son de " + (anterior || "otra cuenta") + " y vas a entrar con " + mail + ".", "No se mezclan: los de la cuenta anterior quedan guardados aparte en este dispositivo y vuelven si la conectás de nuevo."], [["Entrar con " + (mail || "esta cuenta"), true, "pri"], ["Cancelar", false]])
  : preguntar("Unir con tu Drive", ["Este dispositivo ya tiene " + resumen(contar(st)) + ". Se van a sumar a lo que haya en el Drive de " + mail + ", sin reemplazar nada."], [["Unir", true, "pri"], ["Cancelar", false]]);
const AVISOS = {otracuenta: "Elegiste otra cuenta. Calendar tiene que ser de la misma cuenta que tu Drive.", permisoCal: "Faltó un permiso de Calendar. Probá de nuevo y dejá marcadas todas las casillas.", vuelta: "La conexión quedó por la mitad. Probá de nuevo.", servidor: "No pude completar la conexión con Google. Probá de nuevo en un rato.", permiso: "Falta el permiso de Drive. Probá de nuevo y dejá marcada la casilla.", red: "No pude conectarme con Google. Revisá tu conexión.", vencido: "Google no aceptó el acceso. Probá de nuevo.", espacio: "No queda espacio en este dispositivo para guardar otra cuenta."};
let conectando = false; // yendo a Google o terminando de conectar no se recarga
function avisarConexion(e) { $("o-conex").textContent = (e && AVISOS[e.tipo]) || AVISOS.servidor; $("o-conex").hidden = false; if (location.hash !== "#ajustes") location.hash = "#ajustes"; }
async function conectarGoogle(elegir) {
  if (conectando) return; $("o-conex").hidden = true; conectando = true;
  try { const url = await sincro.irAGoogle(elegir); await soltarCampo(); if (!guardarTodo()) throw {tipo: "espacio"}; location.assign(url); } // sigue conectando: la página se va
  catch (e) { conectando = false; tomarBorrador(); avisarConexion(e); }
}
async function conectarCalendar(ya) {
  if (!ya && !await preguntar("Conectar Google Calendar", ["La app va a leer tus eventos para no poner nada encima. Solo escribe en un calendario nuevo, «Organizador»: Google no la deja tocar los demás.", "Google te va a avisar que no verificó esta app. Si confiás en quien te la pasó, tocá «Configuración avanzada» y después «Ir a…». Dejá marcadas todas las casillas."], [["Seguir", true, "pri"], ["Cancelar", false]])) return;
  if (conectando) return; $("o-conex").hidden = true; conectando = true;
  try { const url = await calendario.irAGoogle(); await soltarCampo(); if (!guardarTodo()) throw {tipo: "espacio"}; location.assign(url); }
  catch (e) { conectando = false; tomarBorrador(); avisarConexion(e); }
}
async function desconectarCalendar() {
  if (!await preguntar("Desconectar Google Calendar", ["Tus bloques siguen en la app y el calendario «Organizador» queda en tu Google. La app deja de leer tus eventos.", "Google cuenta Drive y Calendar como un solo permiso: se quita del todo cuando desconectes Drive en tu último dispositivo."], [["Desconectar", true, "pri"], ["Cancelar", false]])) return;
  toast(await calendario.desconectar() ? "Desconectado de Google Calendar." : "Desconectado acá. El permiso se termina de borrar cuando haya conexión.");
}
async function terminarConexion(vuelta) {
  conectando = true;
  if (vuelta.con === "calendar") { try { await calendario.conectar(vuelta); toast("Conectado con Google Calendar."); } catch (e) { avisarConexion(e && e.tipo === "permiso" ? {tipo: "permisoCal"} : e); } finally { conectando = false; } return; }
  try { if (await sincro.conectar({vuelta, confirmar})) toast("Conectado con Google Drive."); }
  catch (e) { avisarConexion(e); }
  finally { conectando = false; }
}
async function desconectarGoogle() {
  const s = sincro.estado();
  const r = await preguntar("Desconectar Google Drive", ["En tu Drive queda la carpeta «Centro de mando» con tus datos. Tus otros dispositivos siguen conectados, salvo que elijas desconectar todos.", "En este dispositivo, elegí si querés dejarlos o borrarlos. Si la compu no es tuya, borralos. «Desconectar todos» los deja y corta también los demás.", s.pendiente && "Ojo: tenés cambios sin subir. Si los borrás de acá, se pierden."].filter(Boolean),
    [["Dejar los datos acá", "dejar", "pri"], ["Borrarlos de acá", "borrar", "peligro"], sincro.haySesion() && ["Desconectar todos", "todos"], ["Cancelar", null]].filter(Boolean));
  if (!r) return; if (calendario.estado().e !== "no") calendario.desconectar(); const listo = await sincro.desconectar({borrarDeAca: r === "borrar", todos: r === "todos"});
  toast(!listo ? "Desconectado acá. El permiso se termina de borrar cuando haya conexión." : r === "todos" ? "Desconectaste todos tus dispositivos. Tus datos siguen acá." : r === "borrar" ? "Desconectado. Tus datos ya no están en este dispositivo." : "Desconectado. Tus datos siguen acá.");
}
$("l-conex").addEventListener("click", e => { const b = e.target.closest("[data-con]"); if (!b) return;
  ({conectar: () => conectarGoogle(true), reconectar: () => conectarGoogle(false), ahora: () => sincro.sincronizar(), salir: desconectarGoogle, cal: () => conectarCalendar(calendario.estado().e === "reconectar"), "cal-ahora": () => calendario.sincronizar(), "cal-salir": desconectarCalendar})[b.dataset.con](); });
$("sync").addEventListener("click", e => { if (guardado && sincro.estado().e === "reconectar") { e.preventDefault(); conectarGoogle(false); } });
sincro.alCambiarEstado(() => { pintarSincro(); oraciones.render(); });
const HOLA = "centro-de-mando:hola";
function cerrarHola() { try { localStorage.setItem(HOLA, "1"); } catch (e) {} if ($("d-hola").open) $("d-hola").close(); }
$("hola-si").addEventListener("click", cerrarHola);
if (CONEXIONES[0].disponible) { $("hola-google").hidden = false; $("hola-si").classList.remove("pri"); $("hola-t").textContent = "Con Google, tus datos se guardan en tu propio Drive y los ves en todos tus dispositivos."; }
$("hola-google").addEventListener("click", () => { cerrarHola(); conectarGoogle(true); });
$("d-hola").addEventListener("close", cerrarHola);
$("hola-resp").addEventListener("click", () => { cerrarHola(); agTab = "a-resp"; location.hash = "#agregar"; });

const instalada = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let pedido = null;
function pintarInstalar() { $("inst-t").textContent = instalada ? "Ya la estás usando como app." : "Queda con su ícono y abre sin internet."; $("b-instalar").hidden = instalada || !pedido; $("inst-pasos").hidden = instalada || !!pedido; }
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); pedido = e; pintarInstalar(); });
window.addEventListener("appinstalled", () => { pedido = null; pintarInstalar(); toast("App instalada."); });
$("b-instalar").addEventListener("click", async () => { if (!pedido) return; pedido.prompt(); await pedido.userChoice; pedido = null; pintarInstalar(); });

// Al actualizar se recarga sin perder lo que esté a medio escribir. Las otras ventanas esperan a que se termine.
let pedida = false, recargando = false, tRecarga = null;
async function recargar() {
  clearTimeout(tRecarga); if (recargando) return;
  if (!guardado || conectando || $("d-confirma").open || dia.abierto() || oraciones.abierto() || (!pedida && escribiendo())) { tRecarga = setTimeout(recargar, 1500); return; }
  recargando = true; await soltarCampo();
  if (guardado && guardarTodo()) { location.reload(); return; }
  recargando = false; toast("Terminá lo que estás escribiendo y volvé a abrir la app para actualizarla.");
}
function guardarTodo() {
  const dialogo = ["d-tarea", "d-habito", "velo-q"].find(x => $(x).open) || "";
  return guardarBorrador({dia: dia.guardar(), agTab, filtroArea, filtroEst, habDia, qDest, dialogo, editando, nuevo: $("f-habito").borrador(), habito: dialogo === "d-habito" ? $("f-editar-h").borrador() : null});
}
function devolverBorrador(b) {
  const v = b.vista;
  if (v.nuevo) leerNuevo = formHabito($("f-habito"), null, "Crear hábito", v.nuevo);
  ponerCampos(b); qDest = v.qDest; presionar("[data-q]", x => x.dataset.q === qDest);
  if (v.dialogo === "velo-q") $("velo-q").showModal();
  else if (v.dialogo === "d-tarea") { abrirTarea(v.editando); ponerEdicion(b); }
  else if (v.dialogo === "d-habito") abrirHabito(v.editando, v.habito);
  volverAlLugar(b);
}

async function prepararSinInternet() {
  if (!("serviceWorker" in navigator)) return;
  try {
    const habia = !!navigator.serviceWorker.controller, r = await navigator.serviceWorker.register("sw.js");
    const ofrecer = w => toast("Hay una versión nueva.", "Actualizar", () => {
      if (!guardado) { toast("El navegador no deja guardar. Descargá un respaldo antes de actualizar."); return; }
      pedida = true; w.postMessage("activar"); });
    if (r.waiting && habia) ofrecer(r.waiting);
    r.addEventListener("updatefound", () => { const w = r.installing; if (w) w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) ofrecer(w); }); });
    if (habia) navigator.serviceWorker.addEventListener("controllerchange", recargar);
  } catch (e) {}
}

// ---------- Arranque ----------
iniciar();
const vuelta = sincro.leerVuelta(), borrador = tomarBorrador();
dia.iniciar({toast, preguntar, marcarTarea, pintarConexiones: pintarSincro});
if (borrador) { ({agTab, filtroArea, filtroEst, habDia} = borrador.vista); dia.devolver(borrador.vista.dia); }
ir(); render(); pintarInstalar(); latido();
if (borrador) try { devolverBorrador(borrador); } catch (e) {}
setInterval(latido, 500);
oraciones.iniciar({toast, preguntar}).finally(() => sincro.iniciarSincro()); calendario.iniciarCalendario();
document.addEventListener("visibilitychange", () => { if (!document.hidden) { alVolver(); latido(); } });
window.addEventListener("pageshow", e => { if (e.persisted) { conectando = false; tomarBorrador(); alVolver(); } }); // volvió atrás desde Google
if (ilegible) toast("No pude leer los datos guardados. Dejé una copia aparte; si tenés un respaldo, importalo.");
else { let visto = false; try { visto = !!localStorage.getItem(HOLA); } catch (e) {} if (primeraVez && !visto) { $("d-hola").showModal(); } }
if (vuelta) terminarConexion(vuelta);
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
prepararSinInternet();
