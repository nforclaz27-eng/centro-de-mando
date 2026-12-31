// Pantalla «Mi día»: lo que hay cada día, la propuesta para organizarlo, los bloques y los horarios fijos.
import {$, el, uid, clave, desde, plural, esFecha, DIAS, INI, SEM, CORTO} from "./util.js";
import {fechaLinda} from "./calculos.js";
import {st, cambiar} from "./estado.js";
import * as org from "./organizador.js";
import * as calendario from "./conexiones/calendario.js";

let ui = null, k = clave(), prop = null, mirando = false, nota = "", falla = "", bloque = null, fijo = null, diasFijo = [];
const poner = (id, ...h) => $(id).replaceChildren(...h.flat(Infinity).filter(x => x != null && x !== false));
const pendientes = () => st.tareas.filter(t => !t.hecha);
const franja = x => org.aHora(x.ini) + " a " + (x.fin === 1440 ? "24:00" : org.aHora(x.fin));

// ---------- Duraciones ----------
const DURA = [15, 30, 45, 60, 90, 120, 180, 240];
export function ponerDuracion(sel, v, vacia) {
  const l = v && !DURA.includes(v) ? DURA.concat(v).sort((a, b) => a - b) : DURA;
  sel.replaceChildren(...(vacia ? [el("option", {value: ""}, vacia)] : []), ...l.map(m => el("option", {value: m}, org.durar(m)))); sel.value = v || (vacia ? "" : 30);
}
// Antes de guardar algo con hora: si se superpone, avisa y deja elegir.
export async function confirmarLugar(l, sinBloque) {
  const miro = await calendario.traer(l.fecha), c = org.choques(org.delDia(st, l.fecha, calendario.eventosDe(l.fecha)), l, sinBloque);
  if (!c.length) { if (!miro) ui.toast("No pude mirar tu Google Calendar de ese día."); return true; }
  return !!await ui.preguntar("Se superpone", [fechaLinda(l.fecha) + " de " + franja(l) + " ya tenés: " + c.slice(0, 3).map(x => x.texto + " (" + franja(x) + ")").join(", ") + (c.length > 3 ? " y más." : "."), "¿Lo guardás igual?"], [["Cambiar la hora", false, "pri"], ["Guardar igual", true]]);
}

