// Deja las fotos de Oraciones en Drive igual que en la app: compara lo que hay con lo que tiene que haber y corrige la diferencia.
// Solo manda a la papelera lo que la persona borró (queda anotado en «borrados»). Lo que no conoce no lo toca.
const RAIZ = "Oración", CORTE = {};
const dos = n => String(n).padStart(2, "0");
const limpio = t => t.replace(/[\u0000-\u001f/\\]/g, " ").replace(/\s+/g, " ").trim();
export function nombreArchivo(f) { const d = new Date(f.creada || 0);
  return (limpio(f.titulo) || `Foto ${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())} ${dos(d.getHours())}.${dos(d.getMinutes())}.${dos(d.getSeconds())}`) + ".jpg"; }
const antes = (a, b) => a.tirado - b.tirado || (a.creado < b.creado ? -1 : a.creado > b.creado ? 1 : a.id < b.id ? -1 : 1);

// «local»: {estado(), mapa() -> {raiz, c, f}, anotar(mapa), tengo(id), leer(id), faltaMini(id), ponerMini(id, blob), vigente(), cortar(), avisar()}
// Devuelve true si hay que dar otra vuelta (hizo cambios o se cortó a mitad de camino).
export async function rondaFotos(drive, local) {
  const {oraciones: s, borrados} = local.estado(), M = local.mapa(), lista = await drive.listar(); local.vigente();
  const estan = new Set(lista.map(x => x.id)); // Drive tarda en listar lo recién creado: lo que ya conocemos se busca por su id
  for (const id of [M.raiz, ...Object.values(M.c), ...Object.values(M.f)]) if (id && !estan.has(id)) { const x = await drive.ver(id); if (x) lista.push(x); }
  const grupos = new Map(); lista.forEach(x => { const k = x.tipo + ":" + x.de; grupos.set(k, (grupos.get(k) || []).concat(x)); }); grupos.forEach(g => g.sort(antes));
  const el = (tipo, de) => (grupos.get(tipo + ":" + de) || [])[0];
  let hizo = false, volvio = false;
  const vivos = new Set([...s.carpetas, ...s.fotos].map(x => x.id)), idsDe = tipo => Object.fromEntries([...grupos.values()].map(g => g[0]).filter(x => x.tipo === tipo && (!x.tirado || vivos.has(x.de))).map(x => [x.de, x.id]));
  M.c = idsDe("carpeta"); M.f = idsDe("foto");
  const paso = async fn => { if (local.cortar()) throw CORTE; const r = await fn(); hizo = true; local.vigente(); return r; };
  const mal = (x, nombre, padre) => x.tirado || x.nombre !== nombre || x.padre !== padre;
  const carpeta = async (tipo, de, nombre, padre) => { const x = el(tipo, de); if (!x) return (await paso(() => drive.crearCarpeta(tipo, de, nombre, padre))).id;
    if (mal(x, nombre, padre)) { await paso(() => drive.acomodar(x, nombre, padre)); if (x.tirado) volvio = true; } return x.id; };
  try {
    if (s.carpetas.length || s.fotos.length) {
      M.raiz = await carpeta("raiz", "", RAIZ, await drive.carpetaApp()); local.anotar(M);
      for (const c of s.carpetas) { M.c[c.id] = await carpeta("carpeta", c.id, c.nombre, M.raiz); local.anotar(M); }
      if (volvio) return true; // al recuperar una carpeta vuelven también sus fotos: se mira de nuevo antes de seguir
      const padre = f => M.c[f.carpeta] || M.raiz;
      for (const f of s.fotos) { const x = el("foto", f.id), n = nombreArchivo(f); if (x && mal(x, n, padre(f))) await paso(() => drive.acomodar(x, n, padre(f))); }
      for (const f of s.fotos) if (!el("foto", f.id) && local.tengo(f.id)) {
        const b = await local.leer(f.id); if (!b) continue;
        M.f[f.id] = (await paso(() => drive.subir(f.id, nombreArchivo(f), padre(f), b))).id; local.anotar(M); local.avisar();
      }
    } else { const r = el("raiz", ""); M.raiz = r ? r.id : ""; }
    const repetido = x => (vivos.has(x.de) || x.tipo === "raiz") && el(x.tipo, x.de) !== x; // dos dispositivos lo crearon a la vez
    const tirar = lista.filter(x => !x.tirado && ((borrados[x.de] && !vivos.has(x.de)) || repetido(x)));
    const conTodo = new Set(tirar.filter(x => x.tipo !== "foto").map(x => x.id));
    for (const x of tirar) if (x.tipo !== "foto" || !conTodo.has(x.padre)) await paso(() => drive.tirar(x.id)); // una carpeta se lleva sus fotos
    local.anotar(M);
    for (const f of s.fotos.slice().reverse()) if (M.f[f.id] && local.faltaMini(f.id)) { if (local.cortar()) return true; // en otro dispositivo: baja la foto y se queda con la miniatura
      const b = await drive.bajar(M.f[f.id]); local.vigente(); await local.ponerMini(f.id, b); local.avisar(); }
  } catch (e) { local.anotar(M); if (e === CORTE) return true; throw e; }
  return hizo;
}
