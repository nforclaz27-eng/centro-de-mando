// Pruebas de la lógica. No leen ni tocan los datos guardados. Los datos de ejemplo son inventados.
import {revivirPomodoro, nuevo, migrar, leerRespaldo, sellar, podar, nuevaTarea} from "../js/datos.js";
import {alTerminar} from "../js/pomodoro.js";
import {racha, habitosDel} from "../js/calculos.js";
import {clon, clave} from "../js/util.js";
import {unir, canon} from "../js/unir.js";
import {crearDrive} from "../js/conexiones/drive.js";
import {ronda} from "../js/conexiones/ronda.js";
import {driveFalso} from "./drive-falso.js";
import {calendarFalso} from "./calendar-falso.js";
import {crearCalendar, idEvento, leerEvento} from "../js/conexiones/calendar.js";
import {conciliar} from "../js/conexiones/conciliar.js";
import {proponer, aplicar, malPuestos, nuevoBloque, aHora} from "../js/organizador.js";
const res = [];
const pruebaA = async (n, f) => { try { await f(); res.push([true, n]); } catch (e) { res.push([false, n + ": " + (e.message || JSON.stringify(e))]); } };
const prueba = (n, f) => { try { f(); res.push([true, n]); } catch (e) { res.push([false, n + ": " + e.message]); } };
const ok = (c, m) => { if (!c) throw new Error(m || "no se cumple"); };
const igual = (a, b) => ok(JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a) + " ≠ " + JSON.stringify(b));
const v8 = () => ({version: 8, actualizado: 5, bandeja: [{id: "b1", texto: "nota", creado: 1}],
  tareas: [{id: "t1", texto: "<img src=x onerror=alert(1)>", prioridad: "alta", fecha: "2026-01-05", area: "a1", subtareas: [{id: "s1", texto: "paso", hecha: true}], hecha: false, creada: 1, hechaEn: 0, duracion: 45, futuro: {x: 1}}],
  areas: [{id: "a1", nombre: "Área"}], habitos: [{id: "h1", nombre: "Hábito", tipo: "fijo", dias: [1, 3], veces: 3, hechos: ["2026-01-05"], desde: "2026-01-01", creado: 1}],
  dias: {"2026-01-05": {prioridades: [{texto: "P", hecha: false, tareaId: ""}]}},
  pomodoro: {ajustes: {trabajo: 50, corto: 5, largo: 15, ciclo: 4, sonido: true, horaObjetivo: "09:00"}, conteo: {"2026-01-05": 2}, minutos: {"2026-01-05": 100}, banco: 7, lotes: [{ts: 1, pts: 7}], ganado: {"2026-01-05": 7}, gastado: {}, inicioDia: {}, bonus: {}, sesion: {abierta: false, redes: 0, dia: ""}, uso: null, timer: {id: "x", modo: "trabajo", total: 1500000, corriendo: true, fin: 10, restante: 0, inicio: 1}, log: [{ts: 1, tipo: "gano", pts: 7}]},
  planes: {"2026-01-05": ["t1"]}, gym: {rutinas: [{id: "r1", nombre: "R", dias: {}}], activa: "r1", sesion: null}, estudio: {planes: [{id: "e1", nombre: "E", raro: true}], ajustes: {recompensas: ["x"]}}, extra: 9});

prueba("importa un respaldo v8 y conserva lo que no tiene pantalla", () => { const o = v8(), {datos: d} = leerRespaldo(JSON.stringify(o));
  igual(d.planes, o.planes); igual(d.gym, o.gym); igual(d.estudio, o.estudio); igual(d.pomodoro.lotes, o.pomodoro.lotes); igual(d.pomodoro.log, o.pomodoro.log); igual(d.pomodoro.banco, 7); igual(d.extra, 9);
  igual(d.tareas[0].duracion, 45); igual(d.tareas[0].futuro, {x: 1}); igual(d.tareas[0].texto, o.tareas[0].texto); igual(d.pomodoro.timer, null); });