// ---------- Dibujar ----------
export function renderTira() {
  const ya = org.momento(), hoy = org.delDia(st, ya.hoy, calendario.eventosDe(ya.hoy)).filter(x => !x.todoElDia && !x.hecha && x.fin > ya.min), a = hoy.find(x => x.ini <= ya.min), s = hoy.find(x => x.ini > ya.min);
  $("dia-t").textContent = a ? "Ahora: " + a.texto : s ? org.aHora(s.ini) + " · " + s.texto : pendientes().length ? "Organizá tu día" : "Nada agendado para hoy";
  $("dia-s").textContent = a ? "Hasta las " + org.aHora(a.fin) + (s ? " · después, " + s.texto : "") : s && hoy.length > 1 ? "y " + plural(hoy.length - 1, "cosa más", "cosas más") : "";
  $("dia-s").hidden = !$("dia-s").textContent;
}
function filaDia(x, dia, ya) {
  const enCurso = k === ya.hoy && !x.todoElDia && x.ini <= ya.min && x.fin > ya.min, pisa = x.ocupa && org.choques(dia, x, x.tipo === "bloque" ? x.id : null).some(y => y !== x);
  const meta = [enCurso && el("span", {clase: "tag ahora"}, "Ahora"), pisa && el("span", {clase: "tag atrasada"}, "Se superpone"), x.tipo === "fijo" && el("span", null, "Horario fijo"), x.tipo === "evento" && el("span", null, x.de), x.b && x.b.avisar && el("span", null, "Avisa")].filter(Boolean);
  return el("div", {clase: "fila hito h-" + x.tipo + (x.hecha ? " hecha" : "")},
    el("span", {clase: "hs"}, x.todoElDia ? "Todo el día" : [el("b", null, org.aHora(x.ini)), el("span", null, x.fin === 1440 ? "24:00" : org.aHora(x.fin))]),
    el("div", {clase: "txt"}, x.tipo === "bloque" ? el("button", {clase: "t-edit", data: {dia: "bloque", id: x.id}, title: "Cambiar horario"}, x.texto) : el("span", {clase: "t"}, x.texto), meta.length > 0 && el("div", {clase: "meta"}, meta)),
    x.tipo === "bloque" && el("input", {type: "checkbox", clase: "chk", checked: x.hecha, data: {dia: "hecho", id: x.id}, "aria-label": "Marcar hecha: " + x.texto}));
}
const deTarea = id => st.tareas.find(t => t.id === id && !t.hecha);
function limpiarProp() { // lo que se hizo o borró mientras tanto sale de la propuesta
  prop.items = prop.items.filter(x => deTarea(x.tareaId));
  prop.sobran = prop.sobran.filter(id => { const b = deTarea(id) && org.bloquePendiente(st, id); return deTarea(id) && !(b && b.fecha > prop.k); });
}
function problema(x, i, malos, ya) { return x.ini == null ? "Poné una hora" : x.fin > 1440 ? "Pasa de medianoche" : prop.k === ya.hoy && x.ini < ya.min - 15 ? "Esa hora ya pasó" : malos.includes(i) ? "Se superpone" : ""; }
const problemas = () => { const ya = org.momento(), malos = org.malPuestos(st, prop, calendario.eventosDe(prop.k), ya); return prop.items.map((x, i) => problema(x, i, malos, ya)); };
function marcarProp() {
  const p = problemas(); document.querySelectorAll("#l-prop [data-i]").forEach(f => { const e = p[f.dataset.i]; f.querySelector(".err").textContent = e; f.classList.toggle("mal", !!e); });
  $("prop-err").textContent = falla = "";
}
function renderProp() {
  $("d-prop").hidden = !prop; $("d-lista").hidden = !!prop; if (!prop) return;
  limpiarProp(); const p = problemas(), n = prop.items.length;
  $("prop-t").textContent = n ? "Propuesta para " + fechaLinda(prop.k).toLowerCase() : "No queda lugar";
  $("prop-s").textContent = n ? "Todavía no se guardó nada. Cambiá la hora, sacá lo que no quieras y aceptá." : "Ninguna tarea entra en lo que queda libre. Probá con otro día o cambiá tu horario útil.";
  $("prop-nota").textContent = nota; $("prop-nota").hidden = !nota; $("prop-err").textContent = falla; $("prop-si").hidden = !n;
  poner("l-prop", prop.items.map((x, i) => { const t = deTarea(x.tareaId), sel = el("select", {clase: "in", data: {prop: "dura"}, "aria-label": "Duración de " + t.texto}); ponerDuracion(sel, x.fin - x.ini);
    return el("div", {clase: "fila pr" + (p[i] ? " mal" : ""), data: {i}}, el("div", {clase: "txt sangria"}, el("span", {clase: "t"}, t.texto), el("div", {clase: "meta"}, t.fecha && el("span", null, "Entrega: " + fechaLinda(t.fecha).toLowerCase()), t.prioridad === "alta" && el("span", {clase: "tag alta"}, "Alta")),
      el("div", {clase: "cuando"}, el("input", {clase: "in", type: "time", step: 300, value: org.aHora(x.ini), data: {prop: "ini"}, "aria-label": "Hora de " + t.texto}), sel), el("p", {clase: "err", role: "status"}, p[i])),
      el("button", {clase: "ico", type: "button", data: {prop: "sacar"}, "aria-label": "Sacar " + t.texto}, "✕")); }));
  $("prop-sobra").hidden = !prop.sobran.length;
  poner("l-sobra", prop.sobran.map(id => { const t = deTarea(id); return el("div", {clase: "fila"}, el("span", {clase: "txt sangria"}, t.texto, el("div", {clase: "meta"}, org.durar(t.duracion || org.SIN_DURACION))), el("button", {clase: "ico", type: "button", data: {prop: "otro", id}, "aria-label": "Pasar a otro día: " + t.texto}, "Otro día")); }));
}
export function renderDia() {
  const ya = org.momento(); if (k < ya.hoy) k = ya.hoy; if (prop && prop.k < ya.hoy) prop = null;
  renderTira(); if ($("v-dia").hidden) return;
  const a = document.activeElement; if (a && a.matches("#v-dia input:not([type=checkbox]),#v-dia select")) return; // no redibujar bajo el dedo
  poner("dia-chips", Array.from({length: 7}, (_, i) => { const x = org.otroDia(ya.hoy, i); return el("button", {clase: "chip", type: "button", data: {dk: x}, "aria-pressed": String(x === k)}, i < 2 ? fechaLinda(x) : CORTO[desde(x).getDay()] + " " + desde(x).getDate()); }));
  const dia = org.delDia(st, k, calendario.eventosDe(k)), mios = dia.filter(x => x.tipo === "bloque"), pend = pendientes().length, c = calendario.estado();
  const hay = st.agenda.bloques.some(b => b.fecha === k && org.movible(st, b, k, ya));
  $("dia-res").textContent = (k === ya.hoy ? "" : DIAS[desde(k).getDay()] + " " + desde(k).getDate() + " · ") + (mios.length ? mios.filter(x => x.hecha).length + " de " + mios.length + " bloques hechos" : plural(pend, "tarea por hacer", "tareas por hacer"));
  $("dia-org").textContent = mirando ? "Mirando tus horarios…" : (hay ? "Reorganizar " : "Organizar ") + (k === ya.hoy ? "mi día" : "este día"); $("dia-org").disabled = mirando || !pend; $("dia-org").hidden = !!prop;
  poner("l-dia", dia.length ? dia.map(x => filaDia(x, dia, ya)) : el("p", {clase: "vacio"}, pend ? "Nada agendado. Tocá Organizar y te propongo horarios para tus tareas." : "Nada agendado y ninguna tarea pendiente."));
  $("dia-cal").hidden = c.e === "ok";
  $("dia-cal").replaceChildren(...(c.e === "no" ? [el("a", {href: "#ajustes"}, "Conectá Google Calendar"), " para que tus eventos cuenten al organizar."] : c.e === "reconectar" ? ["Google Calendar pide aceptar de nuevo el permiso. ", el("a", {href: "#ajustes"}, "Ir a Ajustes")] : c.e === "sinred" ? ["Sin conexión: ves lo último de Google Calendar."] : [calendario.FALLOS[c.fallo] || calendario.FALLOS.google]));
  renderProp();
  $("u-desde").value = org.aHora(st.agenda.ajustes.desde); $("u-hasta").value = org.aHora(st.agenda.ajustes.hasta);
  poner("l-fijos", st.agenda.fijos.length ? st.agenda.fijos.slice().sort((x, y) => x.ini - y.ini).map(f => el("div", {clase: "fila"}, el("span", {clase: "txt sangria"}, f.nombre, el("div", {clase: "meta"}, SEM.filter(d => f.dias.includes(d)).map(d => CORTO[d]).join(", ") + " · " + franja(f))), el("button", {clase: "ico", type: "button", data: {dia: "fijo", id: f.id}, "aria-label": "Editar " + f.nombre}, "Editar")))
    : el("p", {clase: "vacio"}, "Clases, trabajo o lo que se repite cada semana."));
}

