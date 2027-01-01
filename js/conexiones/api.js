// Pedidos a las API de Google: acceso, reintentos y errores con nombre. Lo usan Drive y Calendar.
const esperar = ms => new Promise(r => setTimeout(r, ms));
export function crearApi(token, opciones) {
  const {pedir = (...a) => fetch(...a), pausa = 800} = opciones || {};
  async function api(url, o) {
    for (let intento = 0; ; intento++) {
      let r;
      try { r = await pedir(url, Object.assign({}, o, {headers: Object.assign({Authorization: "Bearer " + token}, (o || {}).headers), signal: AbortSignal.timeout((o || {}).espera || 30000)})); }
      catch (e) { throw {tipo: "red"}; }
      if (r.ok) return r;
      let motivo = ""; try { const j = await r.json(); motivo = ((j.error.errors || [])[0] || {}).reason || j.error.status || ""; } catch (e) {}
      if (r.status === 401) throw {tipo: "vencido"};
      const demora = r.status === 429 || r.status >= 500 || /rateLimitExceeded/i.test(motivo);
      if (demora && intento < 3) { await esperar(pausa * 2 ** intento * (1 + Math.random() / 2)); continue; }
      if (r.status === 404) throw {tipo: "noesta"};
      throw {estado: r.status, tipo: /storageQuota/i.test(motivo) ? "lleno" : demora ? "red" : r.status === 403 && /accessNotConfigured|SERVICE_DISABLED/i.test(motivo) ? "apagada" : r.status === 403 && /insufficient|PERMISSION/i.test(motivo) ? "vencido" : "google", detalle: r.status + " " + motivo};
    }
  }
  return {api, json: async (url, o) => (await api(url, o)).json(),
    conJSON: (metodo, cuerpo) => ({method: metodo, headers: {"Content-Type": "application/json; charset=UTF-8"}, body: JSON.stringify(cuerpo)})};
}