prueba("exportar y volver a importar da lo mismo", () => { const a = leerRespaldo(JSON.stringify(v8())).datos; igual(leerRespaldo(JSON.stringify(a)).datos, a); });
prueba("importar el mismo respaldo dos veces da los mismos id", () => { const o = v8(); delete o.tareas[0].id; igual(migrar(o), migrar(o)); });
prueba("rechaza archivos malos", () => { for (const t of ["", "{", "[]", "null", "{}", '{"tareas":{}}', '{"tareas":[null]}', '{"tareas":[{"id":"1"}]}', '{"version":9,"tareas":[]}', '{"tareas":[],"habitos":5}', '{"tareas":[],"dias":[]}', '{"tareas":[],"gym":"x"}']) ok(leerRespaldo(t).error, "aceptó " + t); });
prueba("tolera valores raros sin romperse", () => { const d = migrar({tareas: [{texto: "a", prioridad: "constructor", fecha: "2026-13-45", subtareas: 4, duracion: "x"}], habitos: [{nombre: "h", dias: ["1", 9], hechos: [1, "2026-02-30"], veces: 99}], dias: {"__x": 1, "2026-01-01": null}, pomodoro: {ajustes: {trabajo: -5}, timer: {modo: "trabajo", id: "q", total: "NaN"}}});
  igual([d.tareas[0].prioridad, d.tareas[0].fecha, d.tareas[0].subtareas, "duracion" in d.tareas[0]], ["media", "", [], false]); igual([d.habitos[0].dias, d.habitos[0].hechos, d.habitos[0].veces], [[1], [], 7]); igual(d.dias, {}); igual([d.pomodoro.ajustes.trabajo, d.pomodoro.timer], [25, null]); });
prueba("lee versiones viejas", () => { const d = migrar({version: 1, tareas: [{texto: "vieja"}], pomodoro: {banco: 90, lotes: [{ts: 1, pts: 5}]}}); igual(d.version, 8); igual(d.areas.length, 4); igual(d.pomodoro.lotes, []); });
prueba("anota cambios y borrados por elemento", () => { const a = migrar(v8()); nuevaTarea(a, "otra"); const b = clon(a); b.tareas[0].texto = "x"; b.bandeja = []; sellar(a, b, 100);
  igual(b.tareas[0].mod, 100); ok(!b.tareas[1].mod); igual(b.borrados, {b1: 100});
  const c = clon(a); c.borrados = {}; sellar(b, c, 200); igual(c.borrados, {}); igual(c.bandeja[0].mod, 200); igual(c.tareas[0].mod, 200); });
prueba("deshacer un agregado deja marca de borrado", () => { const a = nuevo(), b = clon(a); const t = nuevaTarea(b, "n"); sellar(a, b, 1); const c = clon(a); sellar(b, c, 2); igual(c.borrados[t.id], 2); });
prueba("marcar y desmarcar un hábito queda registrado por día", () => { const a = migrar(v8()), b = clon(a); b.habitos[0].hechos = ["2026-01-07"]; sellar(a, b, 9);
  igual(b.habitos[0].marcas, {"2026-01-07": {v: true, ts: 9}, "2026-01-05": {v: false, ts: 9}}); ok(!b.habitos[0].mod); });
prueba("recortar lo viejo no deja marcas de borrado", () => { const a = nuevo(); for (let i = 0; i < 305; i++) { const t = nuevaTarea(a, "t" + i); t.hecha = true; t.hechaEn = i + 1; } podar(a); igual(a.tareas.length, 300); igual(a.borrados, {}); });
const M = new Date(2026, 0, 14, 12); // miércoles 14/1/2026
const H = o => Object.assign({tipo: "fijo", dias: [1, 3], veces: 3, hechos: [], desde: "2026-01-01"}, o);
prueba("racha fija: solo cuenta los días que tocan", () => { igual(racha(H({hechos: ["2026-01-05", "2026-01-07", "2026-01-12"]}), M), 3); igual(racha(H({hechos: ["2026-01-05", "2026-01-12", "2026-01-14"]}), M), 2); igual(racha(H({hechos: ["2026-01-05", "2026-01-07"]}), M), 0); });
prueba("racha variable: semanas cumplidas", () => { const h = H({tipo: "variable", dias: [], veces: 2, hechos: ["2025-12-29", "2026-01-04", "2026-01-05", "2026-01-11", "2026-01-12"]}); igual(racha(h, M), 2); h.hechos.push("2026-01-13"); igual(racha(h, M), 3); });
prueba("qué hábitos tocan cada día", () => { const l = [H({id: 1}), H({id: 2, dias: [2]}), H({id: 3, tipo: "variable", veces: 1, hechos: ["2026-01-12"]}), H({id: 4, tipo: "variable", veces: 1, hechos: ["2026-01-14"]})]; igual(habitosDel(l, M).map(h => h.id), [1, 4]); });

