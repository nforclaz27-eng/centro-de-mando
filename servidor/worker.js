// Servidor chico de «Centro de mando» (Cloudflare Workers). Mantiene la conexión con Google y nada más:
// guarda cifrado el permiso de cada dispositivo y entrega accesos de una hora. Tareas, hábitos y mail no pasan por acá.
// En el panel de Cloudflare necesita la base D1 «DB» y dos secretos: GOOGLE_SECRETO y CLAVE. Nunca van en el código.
const GOOGLE_ID = "521005686326-k4mppmeq7cie6e27j7u5rr14i8nqhii3.apps.googleusercontent.com"; // público, no es una clave
const APP = "https://nforclaz27-eng.github.io/centro-de-mando/"; // única dirección que puede usarlo (env.APP_PRUEBA suma otra para probar)
const G = "https://www.googleapis.com/auth/", DRIVE = G + "drive.file";
// Cada conexión pide solo lo suyo. Calendar: leer eventos y escribir nada más que en calendarios creados por la app.
// Suma el de Drive, que la persona ya aceptó, para saber que es la misma cuenta.
const PERMISOS = {drive: [DRIVE], calendar: [DRIVE, G + "calendar.app.created", G + "calendar.events.readonly", G + "calendar.calendarlist.readonly"]};
const AUTORIZAR = "https://accounts.google.com/o/oauth2/v2/auth", TOKEN = "https://oauth2.googleapis.com/token", REVOCAR = "https://oauth2.googleapis.com/revoke";
const QUIEN = "https://www.googleapis.com/drive/v3/about?fields=user(permissionId)";
const MINUTO = 60000, DIA = 86400000;

// ---------- Utilidades ----------
const fallo = (estado, tipo) => ({estado, tipo});
const utf8 = t => new TextEncoder().encode(t);
const aTexto = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const aBytes = t => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const azar = () => aTexto(crypto.getRandomValues(new Uint8Array(32)));
const huella = async t => aTexto(await crypto.subtle.digest("SHA-256", utf8(t)));
const esClave = t => typeof t === "string" && /^[\w-]{43}$/.test(t);

let hechas = null; // {de, claves}: una clave distinta para cada uso, todas salidas de CLAVE
async function claves(env) {
  if (hechas && hechas.de === env.CLAVE) return hechas.claves;
  let base; try { base = aBytes(String(env.CLAVE).trim()); } catch (e) {}
  if (!base || base.length !== 32 || !env.GOOGLE_SECRETO || !env.DB) throw fallo(500, "config");
  const raiz = await crypto.subtle.importKey("raw", base, "HKDF", false, ["deriveKey"]);
  const sacar = (uso, tipo, para) => crypto.subtle.deriveKey({name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: utf8("centro:" + uso)}, raiz, tipo, false, para);
  const aes = {name: "AES-GCM", length: 256}, hmac = {name: "HMAC", hash: "SHA-256", length: 256};
  const k = {permiso: await sacar("permiso", aes, ["encrypt", "decrypt"]), estado: await sacar("estado", aes, ["encrypt", "decrypt"]), marca: await sacar("marca", hmac, ["sign"])};
  hechas = {de: env.CLAVE, claves: k};
  return k;
}
// «atado» liga lo cifrado a su fila: copiado a otra no se puede abrir.
async function cifrar(k, texto, atado) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return aTexto(iv) + "." + aTexto(await crypto.subtle.encrypt({name: "AES-GCM", iv, additionalData: utf8(atado)}, k, utf8(texto)));
}
async function descifrar(k, todo, atado) {
  const [iv, c] = todo.split(".");
  return new TextDecoder().decode(await crypto.subtle.decrypt({name: "AES-GCM", iv: aBytes(iv), additionalData: utf8(atado)}, k, aBytes(c)));
}
const marcar = async (k, t) => aTexto(await crypto.subtle.sign("HMAC", k.marca, utf8(t))); // para no guardar ni cuentas ni direcciones IP

