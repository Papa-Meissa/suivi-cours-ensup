const path = require("path");
const fs = require("fs");

const PAGE = "file://" + path.join(__dirname, "..", "index.html");
const FAUX_SUPABASE = fs.readFileSync(path.join(__dirname, "fake-supabase.js"), "utf8");
const EXCELJS = fs.readFileSync(require.resolve("exceljs/dist/exceljs.min.js"), "utf8");

// A level (Licence, Monday-Saturday weeks), one semester, two modules, one assistant account.
function donnees() {
  return {
    profils: [{ id: "u1", nom: "AWA ASSISTANTE", email: "awa@ensup.test", role: "ASSISTANT" }],
    profil_niveaux: [{ profil_id: "u1", niveau_id: "n1" }],
    niveaux: [{ id: "n1", code: "L1", libelle: "Licence 1", type_semaine: "LUN-SAM", ordre: 1 }],
    semestres: [{ id: "s1", niveau_id: "n1", nom: "SEMESTRE 1", ordre: 1, annee: "2026-2027", date_debut: "2026-10-05", date_fin: "2027-02-28" }],
    groupes: [{ id: "g1", niveau_id: "n1", nom: "GROUPE A" }],
    semaines: [],
    affectations: [
      { id: "a1", semestre_id: "s1", groupe_id: "g1", volume: 30, heures_seance: 3, effectif: 25,
        modules: { intitule: "COMPTABILITE" }, profs: { civilite: "M.", nom: "DIOP", prenom: "MOUSSA" } },
      { id: "a2", semestre_id: "s1", groupe_id: "g1", volume: 20, heures_seance: 2, effectif: 25,
        modules: { intitule: "DROIT" }, profs: { civilite: "MME", nom: "NDIAYE", prenom: "FATOU" } },
    ],
    seances: [],
  };
}

// Opens index.html signed in as the seeded account, with both CDN scripts replaced.
async function ouvrir(page, seed = donnees()) {
  await page.route(/supabase-js/, r => r.fulfill({ contentType: "application/javascript", body: FAUX_SUPABASE }));
  await page.route(/exceljs/, r => r.fulfill({ contentType: "application/javascript", body: EXCELJS }));
  await page.addInitScript(s => { window.__SEED = s; window.__SESSION = { user: { id: "u1" }, access_token: "t" }; }, seed);
  await page.goto(PAGE);
  await page.locator("#e-app.on").waitFor();
}

// Loads the week containing `date` for the only level.
async function chargerSemaine(page, date) {
  await page.fill("#s-date", date);
  await page.click("#s-charger");
  await page.locator("#s-cartes .carte").first().waitFor();
}

const table = (page, nom) => page.evaluate(t => window.__db[t] || [], nom);

module.exports = { ouvrir, chargerSemaine, table, donnees };
