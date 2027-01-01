// Una vuelta de sincronización: mirar qué hay en Drive, unir y subir. No sabe nada de pantallas.
import {leerJSON, migrar, VERSION, ESQUEMA} from "../datos.js";
import {canon} from "../unir.js";
import {esObj} from "../util.js";

// «local»: {estado(), unir(remotos), visto() -> {id, rev}, pendiente(), vigente(), listo(id, rev, txt)}
export async function ronda(drive, local) {
  const visto = local.visto() || {}, archivos = await drive.buscar(visto.id);
  local.vigente();
  const uno = archivos.length === 1 && archivos[0].id === visto.id && archivos[0].rev && archivos[0].rev === visto.rev;
  if (uno && !local.pendiente()) return;
  const buenos = [];
  if (!uno) for (const a of archivos) {
    let d = null; const txt = await drive.bajar(a.id);
    try { d = leerJSON(txt); } catch (e) {}
    if (!esObj(d) || !Array.isArray(d.tareas)) { await drive.apartar(a.id); continue; } // ilegible: se aparta, no se pisa
    if ((Number(d.version) || 1) > VERSION || (Number(d.esquema) || 1) > ESQUEMA) throw {tipo: "version"};
    buenos.push({a, datos: migrar(d)});
  }
  local.vigente();
  if (buenos.length) local.unir(buenos.map(b => b.datos));
  const txt = JSON.stringify(local.estado()), principal = uno ? archivos[0] : buenos.length ? buenos[0].a : null; // desde acá se sube exactamente esto
  let r = principal;
  if (!principal) r = await drive.crear(txt);
  else if (uno || buenos.length > 1 || canon(buenos[0].datos) !== canon(local.estado())) r = await drive.subir(principal.id, txt);
  for (const b of buenos.slice(1)) await drive.tirar(b.a.id); // lo repetido ya quedó unido en el principal
  local.vigente();
  local.listo(principal ? principal.id : r.id, r.rev, txt);
}