// ---------- Unión y sincronización ----------
let hora = 1e12;
const editar = (s, f) => { const a = clon(s); f(s); sellar(a, s, hora += 1000); return s; };
prueba("editar cosas distintas en dos lados conserva ambas", () => { const a = migrar(v8()), b = clon(a); editar(a, s => { s.tareas[0].texto = "A"; }); editar(b, s => { s.habitos[0].nombre = "B"; nuevaTarea(s, "nueva"); });
  const m = unir(a, b); igual([m.tareas[0].texto, m.habitos[0].nombre, m.tareas.length], ["A", "B", 2]); });
prueba("la misma tarea en dos lados: gana la última", () => { const a = migrar(v8()), b = clon(a); editar(a, s => { s.tareas[0].texto = "A"; }); editar(b, s => { s.tareas[0].texto = "B"; }); igual(unir(a, b).tareas[0].texto, "B"); igual(unir(b, a).tareas[0].texto, "B"); });
prueba("un borrado no reaparece, y deshacerlo sí", () => { const a = migrar(v8()), b = clon(a); const antes = clon(a); editar(a, s => { s.tareas = []; }); igual(unir(a, b).tareas.length, 0);
  const u = clon(antes); sellar(a, u, hora += 1000); igual(unir(unir(a, b), u).tareas.length, 1); });
prueba("editar después de borrado en otro lado la conserva", () => { const a = migrar(v8()), b = clon(a); editar(a, s => { s.tareas = []; }); editar(b, s => { s.tareas[0].texto = "sigue"; }); igual(unir(a, b).tareas[0].texto, "sigue"); });
prueba("hábito: une días y respeta desmarcar", () => { const a = migrar(v8()), b = clon(a); editar(a, s => { s.habitos[0].hechos = []; }); editar(b, s => { s.habitos[0].hechos.push("2026-01-07"); }); igual(unir(a, b).habitos[0].hechos, ["2026-01-07"]); });
prueba("un reloj atrasado no pierde la edición", () => { const a = migrar(v8()); editar(a, s => { s.tareas[0].texto = "1"; }); const b = clon(a), x = clon(b); b.tareas[0].texto = "2"; sellar(x, b, 5); igual(unir(a, b).tareas[0].texto, "2"); });
prueba("Pomodoro: el mismo bloque suma una vez, los distintos suman todos", () => { const k = "2026-01-05", con = ids => { const s = migrar(v8()); ids.forEach(i => { s.pomodoro.bloques[i] = {k, min: 25, ts: 5}; s.pomodoro.conteo[k]++; s.pomodoro.minutos[k] += 25; }); return s; };
  const m = unir(con(["x", "y"]), con(["x", "z"])); igual([m.pomodoro.conteo[k], m.pomodoro.minutos[k]], [5, 175]); });
