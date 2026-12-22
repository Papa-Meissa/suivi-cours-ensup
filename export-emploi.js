// Export Word des emplois du temps, d'après les modèles du service programmation d'ENSUP :
//   "tc"       tronc commun des licences (modèle 2027, une page par groupe)
//   "semestre" semestres 1 et 2 et BTS (une page par filière)
//   "master"   niveaux du week-end : liste des dates par module
// Utilise commun.js et la bibliothèque docx.
const CAMPUS = {
  DAKAR: { adresse: "Liberté 6 Extension, en face Camp Leclerc, Dakar, villa N° 205", tel: "(+221) 33 825 67 97 / 77 856 59 90 / 77 726 00 17", mail: "ensupafrique@gmail.com" },
  THIES: { adresse: "Cité Malick SY, Derrière Lycée Malick SY, Thiès, Sénégal", tel: "(+221) 77 778 22 15 / 33 951 57 57 / 78 151 98 86", mail: "ensupafriquethies@gmail.com" },
  MBOUR: { adresse: "Croisement Saly, Mbour, Sénégal", tel: "(+221) 33 958 53 73 / 78 874 38 95", mail: "ensupafrique@gmail.com" },
};
const FILIERES = { TL: "Transport Logistique", CI: "Commerce International", MC: "Marketing Communication", CJ: "Communication Journalisme", IG: "Informatique de Gestion", DAF: "Droit des Affaires et Fiscalité",
  HT: "Hôtellerie Tourisme et Accueil", CAF: "Comptabilité Audit Finances", BFC: "Banque Finance Comptabilité", CG: "Comptabilité Gestion", BAF: "Banque Assurance Finances", MP: "Management de Projets", PM: "Passation de Marchés", MQ: "Management de la Qualité" };
const JOURS = ["LUNDI", "MARDI", "MERCREDI", "JEUDI", "VENDREDI", "SAMEDI", "DIMANCHE"];

const majuscule = t => t.charAt(0).toUpperCase() + t.slice(1);
const mots = t => String(t || "").toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\bSiege\b/, "Siège");
const heureE = t => +t.slice(0, 2) + "h" + (t.slice(3, 5) === "00" ? "" : t.slice(3, 5));
const horaire = c => heureE(c.debut) + "-" + heureE(c.fin);
const dateE = i => fmt(i, { day: "2-digit", month: "long" }).replace(/\p{L}+/u, majuscule);
const campusDe = code => { const t = (code || "").normalize("NFD").replace(/\p{M}/gu, ""); return /THIES/i.test(t) ? "THIES" : /MBOUR/i.test(t) ? "MBOUR" : "DAKAR"; };
function titreFiliere(l) {
  if (!l.length) return "";
  if (l.includes("GRH")) return "Administration des Entreprises et des Collectivités (" + l.join(" – ") + ")";
  if (l.includes("BAF") || l.includes("CG")) return "Gestion Financière et Comptabilité (" + l.join(" – ") + ")";
  return l.map(f => FILIERES[f] || f).join(" – ");
}
function nomGroupes(l, long) {
  const g = l.filter(x => /^GROUPE /.test(x)).map(x => x.slice(7)), v = l.filter(x => !/^GROUPE /.test(x)).map(mots);
  return [g.length ? (long ? "Groupe " + g.join(" + ") : "G" + g.join("-")) : "", ...v].filter(Boolean).join(" + ");
}