// ---------- Propuesta ----------
async function organizar() {
  if (mirando) return; mirando = true; nota = falla = ""; renderDia();
  if (calendario.conectado()) { await calendario.alDia(8000); const c = calendario.estado();
    if (c.e !== "ok") nota = "No pude mirar Google Calendar recién: usé lo último que vi. Fijate que no falte nada."; else if (c.mudos.length) nota = "No pude leer estos calendarios: " + c.mudos.join(", ") + "."; }
  mirando = false; prop = org.proponer(st, k, calendario.eventosDe(k), org.momento()); renderDia(); $("d-prop").scrollIntoView({block: "nearest"});
}
function aceptar() {
  limpiarProp(); if (problemas().some(Boolean)) { marcarProp(); $("prop-err").textContent = falla = "Corregí los horarios marcados antes de aceptar."; return; }
  const p = prop; prop = null; if (document.activeElement) document.activeElement.blur();
  cambiar(s => org.aplicar(s, p, org.momento()), p.k === clave() ? "¡Listo! Tu día quedó organizado." : "¡Listo! Quedó organizado.");
}
async function aOtroDia(id) {
  const t = deTarea(id), base = prop.k; if (!t) return;
  const d = await ui.preguntar("¿A qué día la pasás?", ["«" + t.texto + "» va al primer lugar libre de ese día. Su fecha de entrega no cambia."], Array.from({length: 6}, (_, i) => { const x = org.otroDia(base, i + 1); return [fechaLinda(x), x]; }).concat([["Cancelar", null]]));
  if (!d) return; await calendario.traer(d);
  const viejo = org.bloquePendiente(st, id), l = org.lugar(st, d, calendario.eventosDe(d), t.duracion || org.SIN_DURACION, org.momento(), viejo && viejo.id);
  if (!l) { ui.toast("Ese día no tiene un hueco de " + org.durar(t.duracion || org.SIN_DURACION) + "."); return; }
  cambiar(s => { const v = org.bloquePendiente(s, id); if (v) Object.assign(v, l, {fecha: d}); else org.nuevoBloque(s, Object.assign({fecha: d, texto: t.texto, tareaId: id, origen: "plan"}, l)); }, "Quedó para " + fechaLinda(d).toLowerCase() + " a las " + org.aHora(l.ini));
}