prueba("borrar todo no se deshace al unir", () => { const a = migrar(v8()), b = clon(a), antes = clon(a), n = nuevo(); n.pomodoro.reinicio = hora += 1000; sellar(antes, n, hora); const m = unir(n, b); igual([m.tareas.length, m.habitos.length, m.bandeja.length, Object.keys(m.pomodoro.conteo).length, m.gym.rutinas.length], [0, 0, 0, 0, 0]); });
prueba("importar el mismo respaldo en dos equipos no pisa ediciones", () => { const viejo = ts => { const s = migrar(v8()); sellar(nuevo(), s, ts); delete s.esquema; return s; }; const pc = migrar(viejo(1000)), celu = migrar(viejo(9e11)); sellar(clon(pc), Object.assign(pc, {}), 1); const x = clon(pc); pc.tareas[0].texto = "editada"; sellar(x, pc, 5000); igual(unir(pc, celu).tareas[0].texto, "editada"); });
const reloj = (id, rev, fin) => ({id, rev, modo: "trabajo", total: 1500000, restante: 1500000, fin, corriendo: !!fin, inicio: 1, ciclo: 0, est: null});
prueba("un bloque viejo que se cierra en el celu no frena el de la PC", () => { const pc = migrar(v8()), celu = clon(pc); pc.pomodoro.timer = reloj("nuevo", 5000, 9000); celu.pomodoro.timer = alTerminar(celu.pomodoro.ajustes, reloj("viejo", 1000, 3000)); igual(unir(pc, celu).pomodoro.timer.id, "nuevo"); igual(unir(celu, pc).pomodoro.timer.id, "nuevo"); });
prueba("deshacer un salto vale también en el otro dispositivo", () => { const a = migrar(v8()); a.pomodoro.timer = reloj("x", 1000, 0); const salto = clon(a); salto.pomodoro.timer = reloj("y", 2000, 0); const otro = clon(salto), v = clon(a); revivirPomodoro(salto, v, 3000); igual(unir(otro, v).pomodoro.timer.id, "x"); });
prueba("deshacer «Borrar todo» ya sincronizado recupera todo", () => { const a = migrar(v8()); a.pomodoro.timer = reloj("x", 1000, 0); const n = nuevo(); n.pomodoro.reinicio = hora += 1000; sellar(a, n, hora); const drive = unir(n, a); igual(drive.pomodoro.timer, null); const v = clon(a); hora += 1000; sellar(n, v, hora); revivirPomodoro(n, v, hora);
  const m = unir(drive, v); igual([m.tareas.length, m.habitos.length, m.gym.rutinas.length], [a.tareas.length, a.habitos.length, a.gym.rutinas.length]); igual(m.pomodoro.conteo, a.pomodoro.conteo); igual(m.pomodoro.timer.id, "x"); });
prueba("unir en cualquier orden da lo mismo (300 casos al azar)", () => {
  let semilla = 7; const az = n => (semilla = (semilla * 1103515245 + 12345) % 2147483648) % n;
  const gesto = s => editar(s, d => { const t = d.tareas[az(d.tareas.length || 1)], h = d.habitos[az(d.habitos.length || 1)], k = "2026-01-0" + (1 + az(9));
    [() => nuevaTarea(d, "t" + az(99)), () => t && (t.texto = "e" + az(99)), () => { d.tareas = d.tareas.filter(x => x !== t); }, () => h && (h.hechos = h.hechos.includes(k) ? h.hechos.filter(x => x !== k) : h.hechos.concat(k)),
      () => d.bandeja.push({id: "b" + semilla, texto: "b", creado: hora}), () => { d.bandeja.shift(); }, () => { (d.dias[k] = d.dias[k] || {prioridades: []}).prioridades.push({id: "p" + semilla, texto: "p", hecha: false, tareaId: t ? t.id : ""}); },
      () => { d.pomodoro.ajustes.corto = 1 + az(9); }, () => { d.pomodoro.bloques["q" + semilla] = {k, min: 25, ts: hora}; d.pomodoro.conteo[k] = (d.pomodoro.conteo[k] || 0) + 1; d.pomodoro.minutos[k] = (d.pomodoro.minutos[k] || 0) + 25; }, () => { d.areas.reverse(); }][az(10)](); });
  for (let i = 0; i < 300; i++) { const base = migrar(v8()), [a, b, c] = [clon(base), clon(base), clon(base)]; [a, b, c].forEach(s => { for (let j = az(6); j >= 0; j--) gesto(s); });
    const ab = unir(a, b); ok(canon(ab) === canon(unir(b, a)), "orden, caso " + i); ok(canon(unir(ab, b)) === canon(ab), "repetir, caso " + i); ok(canon(unir(ab, c)) === canon(unir(a, unir(b, c))), "de a tres, caso " + i); } });

const equipo = (D, s) => { const E = {s: migrar(s || nuevo()), m: {}, pend: true, subidas: 0}; const d = crearDrive("t", {pedir: D.fetch, pausa: 1});
  E.editar = f => { editar(E.s, f); E.pend = true; };
  E.sinc = () => ronda(d, {estado: () => E.s, unir: l => l.forEach(r => { E.s = unir(E.s, r); }), visto: () => E.m, pendiente: () => E.pend, vigente() {}, listo: (id, rev, txt) => { E.m = {id, rev}; E.pend = JSON.stringify(E.s) !== txt; }}); return E; };
