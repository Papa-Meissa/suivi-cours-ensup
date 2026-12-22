// Disponibilités des professeurs : grille partagée par index.html (lien du professeur) et programmation.html.
// Une plage : { j: 0 pour lundi à 6 pour dimanche, d: "08:00", f: "11:00" }.
const DISPO_JOURS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const DISPO_HEURES = [["08:00", "11:00"], ["11:00", "14:00"], ["14:00", "17:00"], ["17:00", "20:00"]];
const hCourt = h => +h.slice(0, 2) + " h" + (h.slice(3) === "00" ? "" : " " + h.slice(3));

// plages qui se touchent réunies, triées
function fusion(plages) {
  const r = [];
  for (const p of [...(plages || [])].sort((a, b) => a.j - b.j || a.d.localeCompare(b.d))) { const q = r.at(-1); if (q && q.j === p.j && p.d <= q.f) { if (p.f > q.f) q.f = p.f; } else r.push({ j: +p.j, d: p.d, f: p.f }); }
  return r;
}
const couvre = (plages, j, d, f) => fusion(plages).some(p => p.j === j && p.d <= d && p.f >= f);
const texteDispo = plages => DISPO_JOURS.map((n, j) => { const l = fusion(plages).filter(p => p.j === j); return l.length ? `${n} ${l.map(p => `${hCourt(p.d)} à ${hCourt(p.f)}`).join(" et ")}` : ""; }).filter(Boolean).join(" ; ");

// le soir n'est proposé que le samedi et le dimanche (cours de Master)
const grilleDispo = (plages, inactif) => `<table class="grille" style="display:table;table-layout:fixed;width:100%;border-collapse:collapse"><tr><th style="width:27%"></th>${DISPO_HEURES.map(([d, f]) => `<th scope="col" style="text-align:center;padding:4px 2px;white-space:normal">${+d.slice(0, 2)} h<br>à ${+f.slice(0, 2)} h</th>`).join("")}</tr>
  ${DISPO_JOURS.map((n, j) => `<tr><th scope="row" style="text-align:left;padding:4px 0">${n}</th>${DISPO_HEURES.map(([d, f], k) => `<td style="text-align:center;padding:0">${k === 3 && j < 5 ? "" : `<label style="display:flex;align-items:center;justify-content:center;min-height:44px;margin:0;cursor:pointer"><input type="checkbox" data-plage="${j}|${d}|${f}" aria-label="${n}, ${hCourt(d)} à ${hCourt(f)}" style="width:22px;height:22px;min-height:0;margin:0" ${couvre(plages, j, d, f) ? "checked" : ""} ${inactif ? "disabled" : ""}></label>`}</td>`).join("")}</tr>`).join("")}</table>`;
const lireGrille = e => fusion([...e.querySelectorAll("[data-plage]:checked")].map(x => { const [j, d, f] = x.dataset.plage.split("|"); return { j: +j, d, f }; }));

// numéro au format WhatsApp
function numeroWa(tel) {
  let n = String(tel || "").replace(/\D/g, "").replace(/^00/, "");
  if (n.length === 9) n = "221" + n;   // Senegalese number typed without the country code
  return n;
}

// message envoyé au professeur, avec son lien personnel qui s'ouvre sur la grille
const phraseLimite = d => d ? `, au plus tard le ${d}` : "";
const messageDispo = ({ civ, nom, annee, limite, lien }) => `Bonjour ${{ "M.": "Monsieur", "Mme": "Madame" }[civ] || civ} ${nom},

Dans le cadre de la préparation des emplois du temps ${annee} d'ENSUP Afrique, nous vous prions de bien vouloir nous communiquer vos disponibilités${phraseLimite(limite)}.

Il vous suffit d'ouvrir votre lien personnel, de cocher les moments où vous pouvez assurer vos cours, puis d'enregistrer :
${lien}

Vous pouvez modifier votre réponse à tout moment avec ce même lien. Il vous est réservé : merci de ne pas le partager.

Nous vous remercions de votre collaboration.

Le service de la programmation
ENSUP Afrique`;