// ---------- Bloques y horarios fijos ----------
function abrirBloque(id) {
  const b = st.agenda.bloques.find(x => x.id === id); if (!b) return; bloque = id;
  $("bq-t").textContent = org.textoDe(st, b); $("bq-fecha").value = b.fecha; $("bq-hora").value = org.aHora(b.ini); ponerDuracion($("bq-dura"), b.fin - b.ini);
  $("bq-avisar").checked = b.avisar; $("bq-avisar-f").hidden = !calendario.conectado(); $("d-bloque").showModal();
}
async function guardarBloque() {
  const id = bloque, ini = org.aMinutos($("bq-hora").value), fecha = $("bq-fecha").value, avisar = $("bq-avisar").checked; if (ini == null || !esFecha(fecha)) return;
  const l = {fecha, ini, fin: ini + Number($("bq-dura").value)}, b = st.agenda.bloques.find(x => x.id === id);
  const movio = b && (b.fecha !== fecha || b.ini !== ini || b.fin !== l.fin); if (movio && !await confirmarLugar(l, id)) return;
  $("d-bloque").close(); if (!st.agenda.bloques.some(x => x.id === id)) { ui.toast("Ese bloque se sacó en otro lado."); return; }
  cambiar(s => { const x = s.agenda.bloques.find(y => y.id === id); if (x) Object.assign(x, l, {avisar}); }, "Bloque actualizado");
}
function pintarDias() { document.querySelectorAll("#fj-dias button").forEach(b => b.setAttribute("aria-pressed", String(diasFijo.includes(Number(b.dataset.d))))); }
function abrirFijo(id) {
  const f = st.agenda.fijos.find(x => x.id === id); fijo = f ? id : null; diasFijo = f ? f.dias.slice() : []; $("fj-t").textContent = f ? "Editar horario fijo" : "Nuevo horario fijo";
  $("fj-nombre").value = f ? f.nombre : ""; $("fj-desde").value = f ? org.aHora(f.ini) : ""; $("fj-hasta").value = f ? org.aHora(f.fin) : ""; $("fj-err").textContent = ""; $("fj-borrar").hidden = !f; pintarDias(); $("d-fijo").showModal();
}
const finDe = t => { const m = org.aMinutos(t); return m === 0 ? 1440 : m; };
function guardarFijo() {
  const nombre = $("fj-nombre").value.trim(), ini = org.aMinutos($("fj-desde").value), fin = finDe($("fj-hasta").value), id = fijo; if (!nombre) return;
  const err = !diasFijo.length ? "Elegí al menos un día." : ini == null || fin == null ? "Poné desde y hasta qué hora." : fin <= ini ? "Tiene que terminar después de empezar." : ""; $("fj-err").textContent = err; if (err) return;
  const d = {nombre, dias: diasFijo.slice().sort(), ini, fin}; $("d-fijo").close();
  cambiar(s => { const f = id && s.agenda.fijos.find(x => x.id === id); if (f) Object.assign(f, d); else s.agenda.fijos.push(Object.assign({id: uid(), creado: Date.now()}, d)); }, "Horario guardado");
}
function guardarUtil() {
  const a = org.aMinutos($("u-desde").value), b = finDe($("u-hasta").value), A = st.agenda.ajustes; if (a === A.desde && b === A.hasta) return;
  if (a == null || b == null || b <= a) { $("u-err").textContent = "Tiene que terminar después de empezar. Quedó como estaba."; $("u-desde").value = org.aHora(A.desde); $("u-hasta").value = org.aHora(A.hasta); return; }
  $("u-err").textContent = ""; cambiar(s => { Object.assign(s.agenda.ajustes, {desde: a, hasta: b}); }, "Horario útil guardado");
}