await pruebaA("Drive: lo cargado en la PC aparece en el celu", async () => { const D = driveFalso(), pc = equipo(D, v8()), celu = equipo(D); await pc.sinc(); await celu.sinc(); igual(celu.s.tareas.length, 1); igual([D.vivos("carpeta").length, D.vivos("datos").length], [1, 1]);
  pc.editar(s => nuevaTarea(s, "desde la PC")); await pc.sinc(); await celu.sinc(); ok(celu.s.tareas.some(t => t.texto === "desde la PC")); });
await pruebaA("Drive: si nada cambió, no baja ni sube", async () => { const D = driveFalso(), pc = equipo(D, v8()); await pc.sinc(); D.llamadas.length = 0; await pc.sinc(); igual(D.llamadas, ["GET /drive/v3/files"]); });
await pruebaA("Drive: ediciones sin conexión en los dos quedan todas, y un borrado no vuelve", async () => { const D = driveFalso(), pc = equipo(D, v8()), celu = equipo(D); await pc.sinc(); await celu.sinc();
  pc.editar(s => { nuevaTarea(s, "pc"); s.bandeja = []; }); celu.editar(s => { nuevaTarea(s, "celu"); s.tareas[0].texto = "editada"; }); await pc.sinc(); await celu.sinc(); await pc.sinc(); ok(canon(pc.s) === canon(celu.s)); igual([pc.s.tareas.length, pc.s.bandeja.length], [3, 0]); });
await pruebaA("Drive: subidas simultáneas terminan iguales y sin pérdidas", async () => { for (let v = 0; v < 15; v++) { const D = driveFalso(), E = [equipo(D, v8()), equipo(D), equipo(D)]; await Promise.all(E.map(e => e.sinc())); E.forEach((e, i) => e.editar(s => nuevaTarea(s, "n" + i))); await Promise.all(E.map(e => e.sinc()));
  for (let i = 0; i < 3; i++) for (const e of E) await e.sinc(); igual(E.map(e => e.s.tareas.length), [4, 4, 4]); ok(E.every(e => canon(e.s) === canon(E[0].s))); igual(D.vivos("datos").length, 1); } });
await pruebaA("Drive: un archivo dañado se aparta y no se pierde", async () => { const D = driveFalso(), pc = equipo(D, v8()); await pc.sinc(); const f = D.vivos("datos")[0]; f.txt = "{roto"; f.rev = "z"; await pc.sinc(); igual([D.vivos("danado").length, D.vivos("datos").length, D.vivos("danado")[0].txt, pc.s.tareas.length], [1, 1, "{roto", 1]); });
await pruebaA("Drive: no pisa datos de una versión más nueva", async () => { const D = driveFalso(), pc = equipo(D, v8()); await pc.sinc(); const f = D.vivos("datos")[0]; f.txt = JSON.stringify(Object.assign(v8(), {version: 9})); f.rev = "z"; let t; try { await pc.sinc(); } catch (e) { t = e.tipo; } igual(t, "version"); ok(f.txt.includes('"version":9')); });
await pruebaA("Drive: acceso vencido, límite de uso y disco lleno", async () => { const D = driveFalso(), pc = equipo(D, v8()), err = (s, r) => new Response(JSON.stringify({error: {errors: [{reason: r}]}}), {status: s}), tipo = async () => { try { await pc.sinc(); return "bien"; } catch (e) { return e.tipo; } };
  D.fallar = () => err(401, "authError"); igual(await tipo(), "vencido"); let n = 0; D.fallar = () => n++ < 2 ? err(429, "rateLimitExceeded") : null; igual(await tipo(), "bien"); pc.editar(s => nuevaTarea(s, "x")); D.fallar = (m) => m === "PATCH" ? err(403, "storageQuotaExceeded") : null; igual(await tipo(), "lleno"); ok(pc.pend); D.fallar = null; igual(await tipo(), "bien"); ok(!pc.pend); });

