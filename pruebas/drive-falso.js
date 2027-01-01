// Imita lo que la app usa de la API de Drive, en memoria. Solo para pruebas.
export function driveFalso() {
  const D = {archivos: new Map(), n: 0, llamadas: [], fallar: null, usuario: {permissionId: "u1", emailAddress: "una@ejemplo.test"}};
  const resp = (s, b) => new Response(typeof b === "string" ? b : JSON.stringify(b), {status: s});
  const meta = f => ({id: f.id, headRevisionId: f.rev, createdTime: f.creado, parents: f.parents, trashed: D.tirado(f), name: f.name, appProperties: f.appProperties});
  D.nuevo = (m, txt) => { const id = "f" + ++D.n, f = Object.assign({id, rev: "r" + ++D.n, creado: new Date(1e12 + D.n * 1000).toISOString(), trashed: false, txt}, m); D.archivos.set(id, f); return f; };
  D.tirado = f => !!f && (f.trashed || (f.parents || []).some(p => D.tirado(D.archivos.get(p)))); // lo de adentro de una carpeta tirada también está en la papelera
  D.oracion = () => [...D.archivos.values()].filter(f => (f.appProperties || {}).centroDeMando === "oracion" && !D.tirado(f)).map(f => { const r = []; for (let x = f; x; x = D.archivos.get((x.parents || [])[0])) r.unshift(x.name); return r.join("/"); }).sort();
  D.vivos = que => [...D.archivos.values()].filter(f => !f.trashed && (f.appProperties || {}).centroDeMando === que);
  D.fetch = async (url, o = {}) => {
    const u = new URL(url), m = o.method || "GET", id = decodeURIComponent(u.pathname.split("/files/")[1] || ""); D.llamadas.push(m + " " + u.pathname);
    await new Promise(r => setTimeout(r, Math.random() * 3));
    if (D.fallar) { const f = D.fallar(m, u); if (f) return f; }
    if (u.pathname.endsWith("/about")) return resp(200, {user: D.usuario});
    if (m === "GET" && !id) { const que = /value='(\w+)'/.exec(u.searchParams.get("q"))[1]; const papelera = !u.searchParams.get("q").includes("trashed"); return resp(200, {files: [...D.archivos.values()].filter(f => (f.appProperties || {}).centroDeMando === que && (papelera || !D.tirado(f)) && !(D.lento && D.lento(f))).map(meta)}); }
    if (m === "POST" && u.pathname.startsWith("/upload")) { const corte = /boundary=(.+)/.exec(o.headers["Content-Type"])[1], by = typeof o.body === "string" ? new TextEncoder().encode(o.body) : new Uint8Array(await new Response(o.body).arrayBuffer()), lat = new TextDecoder("x-user-defined").decode(by), cab = lat.indexOf("\r\n\r\n") + 4, seg = lat.indexOf("--" + corte, cab), ini = lat.indexOf("\r\n\r\n", seg) + 4, fin = lat.lastIndexOf("\r\n--" + corte);
      const t = (a, b) => new TextDecoder().decode(by.slice(a, b)), m2 = JSON.parse(t(cab, seg)); return resp(200, meta(D.nuevo(m2, m2.mimeType.startsWith("image/") ? by.slice(ini, fin) : t(ini, fin)))); }
    if (m === "POST") return resp(200, meta(D.nuevo(JSON.parse(o.body))));
    const f = D.archivos.get(id); if (!f) return resp(404, {error: {errors: [{reason: "notFound"}]}});
    if (m === "GET") return u.searchParams.get("alt") ? (typeof f.txt === "string" ? resp(200, f.txt) : new Response(f.txt, {headers: {"Content-Type": f.mimeType}})) : resp(200, meta(f));
    if (u.pathname.startsWith("/upload")) { f.txt = o.body; f.rev = "r" + ++D.n; } else { Object.assign(f, JSON.parse(o.body)); if (u.searchParams.get("addParents")) f.parents = [u.searchParams.get("addParents")]; }
    return resp(200, meta(f));
  };
  return D;
}