// aff : modules attribués du semestre ; cren : leurs cours ; o : { code, nomSemestre, annee, weekend, du, au, groupe, salles }
// Une page par classe ; les classes qui ont exactement le même emploi du temps partagent la même page.
function pagesExport(aff, cren, o) {
  const campus = campusDe(o.code), modele = o.weekend ? "master" : /TRONC/i.test(o.nomSemestre) ? "tc" : "semestre";
  const salle = c => { const s = o.salles[c.salle_id]; return s ? mots(s.nom) + (s.lieu && s.lieu.toUpperCase() !== campus ? " – " + mots(s.lieu) : "") : "Salle à préciser"; };
  const prof = a => a.aDefinir ? "À définir" : [a.civ, a.nomProf, mots(a.prenomProf)].filter(Boolean).join(" ");
  const utiles = cren.filter(c => c.statut === "PREVU" && c.jour >= o.du && c.jour <= o.au && (modele === "master" || ["COURS", "TD/TP"].includes(c.type)));
  const parAff = {}; for (const c of utiles) (parAff[c.affectation_id] ||= []).push(c);
  const L = aff.filter(a => parAff[a.id]);
  let ecartes = 0; const lignes = {};
  for (const a of L) {
    const l = parAff[a.id].sort((x, y) => (x.jour + x.debut).localeCompare(y.jour + y.debut)), base = { module: a.module, prof: prof(a), effectif: +a.effectif || 0, volume: +a.volume || 0 };
    if (modele === "master") { lignes[a.id] = [{ ...base, dates: l.map(c => ({ jour: c.jour, horaire: horaire(c), salle: salle(c), type: c.type })) }]; continue; }
    const g = {};
    for (const c of l) {
      const j = (jour(c.jour).getDay() + 6) % 7, x = g[j + c.debut + c.fin] ||= { ...base, j, debut: c.debut, horaire: horaire(c), n: 0, premier: c.jour, salles: {} };
      x.n++; const s = salle(c); x.salles[s] = (x.salles[s] || 0) + 1;
    }
    const v = Object.values(g), max = Math.max(...v.map(x => x.n));
    // ponytail: un cours isolé (déplacé une fois) n'est pas une colonne de l'emploi du temps type ; seuil fixe, à régler si besoin
    lignes[a.id] = v.filter(x => x.n > 1 || max < 3).map(({ salles, ...x }) => ({ ...x, salle: Object.entries(salles).sort((p, q) => q[1] - p[1])[0][0] }));
    ecartes += v.length - lignes[a.id].length;
  }
  const pages = new Map();
  for (const g of [...new Set(L.flatMap(a => atomes(a.groupe)))].sort((a, b) => a.localeCompare(b, "fr", { numeric: true }))) {
    if (o.groupe && g !== o.groupe) continue;
    const du = L.filter(a => atomes(a.groupe).includes(g)), fs = [...new Set(du.flatMap(a => filieres(a.filieres)))];
    for (const f of fs.length ? fs : [""]) {
      const l = du.filter(a => concerne(a, { groupe: g, filiere: f })).flatMap(a => lignes[a.id]);
      l.sort(modele === "master" ? (x, y) => x.dates[0].jour.localeCompare(y.dates[0].jour) : (x, y) => x.j - y.j || x.debut.localeCompare(y.debut));
      const cle = JSON.stringify(l.map(({ effectif, volume, ...x }) => x)), p = pages.get(cle);
      if (p) { if (!p.groupes.includes(g)) p.groupes.push(g); if (f && !p.filieres.includes(f)) p.filieres.push(f); }
      else pages.set(cle, { groupes: [g], filieres: f ? [f] : [], lignes: l });
    }
  }
  const lp = [...pages.values()].map(p => {
    const e = p.lignes.map(x => x.effectif).filter(Boolean), v = [...new Set(p.lignes.map(x => x.volume).filter(Boolean))];
    return { ...p, titre: titreFiliere(p.filieres), effectif: e.length ? Math.min(...e) : 0, volume: v.length === 1 ? nb(v[0]) + "h" : "" };   // plus petit effectif : celui de la classe seule, hors cours communs
  });
  return { modele, campus, pages: lp, ecartes, niveau: o.code.split(" ")[0], ...o };
}

