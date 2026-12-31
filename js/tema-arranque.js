// Pone el tema elegido antes de dibujar la página. Las letras especiales se piden solo si el tema las usa.
window.letrasTema = t => {
  const L = {rosa: "Dancing+Script:wght@700&family=Playfair+Display:wght@600;700&family=Quicksand:wght@500;600;700",
    monte: "Barlow:wght@400;500;600;700&family=Zilla+Slab:wght@600;700"}[t];
  if (!L || document.getElementById("letras-" + t)) return;
  const l = document.createElement("link"); l.id = "letras-" + t; l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?family=" + L + "&display=swap"; document.head.append(l);
};
try {
  const t = JSON.parse(localStorage.getItem("cmr-tema") || "{}").tema;
  if (["claro", "rosa", "monte"].includes(t)) { document.documentElement.dataset.tema = t; window.letrasTema(t); }
} catch (e) {}
