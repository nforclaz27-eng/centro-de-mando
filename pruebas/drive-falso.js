// Imita lo que la app usa de la API de Drive, en memoria. Solo para pruebas.
export function driveFalso() {
  const D = {archivos: new Map(), n: 0, llamadas: [], fallar: null, usuario: {permissionId: "u1", emailAddress: "una@ejemplo.test"}};
  const resp = (s, b) => new Response(typeof b === "string" ? b : JSON.stringify(b), {status: s});
  const meta = f => ({id: f.id, headRevisionId: f.rev, createdTime: f.creado, parents: f.parents, trashed: f.trashed, name: f.name});
  D.nuevo = (m, txt) => { const id = "f" + ++D.n, f = Object.assign({id, rev: "r" + ++D.n, creado: new Date(1e12 + D.n * 1000).toISOString(), trashed: false, txt}, m); D.archivos.set(id, f); return f; };
  D.vivos = que => [...D.archivos.values()].filter(f => !f.trashed && (f.appProperties || {}).centroDeMando === que);
  D.fetch = async (url, o = {}) => {
    const u = new URL(url), m = o.method || "GET", id = decodeURIComponent(u.pathname.split("/files/")[1] || ""); D.llamadas.push(m + " " + u.pathname);
    await new Promise(r => setTimeout(r, Math.random() * 3));
    if (D.fallar) { const f = D.fallar(m, u); if (f) return f; }
    if (u.pathname.endsWith("/about")) return resp(200, {user: D.usuario});
    if (m === "GET" && !id) { const que = /value='(\w+)'/.exec(u.searchParams.get("q"))[1]; return resp(200, {files: D.vivos(que).map(meta)}); }
    if (m === "POST" && u.pathname.startsWith("/upload")) { const corte = /boundary=(.+)/.exec(o.headers["Content-Type"])[1], p = o.body.split("--" + corte).slice(1, 3).map(x => x.slice(x.indexOf("\r\n\r\n") + 4, -2)); return resp(200, meta(D.nuevo(JSON.parse(p[0]), p[1]))); }
    if (m === "POST") return resp(200, meta(D.nuevo(JSON.parse(o.body))));
    const f = D.archivos.get(id); if (!f) return resp(404, {error: {errors: [{reason: "notFound"}]}});
    if (m === "GET") return u.searchParams.get("alt") ? resp(200, f.txt) : resp(200, meta(f));
    if (u.pathname.startsWith("/upload")) { f.txt = o.body; f.rev = "r" + ++D.n; } else Object.assign(f, JSON.parse(o.body));
    return resp(200, meta(f));
  };
  return D;
}
