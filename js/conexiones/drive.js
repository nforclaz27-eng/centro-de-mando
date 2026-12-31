// Archivos de la app en el Drive de la persona. Solo ve lo que creó la propia app (permiso drive.file).
export const PERMISO = "https://www.googleapis.com/auth/drive.file";
const API = "https://www.googleapis.com/drive/v3/", SUBIR = "https://www.googleapis.com/upload/drive/v3/files";
const CARPETA = "Centro de mando", ARCHIVO = "centro-de-mando.json", TIPO_CARPETA = "application/vnd.google-apps.folder";
const marca = v => ({centroDeMando: v});
const CAMPOS = "id,headRevisionId,md5Checksum,createdTime,parents,trashed";
const ordenar = f => ({id: f.id, rev: f.headRevisionId || f.md5Checksum || "", creado: f.createdTime || "", carpeta: (f.parents || [])[0] || ""});
const esperar = ms => new Promise(r => setTimeout(r, ms));

export function crearDrive(token, opciones) {
  const {pedir = (...a) => fetch(...a), pausa = 800} = opciones || {};
  async function api(url, o) {
    for (let intento = 0; ; intento++) {
      let r;
      try { r = await pedir(url, Object.assign({}, o, {headers: Object.assign({Authorization: "Bearer " + token}, (o || {}).headers), signal: AbortSignal.timeout(30000)})); }
      catch (e) { throw {tipo: "red"}; }
      if (r.ok) return r;
      let motivo = ""; try { const j = await r.json(); motivo = ((j.error.errors || [])[0] || {}).reason || j.error.status || ""; } catch (e) {}
      if (r.status === 401) throw {tipo: "vencido"};
      const demora = r.status === 429 || r.status >= 500 || /rateLimitExceeded/i.test(motivo);
      if (demora && intento < 3) { await esperar(pausa * 2 ** intento * (1 + Math.random() / 2)); continue; }
      if (r.status === 404) throw {tipo: "noesta"};
      throw {tipo: /storageQuota/i.test(motivo) ? "lleno" : demora ? "red" : r.status === 403 && /insufficient|PERMISSION/i.test(motivo) ? "vencido" : "google", detalle: r.status + " " + motivo};
    }
  }
  const json = async (url, o) => (await api(url, o)).json();
  const conJSON = (metodo, cuerpo) => ({method: metodo, headers: {"Content-Type": "application/json; charset=UTF-8"}, body: JSON.stringify(cuerpo)});
  async function listar(que) {
    const q = `appProperties has { key='centroDeMando' and value='${que}' } and trashed = false`, res = []; let pag = "";
    do { const r = await json(API + "files?" + new URLSearchParams(Object.assign({q, orderBy: "createdTime", pageSize: "100", fields: `nextPageToken,files(${CAMPOS})`}, pag ? {pageToken: pag} : {}))); res.push(...(r.files || [])); pag = r.nextPageToken; } while (pag);
    return res.sort((a, b) => (a.createdTime || "") < (b.createdTime || "") ? -1 : (a.createdTime || "") > (b.createdTime || "") ? 1 : a.id < b.id ? -1 : 1);
  }
  return {
    async yo() { const {user} = await json(API + "about?fields=user(permissionId,emailAddress)"); if (!user || !user.permissionId) throw {tipo: "google"}; return {id: user.permissionId, mail: user.emailAddress || ""}; },
    // Todos los archivos de datos, el más viejo primero. «conocido» cubre la demora de Drive en listar algo recién creado.
    async buscar(conocido) {
      const l = await listar("datos");
      if (!l.length && conocido) { try { const f = await json(API + "files/" + encodeURIComponent(conocido) + "?fields=" + CAMPOS); if (!f.trashed) l.push(f); } catch (e) { if (e.tipo !== "noesta") throw e; } }
      return l.map(ordenar);
    },
    async bajar(id) { return (await api(API + "files/" + encodeURIComponent(id) + "?alt=media")).text(); },
    async crear(txt) {
      const c = (await listar("carpeta"))[0] || await json(API + "files?fields=id", conJSON("POST", {name: CARPETA, mimeType: TIPO_CARPETA, appProperties: marca("carpeta")}));
      const corte = "centro" + Math.random().toString(36).slice(2), meta = {name: ARCHIVO, mimeType: "application/json", parents: [c.id], appProperties: marca("datos")};
      const body = `--${corte}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${corte}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${txt}\r\n--${corte}--`;
      return ordenar(await json(SUBIR + "?uploadType=multipart&fields=" + CAMPOS, {method: "POST", headers: {"Content-Type": "multipart/related; boundary=" + corte}, body}));
    },
    async subir(id, txt) { return ordenar(await json(SUBIR + "/" + encodeURIComponent(id) + "?uploadType=media&fields=" + CAMPOS, {method: "PATCH", headers: {"Content-Type": "application/json; charset=UTF-8"}, body: txt})); },
    async tirar(id) { await api(API + "files/" + encodeURIComponent(id) + "?fields=id", conJSON("PATCH", {trashed: true})); }, // a la papelera: se puede recuperar
    async apartar(id) { await api(API + "files/" + encodeURIComponent(id) + "?fields=id", conJSON("PATCH", {name: "centro-de-mando (dañado).json", appProperties: marca("danado")})); }
  };
}