// ---------- Mi día ----------
const LUN = "2026-01-05", YA = {hoy: LUN, min: 0};
const dia = f => { const s = nuevo(); s.agenda.ajustes = {desde: 540, hasta: 1320}; f && f(s); return s; };
const tar = (s, id, o) => { const t = nuevaTarea(s, id, o); t.id = id; t.creada = s.tareas.length; return t; };
const ev = (ini, fin, o) => Object.assign({id: "e" + ini, texto: "E", ini, fin, ocupa: true}, o);
const h = l => l.map(x => x.tareaId + " " + aHora(x.ini) + "-" + aHora(x.fin)).join(", ");
prueba("organiza por entrega y prioridad, con 15 minutos en el medio", () => { const s = dia(s => { tar(s, "sinfecha", {prioridad: "alta"}); tar(s, "media", {fecha: "2026-01-08"}); tar(s, "alta", {fecha: "2026-01-08", prioridad: "alta", duracion: 60}); tar(s, "vence", {fecha: LUN, prioridad: "baja"}); });
  igual(h(proponer(s, LUN, [], YA).items), "vence 09:00-09:30, alta 09:45-10:45, media 11:00-11:30, sinfecha 11:45-12:15"); });
prueba("no pisa eventos, horarios fijos ni bloques puestos a mano", () => { const s = dia(s => { for (let i = 0; i < 9; i++) tar(s, "t" + i, {duracion: 45}); s.agenda.fijos.push({id: "f", nombre: "Clase", dias: [1], ini: 600, fin: 720}); nuevoBloque(s, {fecha: LUN, ini: 900, fin: 960, texto: "a mano"}); }), e = [ev(780, 840), ev(0, 1440, {ocupa: false, todoElDia: true}), ev(1000, 1010, {ocupa: false})], p = proponer(s, LUN, e, YA);
  ok(p.items.length > 4); p.items.forEach(x => [[600, 720], [780, 840], [900, 960]].forEach(([a, b]) => ok(x.fin + 15 <= a || x.ini >= b + 15, h([x])))); p.items.slice(1).forEach((x, i) => ok(x.ini >= p.items[i].fin + 15)); igual(malPuestos(s, p, e, YA), []); });
prueba("usa como mucho el 70 % de lo libre y dice qué no entra", () => { const s = dia(s => { s.agenda.ajustes = {desde: 540, hasta: 740}; for (let i = 0; i < 6; i++) tar(s, "t" + i); }), p = proponer(s, LUN, [], YA); igual([p.libre, p.tope, p.usado, p.items.length, p.sobran.length], [200, 140, 120, 4, 2]); });
prueba("una tarea larga que no entra no frena a las demás", () => { const s = dia(s => { s.agenda.ajustes = {desde: 540, hasta: 720}; tar(s, "larga", {fecha: LUN, duracion: 170}); tar(s, "corta"); }), p = proponer(s, LUN, [], YA); igual([h(p.items), p.sobran], ["corta 09:00-09:30", ["larga"]]); });
prueba("si el día ya empezó, arranca desde ahora", () => { const s = dia(s => tar(s, "a")); igual(h(proponer(s, LUN, [], {hoy: LUN, min: 782}).items), "a 13:05-13:35"); igual(h(proponer(s, "2026-01-06", [], {hoy: LUN, min: 782}).items), "a 09:00-09:30"); igual(proponer(s, LUN, [], {hoy: LUN, min: 1330}).items, []); });
prueba("reorganizar mueve solo lo pendiente que puso la app", () => { const s = dia(s => { ["hecha", "curso", "atras", "luego", "mano"].forEach(x => tar(s, x)); const b = (id, ini, o) => { nuevoBloque(s, Object.assign({fecha: LUN, ini, fin: ini + 30, texto: id, tareaId: id, origen: "plan"}, o)).id = "b" + id; };
    b("hecha", 540); b("curso", 710); b("atras", 600, {fecha: "2026-01-02"}); b("luego", 1000); b("mano", 780, {origen: "mano"}); s.tareas[0].hecha = true; }), ya = {hoy: LUN, min: 720}, p = proponer(s, LUN, [], ya);
  igual(p.items.map(x => x.tareaId).sort(), ["atras", "luego"]); aplicar(s, p, ya); igual(s.agenda.bloques.length, 5); const de = id => s.agenda.bloques.find(b => b.id === id); igual([de("bhecha").ini, de("bcurso").ini, de("bmano").ini, de("batras").fecha], [540, 710, 780, LUN]);
  const q = clon(s.agenda.bloques); aplicar(s, proponer(s, LUN, [], ya), ya); igual(s.agenda.bloques, q); });
