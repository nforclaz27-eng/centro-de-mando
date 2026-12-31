// Acceso a Google desde el navegador (Google Identity Services, modelo de token). Sin servidor ni client secret.
// Cada conexión pide su propio permiso y guarda su propio acceso, que vence solo en alrededor de una hora.
import {GOOGLE_CLIENT_ID} from "../config.js";
import {leerLS, ponerLS} from "../estado.js";

const LIBRERIA = "https://accounts.google.com/gsi/client"; // Google pide cargarla siempre desde su sitio
const clave = con => "centro-de-mando:acceso:" + con;
let cargando = null, enCurso = null;

export const configurado = () => !!GOOGLE_CLIENT_ID;
export function preparar() {
  if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
  return cargando = cargando || new Promise((ok, mal) => {
    const s = document.createElement("script"), corte = setTimeout(() => fallar(), 15000);
    const fallar = () => { clearTimeout(corte); cargando = null; s.remove(); mal({tipo: "red"}); };
    s.src = LIBRERIA; s.async = true; s.onerror = fallar; s.onload = () => { clearTimeout(corte); ok(); };
    document.head.append(s);
  });
}
// Abre la ventana de Google. Tiene que salir de un toque de la persona; si no, el navegador la bloquea.
export async function pedir({permiso, mail, elegir}) {
  await preparar();
  if (enCurso) enCurso({tipo: "cerrada"});
  return new Promise((ok, mal) => {
    enCurso = mal;
    google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID, scope: permiso, include_granted_scopes: false,
      callback: r => {
        if (r.error) return mal({tipo: r.error === "access_denied" ? "permiso" : "google", detalle: r.error});
        if (!google.accounts.oauth2.hasGrantedAllScopes(r, permiso)) return mal({tipo: "permiso"});
        ok({t: r.access_token, vence: Date.now() + (Number(r.expires_in) - 60) * 1000});
      },
      error_callback: e => mal({tipo: e.type === "popup_failed_to_open" ? "bloqueada" : e.type === "popup_closed" ? "cerrada" : "google", detalle: e.type})
    }).requestAccessToken(Object.assign({prompt: elegir ? "select_account" : ""}, mail && !elegir ? {login_hint: mail} : {}));
  }).finally(() => { enCurso = null; });
}
export const guardarAcceso = (con, acceso, quien) => ponerLS(clave(con), Object.assign({de: quien}, acceso));
export const olvidarAcceso = con => ponerLS(clave(con), null);
export function acceso(con, quien) { const a = leerLS(clave(con)); return a && a.de === quien && a.vence > Date.now() ? a.t : null; }