// ---------- Base ----------
let lista = false; // no se comparte la promesa: Cloudflare no deja esperar trabajo de otro pedido
const preparar = async db => { if (lista) return; await db.batch([
  "CREATE TABLE IF NOT EXISTS sesiones (id TEXT PRIMARY KEY, cuenta TEXT NOT NULL, permiso TEXT NOT NULL, creada INTEGER NOT NULL, usada INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS sesiones_cuenta ON sesiones (cuenta)",
  "CREATE TABLE IF NOT EXISTS limites (id TEXT PRIMARY KEY, n INTEGER NOT NULL, hasta INTEGER NOT NULL)"
].map(s => db.prepare(s))); lista = true; };
async function limitar(db, k, quien, max) {
  const ahora = Date.now(), tramo = Math.floor(ahora / (10 * MINUTO)), id = await marcar(k, "limite:" + tramo + ":" + quien);
  const f = await db.prepare("INSERT INTO limites (id, n, hasta) VALUES (?1, 1, ?2) ON CONFLICT (id) DO UPDATE SET n = n + 1 RETURNING n").bind(id, (tramo + 1) * 10 * MINUTO).first();
  if (f.n === 1) await db.prepare("DELETE FROM limites WHERE hasta < ?1").bind(ahora).run();
  if (f.n > max) throw fallo(429, "espera");
}

// ---------- Google ----------
async function google(url, datos) {
  let r; try { r = await fetch(url, {method: "POST", body: new URLSearchParams(datos), signal: AbortSignal.timeout(15000)}); } catch (e) { throw fallo(502, "google"); }
  let j = {}; try { j = await r.json(); } catch (e) {}
  return {ok: r.ok, estado: r.status, j};
}
const pedirToken = (env, datos) => google(TOKEN, Object.assign({client_id: GOOGLE_ID, client_secret: env.GOOGLE_SECRETO.trim()}, datos));
async function revocar(token) {
  const r = await google(REVOCAR, {token});
  if (!r.ok && r.estado !== 400) throw fallo(502, "google"); // 400: ya estaba revocado
}

// ---------- Pedidos ----------
async function sesionDe(c) {
  const t = /^Bearer ([\w-]{43})$/.exec(c.req.headers.get("Authorization") || "");
  if (!t) throw fallo(401, "sesion");
  const id = await huella(t[1]);
  return {id, fila: await c.db.prepare("SELECT cuenta, permiso, usada FROM sesiones WHERE id = ?1").bind(id).first()};
}
const RUTAS = {
  // Arma la dirección de Google. «reto» es la huella de un secreto que queda en el navegador que empezó.
  async "/entrar"(c) {
    if (!esClave(c.datos.reto)) throw fallo(400, "vuelta");
    const con = c.datos.conexion === undefined ? "drive" : c.datos.conexion;
    if (typeof con !== "string" || !Object.hasOwn(PERMISOS, con)) throw fallo(400, "datos");
    const verificador = azar();
    const estado = await cifrar(c.k.estado, JSON.stringify({con, reto: c.datos.reto, app: c.app, verificador, vence: Date.now() + 15 * MINUTO}), "estado");
    return {estado, url: AUTORIZAR + "?" + new URLSearchParams({client_id: GOOGLE_ID, redirect_uri: c.app, response_type: "code", scope: PERMISOS[con].join(" "), access_type: "offline",
      prompt: c.datos.elegir ? "consent select_account" : "consent", state: estado, code_challenge: await huella(verificador), code_challenge_method: "S256"})};
  },
  // Google devolvió un código a la app. Solo sirve con el secreto del navegador que empezó.
  async "/canjear"(c) {
    const {codigo, estado, secreto} = c.datos; let e;
    if (typeof codigo !== "string" || typeof estado !== "string" || !esClave(secreto)) throw fallo(400, "vuelta");
    try { e = JSON.parse(await descifrar(c.k.estado, estado, "estado")); } catch (x) { throw fallo(400, "vuelta"); }
    if (e.vence < Date.now() || e.app !== c.app || e.reto !== await huella(secreto)) throw fallo(400, "vuelta");
    const {ok, j} = await pedirToken(c.env, {grant_type: "authorization_code", code: codigo, redirect_uri: c.app, code_verifier: e.verificador});
    if (!ok) throw j.error === "invalid_grant" ? fallo(400, "vuelta") : j.error === "invalid_client" ? fallo(500, "config") : fallo(502, "google");
    const dados = String(j.scope || "").split(" ");
    if (!PERMISOS[e.con || "drive"].every(p => dados.includes(p))) throw fallo(403, "permiso");
    if (!j.refresh_token || !j.access_token) throw fallo(502, "google");
    let quien; try { quien = (await (await fetch(QUIEN, {headers: {Authorization: "Bearer " + j.access_token}, signal: AbortSignal.timeout(15000)})).json()).user.permissionId; } catch (x) {}
    if (!quien) throw fallo(502, "google");
    const sesion = azar(), id = await huella(sesion), ahora = Date.now();
    await c.db.batch([
      c.db.prepare("INSERT INTO sesiones (id, cuenta, permiso, creada, usada) VALUES (?1, ?2, ?3, ?4, ?4)").bind(id, await marcar(c.k, "cuenta:" + quien), await cifrar(c.k.permiso, j.refresh_token, id), ahora),
      c.db.prepare("DELETE FROM sesiones WHERE usada < ?1").bind(ahora - 200 * DIA) // Google ya las dio de baja a los seis meses
    ]);
    return {sesion, acceso: j.access_token, dura: Number(j.expires_in) || 0};
  },
  // Un acceso nuevo, de alrededor de una hora, para la sesión que lo pide.
  async "/acceso"(c) {
    const {id, fila} = await sesionDe(c);
    if (!fila) throw fallo(401, "sesion");
    await limitar(c.db, c.k, "sesion:" + id, 40);
    let permiso; try { permiso = await descifrar(c.k.permiso, fila.permiso, id); } catch (e) { throw fallo(401, "sesion"); }
    const {ok, j} = await pedirToken(c.env, {grant_type: "refresh_token", refresh_token: permiso});
    if (!ok && j.error === "invalid_grant") { await c.db.prepare("DELETE FROM sesiones WHERE id = ?1").bind(id).run(); throw fallo(401, "sesion"); }
    if (!ok || !j.access_token) throw j.error === "invalid_client" ? fallo(500, "config") : fallo(502, "google");
    const ahora = Date.now();
    if (fila.usada < ahora - DIA) await c.db.prepare("UPDATE sesiones SET usada = ?2 WHERE id = ?1").bind(id, ahora).run();
    return {acceso: j.access_token, dura: Number(j.expires_in) || 0};
  },
  // Google revoca la cuenta entera, no un dispositivo: por eso solo se revoca al cerrar el último o todos.
  async "/cerrar"(c) {
    const {id, fila} = await sesionDe(c), todos = c.datos.todos === true;
    if (!fila) return {};
    const otras = todos ? 0 : (await c.db.prepare("SELECT COUNT(*) AS n FROM sesiones WHERE cuenta = ?1 AND id <> ?2").bind(fila.cuenta, id).first()).n;
    if (!otras) { let permiso = null; try { permiso = await descifrar(c.k.permiso, fila.permiso, id); } catch (e) {} if (permiso) await revocar(permiso); }
    await (todos ? c.db.prepare("DELETE FROM sesiones WHERE cuenta = ?1").bind(fila.cuenta) : c.db.prepare("DELETE FROM sesiones WHERE id = ?1").bind(id)).run();
    return {};
  }
};