prueba("organizar mañana no toca lo de hoy", () => { const s = dia(s => { tar(s, "hoy"); tar(s, "otra"); nuevoBloque(s, {fecha: LUN, ini: 900, fin: 930, texto: "hoy", tareaId: "hoy", origen: "plan"}); }), p = proponer(s, "2026-01-06", [], YA); igual(h(p.items), "otra 09:00-09:30"); aplicar(s, p, YA); igual(s.agenda.bloques.length, 2); });
prueba("marca lo que quedó encimado a mano", () => { const s = dia(s => { tar(s, "a"); tar(s, "b"); tar(s, "c"); }), p = proponer(s, LUN, [ev(700, 760)], YA); p.items[1].ini = 555; p.items[1].fin = 600; igual(malPuestos(s, p, [ev(700, 760)], YA), [0, 1]); });
prueba("un bloque que pasa la medianoche ocupa el día siguiente", () => { const s = dia(s => { s.agenda.ajustes = {desde: 0, hasta: 600}; tar(s, "a"); nuevoBloque(s, {fecha: LUN, ini: 1400, fin: 1500, texto: "largo"}); }); igual(h(proponer(s, "2026-01-06", [], YA).items), "a 01:15-01:45"); });
prueba("la agenda rara o vieja no rompe nada", () => { const d = migrar({tareas: [], agenda: {ajustes: {desde: 900, hasta: 100}, fijos: [1, {nombre: "x", ini: 5, fin: 2}, {nombre: "ok", ini: 60, fin: 120, dias: [1, 9, "2"]}], bloques: [{fecha: "no", ini: 1, fin: 2}, {fecha: LUN, ini: 1.5, fin: 9}, {fecha: LUN, ini: 1, fin: 9, texto: 5}]}}).agenda; igual([d.ajustes, d.fijos.length, d.fijos[0].dias, d.bloques.length, d.bloques[0].texto], [{desde: 540, hasta: 1320}, 1, [1], 1, "5"]); igual(migrar({agenda: 7}).agenda, nuevo().agenda); });
prueba("dos dispositivos organizan a la vez y no se pierde nada", () => { let a = nuevo(); const b = clon(a); editar(a, s => { nuevoBloque(s, {fecha: LUN, ini: 1, fin: 2, texto: "A"}); }); editar(b, s => { nuevoBloque(s, {fecha: LUN, ini: 3, fin: 4, texto: "B"}); s.agenda.ajustes = {desde: 600, hasta: 700}; }); const m = unir(a, b); igual(canon(m), canon(unir(b, a))); igual([m.agenda.bloques.length, m.agenda.ajustes.desde], [2, 600]);
  editar(a = m, s => { s.agenda.bloques = s.agenda.bloques.filter(x => x.texto !== "B"); }); igual(unir(a, b).agenda.bloques.map(x => x.texto), ["A"]); });

// ---------- Google Calendar ----------
const CORTE = "2026-01-04", meta0 = () => ({vistos: {}, tirados: {}});
const google = (s, b, o) => { const e = Object.assign({id: idEvento(b.id), vivo: true, mod: 1, bloque: b.id, lugar: {fecha: b.fecha, ini: b.ini, fin: b.fin}}, o); return new Map([[e.id, e]]); };
const uno = o => { const s = nuevo(), b = nuevoBloque(s, Object.assign({fecha: LUN, ini: 600, fin: 660, texto: "x"}, o)); b.mod = 100; return {s, b, v: {vistos: {[b.id]: [LUN + "|600|660", "x", false]}, tirados: {}}}; };
const que = r => Object.entries(r).filter(([k, x]) => k !== "vistos" && x.length).map(([k]) => k).join();
prueba("el id del evento es válido para Google y siempre el mismo", () => { ok(/^[a-v0-9]{5,}$/.test(idEvento("mz9ñ-x"))); igual(idEvento("a1"), idEvento("a1")); });
prueba("nuevo se crea, igual no hace nada", () => { const {s, b, v} = uno(); igual(que(conciliar(s, new Map(), meta0(), CORTE)), "crear"); igual(que(conciliar(s, google(s, b), v, CORTE)), ""); });
prueba("movido en Google: se toma. Movido en la app: se manda", () => { let {s, b, v} = uno(); const l = {fecha: LUN, ini: 700, fin: 760}; let r = conciliar(s, google(s, b, {lugar: l}), v, CORTE); igual([que(r), r.tomar[0].ini], ["tomar", 700]);
  const g = google(s, b); b.ini = 540; r = conciliar(s, g, v, CORTE); igual([que(r), r.cambiar[0].que], ["cambiar", {lugar: 1}]); });