function nomFichier(d) {
  const an = (d.annee.match(/\d{4}$/) || [""])[0], lieu = d.campus === "DAKAR" ? "" : " " + d.campus, g = d.groupe ? " " + nomGroupes([d.groupe]) : "";
  if (/TRONC/i.test(d.nomSemestre)) return `TC ${d.niveau}${g} ${d.campus} ${an}.docx`;
  if (d.modele === "master") return `${mots(d.nomSemestre).replace("Specialisations", "Spécialisations")} ${d.niveau}${g}${lieu} ${an}.docx`;
  return `Emploi du temps ${d.niveau}${g}${lieu} ${d.nomSemestre.replace(/SEMESTRE/i, "Sem")} ${an}.docx`;
}

// images : { logo: Uint8Array, cachet: { data, type } | null }
function documentExport(d, images, aujourdhui) {
  const X = docx, C = X.AlignmentType.CENTER, cm = n => Math.round(n * 567), adr = CAMPUS[d.campus];
  const RIEN = { style: X.BorderStyle.NONE, size: 0, color: "auto" }, trait = (c, s = 4) => ({ style: X.BorderStyle.SINGLE, size: s, color: c });
  const tour = b => ({ top: b, bottom: b, left: b, right: b });
  const T = (text, pt, o = {}) => new X.TextRun({ text, size: Math.round(pt * 2), ...o });
  const P = (enfants, o = {}) => new X.Paragraph({ children: [].concat(enfants), spacing: { before: 0, after: 0 }, ...o });
  const cel = (l, w, o = {}) => new X.TableCell({ children: [].concat(l), width: { size: cm(w), type: X.WidthType.DXA }, verticalAlign: X.VerticalAlign.CENTER, margins: { top: 30, bottom: 30, left: 60, right: 60 }, ...o });
  const rang = (cells, h, o = {}) => new X.TableRow({ children: cells, cantSplit: true, height: { value: cm(h), rule: X.HeightRule.ATLEAST }, ...o });
  const table = (rows, larg, o = {}) => new X.Table({ rows, columnWidths: larg.map(cm), width: { size: larg.reduce((a, x) => a + cm(x), 0), type: X.WidthType.DXA }, layout: X.TableLayoutType.FIXED, alignment: C, ...o });
  const cadre = { borders: { ...tour(RIEN), insideHorizontal: RIEN, insideVertical: RIEN } };   // tableau de mise en page, sans trait
  const vide = h => P([], { spacing: { before: 0, after: 0, line: Math.round(h * 20), lineRule: X.LineRuleType.EXACT } });
  const image = (data, type, w, h) => new X.ImageRun({ type, data, transformation: { width: w, height: h } });
  const logo = w => image(images.logo, "png", w, Math.round(w * 125 / 287));
  const souligne = (l, v, pt, o = {}, ov = o) => [T(l, pt, { ...o, underline: {} }), T(" : " + v, pt, ov)];
  const eff = p => p.effectif ? String(p.effectif).padStart(2, "0") : "......";
  const nivG = p => `${d.niveau} ${nomGroupes(p.groupes)}`.trim(), annee = d.annee.replace("-", "–");
  const pied = (l, larg) => new X.Footer({ children: [table([rang([cel(l, larg - 3.4, { borders: tour(RIEN), verticalAlign: X.VerticalAlign.BOTTOM }),
    cel(P(images.cachet ? image(images.cachet.data, images.cachet.type, 104, 110) : [], { alignment: C }), 3.4, { borders: tour(RIEN) })], 1)], [larg - 3.4, 3.4], cadre), P([])] });
  // cellules identiques et voisines du même jour : une seule cellule
  const fusion = (l, cle) => l.reduce((r, x) => { const p = r.at(-1); if (p && cle(p[0]) === cle(x)) p.push(x); else r.push([x]); return r; }, []);

  // ---- tronc commun des licences : modèle 2027
  function tc(p) {
    const F = "Cambria", G = "Times New Roman", bleu = "123F73", clair = "DAEEF3", bord = tour(trait("595959")), n = p.lignes.length, w0 = 2.2, w = Math.min(6, (25.4 - w0) / n), t = n > 8 ? 8 : n > 6 ? 9.5 : 11;
    const info = (l, v, x) => cel(P(souligne(l, v, 12, { font: F, bold: true })), x, { borders: tour(trait("000000")) });
    const tete = x => cel(P(T(x, 8.5, { font: G, bold: true, color: bleu }), { alignment: C }), w0, { shading: { fill: clair, type: X.ShadingType.CLEAR }, borders: bord });
    const c = (l, fond, k = 1) => cel(l.map(r => P(r, { alignment: C })), w * k, { columnSpan: k, shading: { fill: fond, type: X.ShadingType.CLEAR }, borders: bord });
    const lieu = x => { const l = [T(x.salle, t - 1, { font: G, bold: true })]; return /Campus 4$/.test(x.salle) ? [l, [T("(Lib. 6 Extension)", t - 1, { font: G, bold: true })]] : [l]; };
    return [
      table([rang([cel(P(logo(250), { alignment: C }), 7.6, { borders: tour(trait("595959")) }), cel(P(T("EMPLOI DU TEMPS", 28, { font: "Courier New", bold: true, color: bleu }), { alignment: C }), 17, { borders: tour(trait("595959")) })], 3.2)], [7.6, 17]), vide(16),
      table([rang([info("Période", `Du ${dateE(d.du)} au ${dateE(d.au)}`, 8.6), info("Campus", d.campus, 7.6), info("Niveau & Groupe", `${d.niveau} – ${nomGroupes(p.groupes, 1)}`, 8.4)], 0.9),
        rang([info("Volume Horaire", p.volume ? p.volume + " par module" : "selon le module", 8.6), info("Effectif", eff(p) + " étudiants", 7.6), info("Année Académique", annee, 8.4)], 0.8)], [8.6, 7.6, 8.4]), vide(22),
      table([
        rang([tete("JOURS"), ...fusion(p.lignes, x => x.j).map(g => c([T(JOURS[g[0].j], 13, { font: G })], clair, g.length))], 1.2),
        rang([tete("MODULES"), ...p.lignes.map(x => c([[T(x.module, t, { font: G, bold: true })], ...depuis(x, t)], "FFFFFF"))], 2.6),
        rang([tete("HORAIRES"), ...p.lignes.map(x => c([T(x.horaire, t + 0.5, { font: G, bold: true })], clair))], 0.7),
        rang([tete("LIEUX"), ...p.lignes.map(x => c(lieu(x), "FFFFFF"))], 1.2),
        rang([tete("Intervenants"), ...p.lignes.map(x => c([T(x.prof, t, { font: "Bell MT" })], "F5F9FD"))], 1.2),
      ], [w0, ...p.lignes.map(() => w)]),
      P(T("NB: L'administration se réserve le droit d'apporter les modifications nécessaires à la bonne application de ce planning.", 9.5, { font: F, color: "7F7F7F" }), { spacing: { before: 60, after: 0 } }),
    ];
  }
  function depuis(x, t) { return ecart(d.du, x.premier) > 6 ? [[T("À partir du " + dateE(x.premier), t - 1, { bold: true, color: "0070C0" })]] : []; }

  // ---- cartouche commun aux modèles semestre et tronc commun des masters
  function entete(p, police, titre, larg, periode) {
    const l = (a, b, o) => P(souligne(a, b, 9.5, { font: "Bahnschrift" }, { font: "Bahnschrift", ...o }), { spacing: { before: 50, after: 50 } }), wL = larg > 20 ? 6.5 : 4.4, wC = larg > 20 ? 6.6 : 6;
    return table([rang([cel(P(logo(larg > 20 ? 185 : 135)), wL, { borders: tour(RIEN) }), cel(P(T(titre, larg > 20 ? 26 : 20, { font: police, bold: larg > 20 }), { alignment: C }), larg - wL - wC, { borders: tour(RIEN) }),
      cel([l("Campus", d.campus, { color: "0070C0" }), l("Niveau & Groupe", nivG(p)), l("Période", periode), l("Année Académique", d.annee, { bold: true })], wC, { borders: tour(trait("C9A9A6", 8)), shading: { fill: "F8E7E5", type: X.ShadingType.CLEAR } })], 2.8)], [wL, larg - wL - wC, wC], cadre);
  }
  // ---- semestres 1 et 2 : une page par filière
  function semestre(p) {
    const F = "Maiandra GD", n = p.lignes.length, w0 = 1.9, w = Math.min(4.2, (24.7 - w0) / n), t = n > 9 ? 8 : n > 7 ? 9 : 10.5, b = tour(trait("595959"));
    const bord1 = { indent: { left: cm(1.3) } };   // aligné sur le cartouche
    const R = (x, k = t) => T(x, k, { font: F, bold: true }), c = (l, k = 1, o = {}) => cel(l.map(r => P(r, { alignment: C })), w * k, { columnSpan: k, borders: b, verticalAlign: X.VerticalAlign.TOP, ...o });
    const tete = x => cel(P(R(x, 10), { alignment: C }), w0, { borders: b, verticalAlign: X.VerticalAlign.TOP });
    return [entete(p, "Bodoni MT Black", "Emploi Du Temps", 24.7, mots(d.nomSemestre)), vide(8),
      P(R(p.titre.toUpperCase() || nivG(p), p.titre.length > 60 ? 12 : 16), bord1), P([R("Période : ", 10), T(`${dateE(d.du)} – ${dateE(d.au)}`.toUpperCase(), 14, { font: F })], bord1), P(R("Effectif : " + eff(p), 10), bord1), vide(12),
      table([
        rang([tete("Jours"), ...fusion(p.lignes, x => x.j).map(g => c([R(JOURS[g[0].j])], g.length))], 0.8),
        rang([tete("Modules"), ...p.lignes.map(x => c([R(x.module), ...(x.effectif ? [R("Eff : " + x.effectif, t - 0.5)] : []), ...depuis(x, t)]))], 3),
        rang([tete("Salles"), ...fusion(p.lignes, x => x.j + x.salle).map(g => c([R(g[0].salle)], g.length))], 1.1),
        rang([tete("Horaires"), ...p.lignes.map(x => c([R(x.horaire)]))], 0.8),
        rang([tete("Profs"), ...p.lignes.map(x => c([R(x.prof)]))], 1.3),
      ], [w0, ...p.lignes.map(() => w)])];
  }
  // ---- masters : une ligne par date
  function master(p) {
    const commun = /TRONC/i.test(d.nomSemestre), F = commun ? "Maiandra GD" : "Calibri", b = tour(trait(commun ? "000000" : "7F7F7F", commun ? 8 : 4)), W = commun ? [3.6, 4.2, 2.4, 3.2, 4] : [4, 4.3, 2.3, 4, 3.4], t = commun ? 10.5 : 9;
    const c = (l, i, o = {}) => cel(l.map(r => P(r, { alignment: C })), W[i], { borders: b, ...o }), toutes = p.lignes.flatMap(x => x.dates), une = commun && new Set(toutes.map(x => x.salle)).size === 1;
    const passe = x => x.jour < aujourdhui, rows = [rang(["Modules", "Dates", "Horaires", "Salles", "Profs."].map((x, i) => c([T(x, 10, { font: F, bold: true })], i)), 0.6, { tableHeader: true })];
    p.lignes.forEach((m, k) => {
      const fini = m.dates.every(passe) ? { color: "FF0000" } : {};
      let r = 0; const blocs = fusion(m.dates, x => x.salle);
      m.dates.forEach((x, i) => {
        const o = { font: F, bold: true, ...(passe(x) ? { color: "FF0000" } : {}) }, cells = [];
        if (!i) cells.push(c([[T(m.module, t + 0.5, { font: F, bold: true, ...fini })], ...(!commun && m.effectif ? [[T("Effectif : " + m.effectif, 8.5, { font: F, bold: true, ...fini })]] : [])], 0, { rowSpan: m.dates.length }));
        cells.push(c([[T(majuscule(fmt(x.jour, { weekday: "long" })) + " " + dateE(x.jour), t, o), ...(x.type === "COURS" ? [] : [T(" (" + (x.type === "EVALUATION" ? "évaluation" : x.type.toLowerCase()) + ")", t - 1, o)])]], 1));
        cells.push(c([T(x.horaire, t, o)], 2));
        if (une) { if (!k && !i) cells.push(c([[T(x.salle.toUpperCase(), Math.min(22, Math.max(10, toutes.length * 1.3)), { font: F })], ...(/Campus 4$/.test(x.salle) ? [[T("(Liberté 6 Extension)", 13, { font: F })]] : [])], 3, { rowSpan: toutes.length, textDirection: X.TextDirection.BOTTOM_TO_TOP_LEFT_TO_RIGHT })); }
        else if (i === r) { const g = blocs.shift(); r += g.length; cells.push(c([T(x.salle, t, { font: F, bold: true })], 3, { rowSpan: g.length })); }
        if (!i) cells.push(c([T(m.prof, t + 0.5, { font: F, bold: !commun, ...fini })], 4, { rowSpan: m.dates.length }));
        rows.push(rang(cells, 0.5));
      });
    });
    const haut = commun
      ? [entete(p, "Kristen ITC", "Emploi du temps", 17.4, "Tronc Commun"), vide(8), P(souligne("Période", `${dateE(d.du)} au ${dateE(d.au)}`, 14, { font: "Times New Roman" })), P(souligne("Volume horaire de chaque module", p.volume || "selon le module", 14, { font: "Times New Roman" }))]
      : [table([rang([cel(P(logo(105)), 3.4, { borders: tour(RIEN) }), cel([P(T(`Emploi du temps - ${nivG(p)} - ${d.annee}`, 14, { font: "Cambria", bold: true }), { alignment: C }), P(T((p.titre || mots(d.nomSemestre)).toUpperCase(), 14, { font: "Calibri", bold: true, italics: true }), { alignment: C }),
        P(T("Volume horaire de chaque module : " + (p.volume || "selon le module"), 10, { font: "Cambria", bold: true }), { alignment: C }), P(T("Effectif : " + eff(p), 10, { font: "Cambria", bold: true }), { alignment: C })], 14.6, { borders: tour(RIEN) })], 2)], [3.4, 14.6], cadre)];
    return [...haut, vide(14), table(rows, W), ...(toutes.some(passe) ? [P([T("■", 14, { color: "FF0000" }), T("  : Cours déjà faits", 11, { font: "Calibri", bold: true })], { spacing: { before: 160, after: 0 } })] : [])];
  }

  const paysage = d.modele !== "master", lettre = d.modele === "tc", larg = paysage ? 25 : 17.6;
  const texte = lettre
    ? [P(T("ENSUP’ AFRIQUE | " + adr.adresse, 10, { font: "Cambria", bold: true })), P(T(`Tél. : ${adr.tel}     •     ${adr.mail}     •     www.ensupafrique.com`, 9.5, { font: "Cambria" }))]
    : [P(T("ENSUP’AFRIQUE, " + adr.adresse, 12, { font: "Agency FB" })), P(T("Téléphones : " + adr.tel, 12, { font: "Agency FB", bold: true }))];
  return new X.Document({
    creator: "ENSUP Afrique, service programmation", title: nomFichier(d).replace(".docx", ""), styles: { default: { document: { run: { font: "Calibri" } } } },
    sections: d.pages.map(p => ({
      properties: { page: { size: { width: lettre ? 12240 : 11906, height: lettre ? 15840 : 16838, orientation: paysage ? X.PageOrientation.LANDSCAPE : X.PageOrientation.PORTRAIT }, margin: { top: cm(1.1), bottom: cm(1), left: cm(1.2), right: cm(1.2), header: 300, footer: cm(0.7) } } },
      footers: { default: pied(texte, larg) }, children: { tc, semestre, master }[d.modele](p),
    })),
  });
}