export default {
  async fetch(req, env) {
    const origen = req.headers.get("Origin"), app = [APP, env.APP_PRUEBA].find(a => a && new URL(a).origin === origen);
    if (!app) return new Response(null, {status: 403});
    const cab = {"Access-Control-Allow-Origin": origen, "Vary": "Origin", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"};
    if (req.method === "OPTIONS") return new Response(null, {status: 204, headers: Object.assign(cab, {"Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Max-Age": "86400"})});
    const responder = (estado, cuerpo) => new Response(JSON.stringify(cuerpo), {status: estado, headers: Object.assign({"Content-Type": "application/json"}, cab)});
    try {
      const ruta = new URL(req.url).pathname;
      if (!Object.hasOwn(RUTAS, ruta)) throw fallo(404, "ruta");
      if (req.method !== "POST") throw fallo(405, "ruta");
      if (Number(req.headers.get("Content-Length")) > 8000) throw fallo(413, "datos");
      const texto = await req.text(); let datos;
      if (texto.length > 8000) throw fallo(413, "datos");
      try { datos = JSON.parse(texto || "{}"); } catch (e) {}
      if (!datos || typeof datos !== "object") throw fallo(400, "datos");
      const k = await claves(env); await preparar(env.DB);
      const ip = req.headers.get("CF-Connecting-IP") || "", red = ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip;
      await limitar(env.DB, k, (ruta === "/entrar" || ruta === "/canjear" ? "entrar:" : "uso:") + red, ruta === "/entrar" || ruta === "/canjear" ? 60 : 400); // holgado: en una facultad muchos comparten dirección
      return responder(200, await RUTAS[ruta]({req, env, db: env.DB, k, app, datos}));
    } catch (e) { // sin registros: un error nunca escribe permisos ni datos
      return e && e.estado ? responder(e.estado, {error: e.tipo}) : responder(500, {error: "servidor"});
    }
  }
};
