// Tema y fondo. Vive aparte de los datos: "cmr-tema" en localStorage y las imágenes en IndexedDB "centro-fondos".
import {$} from "./util.js";
const raiz = document.documentElement;
const TEMAS = {
  bento:{n:"Bento oscuro", d:"El de siempre", barra:"#0E1013", velo:55, m:["#0E1013","5px","#2b2716","#1a3150","#17402d","#552525"]},
  claro:{n:"Bento claro", d:"Sobrio, de día", barra:"#F1F2F4", velo:45, m:["#F1F2F4","5px","#fff","#C9E0F7","#C6EAD2","#F8D0CD"]},
  rosa:{n:"Rosa vintage", d:"Pasteles y flores", barra:"#FFF7F6", velo:25, m:["#F0C3CD","9px","#FFF2C9","#D3E6FC","#D2F1DC","#FFCFDB"]},
  monte:{n:"Monte", d:"Acuarela y lona", barra:"#1C2717", velo:35, m:["#5F7D4C","4px","#453E20","#2A485E","#294D2E","#64291F"]}};
const MAX = 60, LADO = 1920;
let cfg = {}; try { cfg = JSON.parse(localStorage.getItem("cmr-tema") || "{}") || {}; } catch(e){}
if (!TEMAS[cfg.tema]) cfg.tema = "bento";
if (!cfg.fondos || typeof cfg.fondos !== "object") cfg.fondos = {};
const fondo = () => cfg.fondos[cfg.tema] || (cfg.fondos[cfg.tema] = {modo:"orig", id:"", cada:"dia", velo:TEMAS[cfg.tema].velo});
const guardar = () => { try { localStorage.setItem("cmr-tema", JSON.stringify(cfg)); } catch(e){} };
let fotos = [], url = "", urlId = "", borrada = null, listo = false, sorteada = {};

