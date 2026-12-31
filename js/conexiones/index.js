// Conexiones externas. Cada una es independiente, opcional y pide solo su permiso.
import {configurado} from "./google.js";
export const CONEXIONES = [
  {id: "drive", nombre: "Google Drive", detalle: "Tus datos, iguales en todos tus dispositivos.", disponible: configurado()},
  {id: "calendar", nombre: "Google Calendar", detalle: "Tus eventos cuentan al organizar el día.", disponible: configurado()}
];