export const abierto = () => $("d-bloque").open || $("d-fijo").open;
export const guardar = () => ({k, prop, nota});
export function devolver(x) { if (x) ({k, prop, nota} = x); }
export function iniciar(partes) {
  ui = partes;
  $("fj-dias").replaceChildren(...SEM.map(x => el("button", {type: "button", data: {d: x}, "aria-label": DIAS[x], "aria-pressed": "false"}, INI[x])));
  $("v-dia").addEventListener("click", e => {
    const b = e.target.closest("button,input[type=checkbox]"); if (!b) return; const d = b.dataset, i = b.closest("[data-i]");
    if (d.dk) { k = d.dk; prop = null; renderDia(); }
    else if (b.id === "dia-org") organizar(); else if (b.id === "prop-si") aceptar(); else if (b.id === "prop-no") { prop = null; renderDia(); }
    else if (b.id === "fj-nuevo") abrirFijo(null);
    else if (d.prop === "sacar") { const [x] = prop.items.splice(i.dataset.i, 1); falla = ""; prop.sobran.unshift(x.tareaId); renderDia(); }
    else if (d.prop === "otro") aOtroDia(d.id);
    else if (d.dia === "bloque") abrirBloque(d.id); else if (d.dia === "fijo") abrirFijo(d.id);
    else if (d.dia === "hecho") { const v = b.checked; cambiar(s => { const x = s.agenda.bloques.find(y => y.id === d.id), t = x && s.tareas.find(y => y.id === x.tareaId); if (t) ui.marcarTarea(s, t, v); else if (x) x.hecha = v; }, v ? "¡Bien ahí! Tarea hecha." : "Volvió a pendientes"); }
  });
  $("l-prop").addEventListener("input", e => { const f = e.target.closest("[data-i]"), x = f && prop && prop.items[f.dataset.i]; if (!x) return; const dura = Number(f.querySelector("select").value); x.ini = org.aMinutos(f.querySelector("input").value); x.fin = x.ini == null ? null : x.ini + dura; marcarProp(); });
  $("v-dia").addEventListener("focusout", e => { if (e.target.id === "u-desde" || e.target.id === "u-hasta") setTimeout(() => { const a = document.activeElement; if (!a || !/^u-(desde|hasta)$/.test(a.id)) guardarUtil(); }, 0); });
  $("f-util").addEventListener("submit", e => { e.preventDefault(); if (document.activeElement) document.activeElement.blur(); });
  $("fj-dias").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; const d = Number(b.dataset.d); diasFijo = diasFijo.includes(d) ? diasFijo.filter(x => x !== d) : diasFijo.concat(d); pintarDias(); });
  $("f-bloque").addEventListener("submit", e => { e.preventDefault(); guardarBloque(); });
  $("f-fijo").addEventListener("submit", e => { e.preventDefault(); guardarFijo(); });
  $("bq-sacar").addEventListener("click", () => { const id = bloque; $("d-bloque").close(); cambiar(s => { s.agenda.bloques = s.agenda.bloques.filter(b => b.id !== id); }, "Sacado del día"); });
  $("fj-borrar").addEventListener("click", () => { const id = fijo; $("d-fijo").close(); cambiar(s => { s.agenda.fijos = s.agenda.fijos.filter(f => f.id !== id); }, "Horario borrado"); });
  ["d-bloque", "d-fijo"].forEach(x => $(x).addEventListener("click", e => { if (e.target === $(x) || e.target.closest("[data-cerrar]")) $(x).close(); }));
  let min = -1; setInterval(() => { const m = org.momento().min; if (m !== min) { min = m; renderDia(); } }, 5000);
  calendario.alCambiarCalendario(() => { renderDia(); ui.pintarConexiones(); });
}