// ---------- imágenes guardadas en el dispositivo ----------
let base = null;
const abrir = () => base || (base = new Promise((ok, no) => { const r = indexedDB.open("centro-fondos", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("img", {keyPath:"id"}); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error("bloqueada")); }));
const pedir = async (modo, f) => { const b = await abrir(); return new Promise((ok, no) => { const t = b.transaction("img", modo), r = f(t.objectStore("img")); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); };
const mias = () => fotos.filter(f => f.tema === cfg.tema);
const orden = () => fotos.sort((a, b) => a.creado - b.creado || (a.id < b.id ? -1 : 1));

function tocaHoy(){
  const F = fondo(), L = mias(); if (F.modo === "orig" || !L.length) return null;
  if (F.modo === "una") return L.find(f => f.id === F.id) || L[0];
  if (F.cada === "abrir") {
    let f = L.find(x => x.id === sorteada[cfg.tema]);
    if (!f) { const otras = L.filter(x => x.id !== F.ultima), de = otras.length ? otras : L; f = de[Math.floor(Math.random() * de.length)]; sorteada[cfg.tema] = f.id; F.ultima = f.id; guardar(); }
    return f;
  }
  const h = new Date(); return L[Math.floor(Date.UTC(h.getFullYear(), h.getMonth(), h.getDate()) / 864e5) % L.length];
}
function aplicar(){
  const T = TEMAS[cfg.tema], F = fondo();
  if (cfg.tema === "bento") delete raiz.dataset.tema; else raiz.dataset.tema = cfg.tema;
  window.letrasTema(cfg.tema);
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = T.barra;
  const f = tocaHoy();
  if (f) { if (urlId !== f.id) { if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(f.blob); urlId = f.id; }
    raiz.style.setProperty("--foto", 'url("' + url + '")'); raiz.style.setProperty("--velo", F.velo); raiz.dataset.foto = "1"; }
  else { delete raiz.dataset.foto; raiz.style.removeProperty("--foto"); }
}
function pintar(){
  const F = fondo(), L = mias(), f = tocaHoy();
  $("tm-lista").replaceChildren(...Object.entries(TEMAS).map(([k, t]) => {
    const m = document.createElement("span"); m.className = "tm"; m.style.setProperty("--tm", t.m[0]); m.style.setProperty("--tr", t.m[1]);
    t.m.slice(2).forEach(c => { const x = document.createElement("i"); x.style.background = c; m.append(x); });
    const n = document.createElement("span"), d = document.createElement("small"); d.textContent = t.d; n.append(t.n, d);
    const b = document.createElement("button"); b.type = "button"; b.dataset.temaK = k; b.setAttribute("aria-pressed", k === cfg.tema); b.append(m, n); return b; }));
  $("tm-ft").textContent = "Fondo de " + TEMAS[cfg.tema].n;
  $("tm-ay").textContent = F.modo !== "orig" && listo && !L.length ? "Agregá al menos una imagen. Mientras tanto se ve el fondo original." : "Cada tema tiene sus propias imágenes. Se guarda una copia en este dispositivo.";
  document.querySelectorAll("[data-fondo-m]").forEach(b => b.setAttribute("aria-pressed", b.dataset.fondoM === F.modo));
  document.querySelectorAll("[data-fondo-c]").forEach(b => b.setAttribute("aria-pressed", b.dataset.fondoC === F.cada));
  $("tm-cada").hidden = F.modo !== "rotar"; $("tm-velo-l").hidden = !f; $("tm-velo").value = F.velo; $("tm-des").hidden = !borrada;
  $("tm-gal").replaceChildren(...L.map((x, i) => {
    const v = document.createElement("button"); v.type = "button"; v.className = "ver"; v.dataset.fotoId = x.id; v.setAttribute("aria-pressed", !!f && x.id === f.id); v.setAttribute("aria-label", "Usar la imagen " + (i + 1)); v.style.backgroundImage = `url("${x.mini}")`;
    const q = document.createElement("button"); q.type = "button"; q.className = "sacar"; q.dataset.fotoX = x.id; q.setAttribute("aria-label", "Quitar la imagen " + (i + 1));
    const NS = "http://www.w3.org/2000/svg", g = document.createElementNS(NS, "svg"), u = document.createElementNS(NS, "use"); g.setAttribute("class", "i"); g.setAttribute("aria-hidden", "true"); u.setAttribute("href", "#i-x"); g.append(u);
    const p = document.createElement("span"); p.append(g); q.append(p);
    const c = document.createElement("div"); c.append(v, q); return c; }));
}
const todo = () => { aplicar(); pintar(); };
function decir(t, mal){ const m = $("tm-msg"); m.textContent = t; m.hidden = !t; m.className = "salida" + (mal ? " mal" : ""); }

const lienzo = (bm, lado) => { const k = Math.min(1, lado / Math.max(bm.width, bm.height)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(bm.width * k)); c.height = Math.max(1, Math.round(bm.height * k)); const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(bm, 0, 0, c.width, c.height); return c; };
async function agregar(lista){
  const tema = cfg.tema, L = [...lista].filter(f => /^image\//.test(f.type)); if (!L.length) { decir("Ahí no encontré imágenes.", true); return; }
  const ya = new Set(mias().map(f => f.clave)); let ok = 0, mal = 0, rep = 0, lleno = 0, sinLugar = false; const nuevas = [];
  borrada = null;
  for (const f of L) {
    const clave = f.name + "|" + f.size + "|" + f.lastModified;
    if (ya.has(clave)) { rep++; continue; }
    if (ya.size >= MAX) { lleno++; continue; }
    decir("Guardando " + (ok + mal + 1) + " de " + (L.length - rep) + "…");
    let r;
    try { const bm = await createImageBitmap(f), blob = await new Promise(s => lienzo(bm, LADO).toBlob(s, "image/jpeg", .82)); if (!blob) throw 0;
      r = {id:Date.now().toString(36) + Math.random().toString(36).slice(2, 8), tema, clave, creado:Date.now() + ok / 1000, blob, mini:lienzo(bm, 220).toDataURL("image/jpeg", .7)}; if (bm.close) bm.close(); }
    catch(e){ mal++; continue; }
    try { await pedir("readwrite", s => s.put(r)); } catch(e){ sinLugar = true; break; }
    fotos.push(r); nuevas.push(r); ya.add(clave); ok++;
  }
  orden();
  if (ok && tema === cfg.tema) { const F = fondo(); if (F.modo === "orig") F.modo = mias().length > 1 ? "rotar" : "una"; if (F.modo === "una") F.id = nuevas[0].id; guardar(); }
  todo();
  const p = []; if (ok) p.push(ok === 1 ? "Agregué 1 imagen." : "Agregué " + ok + " imágenes.");
  if (rep) p.push(rep === 1 ? "1 ya estaba." : rep + " ya estaban."); if (mal) p.push(mal === 1 ? "1 no se pudo abrir (probá con JPG o PNG)." : mal + " no se pudieron abrir (probá con JPG o PNG).");
  if (lleno) p.push("El máximo es " + MAX + " por tema: quedaron afuera " + lleno + "."); if (sinLugar) p.push("El navegador no me dejó guardar más imágenes.");
  decir(p.join(" "), !ok && !rep);
}
["tm-img", "tm-dir"].forEach(i => $(i).addEventListener("change", async e => { const l = [...e.target.files]; e.target.value = ""; if (l.length) await agregar(l); }));

$("a-tema").addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  if (d.temaK) { cfg.tema = d.temaK; borrada = null; decir(""); guardar(); todo(); const x = document.querySelector(`[data-tema-k="${d.temaK}"]`); if (x) x.focus({preventScroll:true}); }
  else if (d.fondoM) { fondo().modo = d.fondoM; guardar(); todo(); }
  else if (d.fondoC) { fondo().cada = d.fondoC; guardar(); todo(); }
  else if (d.fotoId) { const F = fondo(); F.modo = "una"; F.id = d.fotoId; guardar(); todo(); }
  else if (d.fotoX) { const f = fotos.find(x => x.id === d.fotoX); if (!f) return;
    try { await pedir("readwrite", s => s.delete(f.id)); } catch(x){ decir("No pude quitarla. Probá de nuevo.", true); return; }
    fotos = fotos.filter(x => x !== f); borrada = f; decir("Quité la imagen de la app. Tu archivo original sigue donde estaba."); todo(); }
  else if (b.id === "tm-des" && borrada) { const f = borrada; try { await pedir("readwrite", s => s.put(f)); borrada = null; fotos.push(f); orden(); decir(""); todo(); } catch(x){ decir("No pude recuperarla.", true); } }
});
$("tm-velo").addEventListener("input", e => { fondo().velo = Number(e.target.value); raiz.style.setProperty("--velo", fondo().velo); });
$("tm-velo").addEventListener("change", guardar);
// al otro día cambia sola, aunque la app quede abierta
let dia = new Date().toDateString(); const revisar = () => { const h = new Date().toDateString(); if (h !== dia) { dia = h; todo(); } };
setInterval(revisar, 60000); document.addEventListener("visibilitychange", revisar);

todo();
pedir("readonly", s => s.getAll()).then(l => { fotos = l || []; orden(); }).catch(() => { decir("Este navegador no permite guardar imágenes acá. Los temas funcionan igual.", true); }).finally(() => { listo = true; todo(); });
