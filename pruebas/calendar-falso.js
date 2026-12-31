// Imita lo que la app usa de la API de Google Calendar, en memoria. Solo para pruebas.
export function calendarFalso(mail) {
  const C = {cals: new Map(), n: 0, llamadas: [], fallar: null, viejo: null}, hora = () => new Date(Date.now()).toISOString();
  const resp = (s, b) => new Response(b === undefined ? null : JSON.stringify(b), {status: s}), mal = (s, r) => resp(s, {error: {errors: [{reason: r}]}});
  C.cal = (id, o) => { const c = Object.assign({id, summary: id, selected: true, accessRole: "owner", app: false, ev: new Map()}, o); C.cals.set(id, c); return c; };
  C.ev = (cal, id, a, b, o) => { const e = Object.assign({id, status: "confirmed", summary: id, updated: hora(), start: a.length > 10 ? {dateTime: new Date(a).toISOString()} : {date: a}, end: b.length > 10 ? {dateTime: new Date(b).toISOString()} : {date: b}}, o); C.cals.get(cal).ev.set(id, e); return e; };
  C.cal(mail, {primary: true, summary: mail});
  C.org = () => [...C.cals.values()].find(c => c.app);
  C.fetch = async (url, o = {}) => {
    const u = new URL(url), m = o.method || "GET", p = u.pathname.split("/calendar/v3/")[1].split("/").map(decodeURIComponent), q = u.searchParams, cuerpo = o.body ? JSON.parse(o.body) : {}; C.llamadas.push(m + " " + p.join("/"));
    await new Promise(r => setTimeout(r, Math.random() * 3));
    if (C.fallar) { const f = C.fallar(m, p); if (f) return f; }
    if (p[0] === "users") return resp(200, {items: [...C.cals.values()].map(({ev, app, ...c}) => c)});
    if (p.length === 1 && m === "POST") return resp(200, {id: C.cal("org" + ++C.n + "@group", Object.assign(cuerpo, {app: true})).id});
    const c = C.cals.get(p[1]); if (!c) return mal(404, "notFound");
    if (m !== "GET" && !c.app) return mal(403, "insufficientPermissions"); // como Google: solo en calendarios creados por la app
    if (p.length === 3 && m === "GET") { const a = Date.parse(q.get("timeMin")), b = q.get("timeMax") ? Date.parse(q.get("timeMax")) : Infinity;
      return resp(200, {items: [...c.ev.values()].filter(e => (e.status !== "cancelled" || q.get("showDeleted") === "true") && Date.parse(e.end.dateTime || e.end.date) > a && Date.parse(e.start.dateTime || e.start.date) < b)}); }
    if (m === "POST") { if (!/^[a-v0-9]{5,1024}$/.test(cuerpo.id)) return mal(400, "invalid"); if (c.ev.has(cuerpo.id)) return mal(409, "duplicate"); const e = Object.assign({}, cuerpo, {updated: hora()}); c.ev.set(e.id, e); return resp(200, e); }
    const e = c.ev.get(p[3]); if (!e) return mal(404, "notFound");
    if (m === "GET") return resp(200, e);
    if (m === "DELETE") { if (e.status === "cancelled") return mal(410, "deleted"); e.status = "cancelled"; e.updated = hora(); return resp(204); }
    if (cuerpo.start && Number.isNaN(Date.parse(cuerpo.start.dateTime))) return mal(400, "invalid");
    Object.assign(e, cuerpo, {updated: hora()}); return resp(200, e);
  };
  return C;
}
