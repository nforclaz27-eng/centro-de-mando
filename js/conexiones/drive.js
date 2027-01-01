// Archivos de la app en el Drive de la persona. Solo ve lo que creó la propia app (permiso drive.file).
import {crearApi} from "./api.js";
const API = "https://www.googleapis.com/drive/v3/", SUBIR = "https://www.googleapis.com/upload/drive/v3/files";
const CARPETA = "Centro de mando", ARCHIVO = "centro-de-mando.json", TIPO_CARPETA = "application/vnd.google-apps.folder";
const marca = v => ({centroDeMando: v});
const CAMPOS = "id,headRevisionId,md5Checksum,createdTime,parents,trashed";
const ordenar = f => ({id: f.id, rev: f.headRevisionId || f.md5Checksum || "", creado: f.createdTime || "", carpeta: (f.parents || [])[0] || ""});

export function crearDrive(token, opciones) {
  const {api, json, conJSON} = crearApi(token, opciones);
  async function listar(que) {
    const q = `appProperties has { key='centroDeMando' and value='${que}' } and trashed = false`, res = []; let pag = "";
    do { const r = await json(API + "files?" + new URLSearchParams(Object.assign({q, orderBy: "createdTime", pageSize: "100", fields: `nextPageToken,files(${CAMPOS})`}, pag ? {pageToken: pag} : {}))); res.push(...(r.files || [])); pag = r.nextPageToken; } while (pag);
    return res.sort((a, b) => (a.createdTime || "") < (b.createdTime || "") ? -1 : (a.createdTime || "") > (b.createdTime || "") ? 1 : a.id < b.id ? -1 : 1);
  }
  // ---------- Fotos de Oraciones ----------
  // Cada carpeta y cada foto lleva anotado el id que tiene en la app: por eso renombrarlas no las duplica.
  const CO = "id,name,createdTime,parents,trashed,appProperties", nodo = f => ({id: f.id, tipo: (f.appProperties || {}).tipo || "", de: (f.appProperties || {}).de || "", nombre: f.name || "", padre: (f.parents || [])[0] || "", tirado: !!f.trashed, creado: f.createdTime || ""});
  const oracion = (tipo, de) => ({centroDeMando: "oracion", tipo, de});
  const deLaApp = async () => (await listar("carpeta"))[0] || await json(API + "files?fields=id", conJSON("POST", {name: CARPETA, mimeType: TIPO_CARPETA, appProperties: marca("carpeta")}));
  const fotos = {
    async listar() { // también lo que está en la papelera: así Deshacer lo puede recuperar
      const res = []; let pag = "";
      do { const r = await json(API + "files?" + new URLSearchParams(Object.assign({q: "appProperties has { key='centroDeMando' and value='oracion' }", pageSize: "1000", fields: `nextPageToken,files(${CO})`}, pag ? {pageToken: pag} : {}))); res.push(...(r.files || [])); pag = r.nextPageToken; } while (pag);
      return res.map(nodo);
    },
    async ver(id) { try { return nodo(await json(API + "files/" + encodeURIComponent(id) + "?fields=" + CO)); } catch (e) { if (e.tipo === "noesta") return null; throw e; } },
    carpetaApp: async () => (await deLaApp()).id,
    async crearCarpeta(tipo, de, nombre, padre) { return nodo(await json(API + "files?fields=" + CO, conJSON("POST", {name: nombre, mimeType: TIPO_CARPETA, parents: [padre], appProperties: oracion(tipo, de)}))); },
    async subir(de, nombre, padre, blob) {
      const corte = "centro" + Math.random().toString(36).slice(2), meta = {name: nombre, mimeType: blob.type || "image/jpeg", parents: [padre], appProperties: oracion("foto", de)};
      const body = new Blob([`--${corte}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${corte}\r\nContent-Type: ${meta.mimeType}\r\n\r\n`, blob, `\r\n--${corte}--`]);
      return nodo(await json(SUBIR + "?uploadType=multipart&fields=" + CO, {method: "POST", headers: {"Content-Type": "multipart/related; boundary=" + corte}, body, espera: 180000}));
    },
    async acomodar(x, nombre, padre) { // nombre, lugar y, si estaba en la papelera, de vuelta
      const q = {fields: CO}; if (x.padre !== padre) { q.addParents = padre; if (x.padre) q.removeParents = x.padre; }
      await api(API + "files/" + encodeURIComponent(x.id) + "?" + new URLSearchParams(q), conJSON("PATCH", Object.assign({name: nombre}, x.tirado ? {trashed: false} : {})));
    },
    async bajar(id) { return (await api(API + "files/" + encodeURIComponent(id) + "?alt=media", {espera: 120000})).blob(); }
  };
  const tirar = async id => { await api(API + "files/" + encodeURIComponent(id) + "?fields=id", conJSON("PATCH", {trashed: true})); }; // a la papelera: se puede recuperar
  fotos.tirar = tirar;
  return {
    fotos, tirar,
    async yo() { const {user} = await json(API + "about?fields=user(permissionId,emailAddress)"); if (!user || !user.permissionId) throw {tipo: "google"}; return {id: user.permissionId, mail: user.emailAddress || ""}; },
    // Todos los archivos de datos, el más viejo primero. «conocido» cubre la demora de Drive en listar algo recién creado.
    async buscar(conocido) {
      const l = await listar("datos");
      if (!l.length && conocido) { try { const f = await json(API + "files/" + encodeURIComponent(conocido) + "?fields=" + CAMPOS); if (!f.trashed) l.push(f); } catch (e) { if (e.tipo !== "noesta") throw e; } }
      return l.map(ordenar);
    },
    async bajar(id) { return (await api(API + "files/" + encodeURIComponent(id) + "?alt=media")).text(); },
    async crear(txt) {
      const c = await deLaApp();
      const corte = "centro" + Math.random().toString(36).slice(2), meta = {name: ARCHIVO, mimeType: "application/json", parents: [c.id], appProperties: marca("datos")};
      const body = `--${corte}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${corte}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${txt}\r\n--${corte}--`;
      return ordenar(await json(SUBIR + "?uploadType=multipart&fields=" + CAMPOS, {method: "POST", headers: {"Content-Type": "multipart/related; boundary=" + corte}, body}));
    },
    async subir(id, txt) { return ordenar(await json(SUBIR + "/" + encodeURIComponent(id) + "?uploadType=media&fields=" + CAMPOS, {method: "PATCH", headers: {"Content-Type": "application/json; charset=UTF-8"}, body: txt})); },
    async apartar(id) { await api(API + "files/" + encodeURIComponent(id) + "?fields=id", conJSON("PATCH", {name: "centro-de-mando (dañado).json", appProperties: marca("danado")})); }
  };
}
