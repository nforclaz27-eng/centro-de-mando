// Google Calendar. Lee los calendarios de la persona y escribe solo en uno propio, «Organizador».
// Google también lo limita: el permiso para escribir alcanza nada más a los calendarios que creó la app.
import {crearApi} from "./api.js";
import {clave} from "../util.js";
import {minutoDe} from "../organizador.js";

const API = "https://www.googleapis.com/calendar/v3/", MARCA = "Creado por Centro de mando";
const enc = encodeURIComponent, dos = n => String(n).padStart(2, "0");
// El id del evento sale del id del bloque: si se crea dos veces, Google rechaza el repetido.
export const idEvento = id => "cdm" + [...new TextEncoder().encode(id)].map(b => b.toString(16).padStart(2, "0")).join("");
const zona = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const cuando = (fecha, min) => { const [y, m, d] = fecha.split("-").map(Number), x = new Date(y, m - 1, d, 0, min); return {dateTime: clave(x) + "T" + dos(x.getHours()) + ":" + dos(x.getMinutes()) + ":00", timeZone: zona(), date: null}; };

// Pasa un evento de Google a algo simple. «lugar»: {fecha, ini, fin} en la hora de este dispositivo, o null si es de todo el día.
export function leerEvento(e) {
  const i = e.start && e.start.dateTime ? new Date(e.start.dateTime) : null, f = e.end && e.end.dateTime ? new Date(e.end.dateTime) : null;
  const yo = (e.attendees || []).find(a => a.self), ini = i && minutoDe(i), dura = i && f ? Math.round((f - i) / 60000) : 0;
  return {id: e.id, vivo: e.status !== "cancelled", mod: Date.parse(e.updated) || 0, bloque: ((e.extendedProperties || {}).private || {}).centroDeMando || "", texto: e.summary || "Ocupado",
    ocupa: e.transparency !== "transparent" && e.eventType !== "workingLocation" && !!i, rechazado: !!yo && yo.responseStatus === "declined",
    desde: i ? i.getTime() : null, hasta: f ? f.getTime() : null, dia: e.start && e.start.date || "", diaFin: e.end && e.end.date || "",
    lugar: i && dura > 0 ? {fecha: clave(i), ini, fin: ini + Math.min(dura, 1440)} : null};
}
export function crearCalendar(token, opciones) {
  const {json, api, conJSON} = crearApi(token, opciones);
  async function todo(url, q, campos) { const r = []; let p = ""; do { const j = await json(url + "?" + new URLSearchParams(Object.assign({fields: "nextPageToken,items(" + campos + ")"}, q, p ? {pageToken: p} : {}))); r.push(...(j.items || [])); p = j.nextPageToken; } while (p); return r; }
  const cuerpo = (b, que) => Object.assign({status: "confirmed"},
    que.lugar && {start: cuando(b.fecha, b.ini), end: cuando(b.fecha, b.fin)}, que.texto && {summary: b.texto},
    que.avisar && {reminders: {useDefault: false, overrides: b.avisar ? [{method: "popup", minutes: 10}] : []}},
    {extendedProperties: {private: {centroDeMando: b.id}}});
  const eventos = cal => API + "calendars/" + enc(cal) + "/events";
  return {
    async calendarios() { return (await todo(API + "users/me/calendarList", {maxResults: "250"}, "id,summary,summaryOverride,description,primary,selected,accessRole"))
      .map(c => ({id: c.id, nombre: c.primary ? "Google Calendar" : c.summaryOverride || c.summary || "", propio: c.accessRole === "owner" && (c.description || "").includes(MARCA), ver: !!(c.selected || c.primary)})); },
    async crearCalendario() { return (await json(API + "calendars", conJSON("POST", {summary: "Organizador", description: MARCA + ". Acá van los bloques que armás en la app.", timeZone: zona()}))).id; },
    // «borrados»: incluye los eliminados, para enterarse de lo que se sacó en Google.
    async eventos(cal, desde, hasta, borrados) { return (await todo(eventos(cal), Object.assign({singleEvents: "true", maxResults: "2500", timeMin: desde.toISOString()}, hasta && {timeMax: hasta.toISOString()}, borrados && {showDeleted: "true"}),
      "id,status,updated,summary,start,end,transparency,eventType,attendees(self,responseStatus),extendedProperties/private")).map(leerEvento); },
    async uno(cal, id) { try { return leerEvento(await json(eventos(cal) + "/" + enc(id))); } catch (e) { if (e.tipo === "noesta") return null; throw e; } },
    // Las dos devuelven cuándo quedó guardado. «crear» da null si ese evento ya existía.
    async crear(cal, b) { const c = cuerpo(b, {lugar: 1, texto: 1, avisar: 1}); delete c.start.date; delete c.end.date;
      try { return Date.parse((await json(eventos(cal), conJSON("POST", Object.assign({id: idEvento(b.id)}, c)))).updated) || 1; } catch (e) { if (e.estado === 409) return null; throw e; } },
    async cambiar(cal, b, que) { return Date.parse((await json(eventos(cal) + "/" + enc(idEvento(b.id)), conJSON("PATCH", cuerpo(b, que)))).updated) || 1; },
    async borrar(cal, id) { try { await api(eventos(cal) + "/" + enc(id), {method: "DELETE"}); } catch (e) { if (e.tipo !== "noesta" && e.estado !== 410) throw e; } }
  };
}
