// Conexiones externas. Cada una es independiente, opcional y pide solo su permiso.
// Para sumar Calendar: un módulo propio al lado de drive.js, con su permiso, y marcarla disponible acá.
import {configurado} from "./google.js";
export const CONEXIONES = [
  {id: "drive", nombre: "Google Drive", detalle: "Tus datos, iguales en todos tus dispositivos.", disponible: configurado()},
  {id: "calendar", nombre: "Google Calendar", detalle: "Para organizar el día según tus horarios.", disponible: false}
];
