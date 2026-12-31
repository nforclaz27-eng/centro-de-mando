// Pruebas de la lógica. No leen ni tocan los datos guardados. Los datos de ejemplo son inventados.
import {nuevo, migrar, leerRespaldo, sellar, podar, nuevaTarea} from "../js/datos.js";
import {racha, habitosDel} from "../js/calculos.js";
import {clon, clave} from "../js/util.js";
const res = [];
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

document.getElementById("total").textContent = res.filter(r => r[0]).length + " de " + res.length + " bien";
document.getElementById("lista").replaceChildren(...res.map(([b, n]) => { const li = document.createElement("li"); li.textContent = (b ? "✓ " : "✗ ") + n; return li; }));