prueba("movido en los dos: gana el último", () => { const {s, b, v} = uno(), g = m => google(s, b, {mod: m, lugar: {fecha: LUN, ini: 700, fin: 760}}); const a = g(50), c = g(500); b.ini = 540; igual([que(conciliar(s, a, v, CORTE)), que(conciliar(s, c, v, CORTE))], ["cambiar", "tomar"]); });
prueba("borrado en Google sale de la app; deshacer lo trae de vuelta", () => { const {s, b, v} = uno(), g = google(s, b, {vivo: false, mod: 200}); igual(que(conciliar(s, g, v, CORTE)), "sacar"); igual(que(conciliar(s, g, {vistos: {}, tirados: {[b.id]: 1}}, CORTE)), "cambiar"); igual(que(conciliar(s, g, meta0(), CORTE)), "sacar"); });
prueba("borra en Google solo lo propio que consta borrado", () => { const {s, b} = uno(), g = google(s, b); s.agenda.bloques = []; igual(que(conciliar(s, g, meta0(), CORTE)), ""); s.borrados[b.id] = 5; igual(que(conciliar(s, g, meta0(), CORTE)), "quitar"); g.get(idEvento(b.id)).id = "copiado"; igual(que(conciliar(s, g, meta0(), CORTE)), ""); });
prueba("una respuesta vieja de Google no deshace lo último", () => { const {s, b, v} = uno(); v.vistos[b.id] = [LUN + "|600|660", "x", false, 900]; igual(que(conciliar(s, google(s, b, {mod: 800, lugar: {fecha: LUN, ini: 1, fin: 61}}), v, CORTE)), ""); });
await pruebaA("Calendar: escribe solo en Organizador, sin avisos y sin duplicar", async () => { const C = calendarFalso("u@x.test"), api = crearCalendar("t", {pedir: C.fetch, pausa: 1}), cal = await api.crearCalendario(), b = {id: "b1", fecha: LUN, ini: 1410, fin: 1500, texto: "<b>x</b>", avisar: false};
  ok(await api.crear(cal, b)); igual(await api.crear(cal, b), null); const [e] = await api.eventos(cal, new Date(2026, 0, 1)); igual([e.lugar, e.bloque, e.texto], [{fecha: LUN, ini: 1410, fin: 1500}, "b1", "<b>x</b>"]); igual([...C.org().ev.values()][0].reminders, {useDefault: false, overrides: []});
  await api.cambiar(cal, Object.assign(b, {avisar: true}), {avisar: 1}); igual([...C.org().ev.values()][0].reminders.overrides.length, 1); await api.borrar(cal, idEvento("b1")); await api.borrar(cal, idEvento("b1")); ok(await api.cambiar(cal, b, {lugar: 1})); igual([...C.org().ev.values()][0].status, "confirmed");
  let f = ""; try { await api.crear("u@x.test", b); } catch (x) { f = x.tipo; } igual(f, "vencido"); igual((await api.calendarios()).map(c => [c.propio, c.ver]), [[false, true], [true, true]]); });
prueba("lee eventos raros sin romperse", () => { igual(leerEvento({id: "a", status: "cancelled"}).vivo, false); igual(leerEvento({id: "a", start: {date: LUN}, end: {date: "2026-01-06"}}).lugar, null); ok(!leerEvento({id: "a", transparency: "transparent", start: {dateTime: "2026-01-05T10:00:00Z"}, end: {dateTime: "2026-01-05T11:00:00Z"}}).ocupa); ok(leerEvento({id: "a", attendees: [{self: true, responseStatus: "declined"}]}).rechazado); });

document.getElementById("total").textContent = res.filter(r => r[0]).length + " de " + res.length + " bien";
document.getElementById("lista").replaceChildren(...res.map(([b, n]) => { const li = document.createElement("li"); li.textContent = (b ? "✓ " : "✗ ") + n; return li; }));
