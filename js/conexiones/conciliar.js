// Compara los bloques de la app con los eventos de «Organizador» y decide qué cambiar de cada lado. No hace nada: solo decide.
import {modDe} from "../datos.js";
import {textoDe} from "../organizador.js";
import {idEvento} from "./calendar.js";

export const lugarDe = b => b.fecha + "|" + b.ini + "|" + b.fin;
// Lo último que este dispositivo vio igual en los dos lados. Sirve para saber quién cambió.
export const vistoDe = (s, b) => [lugarDe(b), textoDe(s, b), b.avisar];

// «eventos»: Map id → evento leído, o null si Google dijo que no existe. «m»: {vistos, tirados}. «corte»: primer día que se mira.
export function conciliar(s, eventos, m, corte) {
  const r = {mirar: [], crear: [], cambiar: [], quitar: [], tomar: [], sacar: [], vistos: {}}, propios = new Set();
  for (const b of s.agenda.bloques) {
    const id = idEvento(b.id), e = eventos.get(id), v = m.vistos[b.id], l = vistoDe(s, b); propios.add(b.id);
    if (b.fecha < corte && !e) continue;
    const copia = Object.assign({}, b, {texto: l[1]}), todo = {lugar: 1, texto: 1, avisar: 1};
    if (e === undefined) { (v ? r.mirar : r.crear).push(v ? id : copia); continue; } // puede haberse ido lejos en el calendario
    if (e === null) { r.crear.push(copia); continue; }
    if (v && v[3] && e.mod && e.mod < v[3]) continue; // Google todavía muestra lo de antes de nuestro último cambio
    if (!e.vivo) {
      const tocado = !v || v[0] !== l[0];
      if (m.tirados[b.id] || (tocado && e.mod && modDe(b) > e.mod)) r.cambiar.push({b: copia, que: todo}); else r.sacar.push({id: b.id, era: l[0]});
      continue;
    }
    const alla = e.lugar && lugarDe(e.lugar), que = {}; // sin «lugar» lo pasaron a todo el día: no se toca
    if (v && v[1] !== l[1]) que.texto = 1;
    if (v && v[2] !== l[2]) que.avisar = 1;
    if (alla && alla !== l[0]) {
      const deGoogle = v && v[0] === l[0] ? true : v && v[0] === alla ? false : e.mod > modDe(b);
      if (deGoogle) { r.tomar.push(Object.assign({id: b.id, era: l[0]}, e.lugar)); r.vistos[b.id] = [alla, v ? v[1] : l[1], v ? v[2] : l[2], e.mod]; continue; }
      que.lugar = 1;
    }
    if (Object.keys(que).length) r.cambiar.push({b: copia, que}); else if (!v || v[0] !== l[0]) r.vistos[b.id] = [...l, e.mod];
  }
  // Se borra en Google solo lo que es de la app y consta como borrado acá. Lo que no se conoce puede ser de otro dispositivo.
  for (const e of eventos.values()) if (e && e.vivo && e.bloque && !propios.has(e.bloque) && s.borrados[e.bloque] && e.id === idEvento(e.bloque)) r.quitar.push(e);
  return r;
}
