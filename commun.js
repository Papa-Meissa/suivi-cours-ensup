// Outils partagés par programmation.html et etudiant.html (index.html garde les siens).
const CONFIG = { url: "https://elwmavmjbawzfeahygxg.supabase.co", cle: "sb_publishable_lmTlhXHglLjCUr70lJCeFA_eoU1xRde" };   // clé publique

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const jour = i => new Date(i + "T12:00:00");
const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const plus = (i, n) => { const d = jour(i); d.setDate(d.getDate() + n); return iso(d); };
const ecart = (a, b) => Math.round((jour(b) - jour(a)) / 864e5);        // jours de a vers b
const auj = () => iso(new Date());
const lundi = i => plus(i, -((jour(i).getDay() + 6) % 7));
const fmt = (i, o) => jour(i).toLocaleDateString("fr-FR", o);
const dateL = i => fmt(i, { weekday: "long", day: "numeric", month: "long" });
const dateC = i => fmt(i, { weekday: "short", day: "numeric", month: "short" });
const nb = x => x.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
const s = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;
const estDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(jour(v)) && iso(jour(v)) === v;

// Classes : « GROUPE A-C » regroupe A, B et C ; « GROUPE A,B » regroupe A et B ; « VAGUE 2 » reste entière.
function atomes(groupe) {
  const g = String(groupe || "").trim().toUpperCase(), m = g.match(/^GROUPES?\s+([A-Z](?:\s*[-,]\s*[A-Z])*)$/);
  if (!m) return g ? [g] : [];
  const r = [];
  for (const p of m[1].replace(/\s/g, "").split(",")) {
    const b = p.split("-"), de = b[0].charCodeAt(0), a = b[b.length - 1].charCodeAt(0);
    for (let c = de; c <= Math.max(de, a); c++) r.push("GROUPE " + String.fromCharCode(c));
  }
  return [...new Set(r)];
}
// « TL-CI » ou « TL - CI, MAN » : une filière par sigle. Vide ou TC (tronc commun) : toute la classe.
const filieres = f => [...new Set(String(f || "").toUpperCase().split(/[,\-\/]/).map(x => x.trim()).filter(x => x && x !== "TC"))];
const croise = (a, b) => a.some(x => b.includes(x));
// le cours (groupe, filieres) concerne-t-il cette classe ?
const concerne = (x, c) => (!c.groupe || atomes(x.groupe).includes(c.groupe)) && (!c.filiere || !filieres(x.filieres).length || filieres(x.filieres).includes(c.filiere));
