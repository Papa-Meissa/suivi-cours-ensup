// Cumul périodique d'une classe : heures faites par module, rattrapage, fin probable. Partagé par index.html (assistants, direction)
// et programmation.html. Utilise esc, jour, iso, plus de la page. Export Word d'après « L2 Cumul A-C SEMESTRE 1.docx ».
const CU_FILIERES = { TL: "Transport Logistique", MAN: "Management", GRH: "GRH", AE: "Administration des Entreprises", MC: "Marketing – Communication", BAF: "Banque Finance Assurance", BFC: "Banque Finance Comptabilité", CAF: "Comptabilité Audit Finances",
  CG: "Comptabilité-Gestion", AF: "Administration-Finance", IG: "Informatique de gestion", CI: "Commerce international", DAF: "Droit des Affaires et Fiscalité", CJ: "Communication - Journalisme", HT: "Hôtellerie - Tourisme",
  MP: "Management de Projets", PM: "Passation de Marchés", MQ: "Management de la Qualité" };
const CU_MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const cuNb = x => String(Math.round(x * 100) / 100).replace(".", ",");
const cuDate = i => i ? i.split("-").reverse().join("/") : "";
const cuPluriel = (n, un, des) => `${n} ${n > 1 ? des : un}`;
const cuJourMois = i => { const [, m, j] = i.split("-"); return `${j} ${CU_MOIS[m - 1]}`; };
const cuPeriode = (du, au) => `Du ${du.slice(0, 7) === au.slice(0, 7) ? du.slice(8) : cuJourMois(du) + (du.slice(0, 4) === au.slice(0, 4) ? "" : " " + du.slice(0, 4))} au ${cuJourMois(au)} ${au.slice(0, 4)}`;
const cuCodes = f => [...new Set(String(f || "").toUpperCase().split(/[,\-\/]/).map(x => x.trim()).filter(x => x && x !== "TC"))];
const cuCle = x => [x.semestre_id, x.groupe_id, x.au].join();

// aff : [{ id, module, prof, filieres, volume, heures_seance }] ; seances : suivi saisi ; creneaux : emploi du temps ; fin : fin des cours fixée ("" si inconnue)
// Heures faites = suivi saisi jusqu'à « au ». La suite = cours programmés après « au », puis, s'il en manque, une séance par semaine.
function lignesCumul({ aff, seances, creneaux, au, fin, weekend }) {
  const duree = c => { const h = t => +t.slice(0, 2) + +t.slice(3, 5) / 60; return h(c.fin) - h(c.debut); };
  return aff.map(a => {
    const faites = seances.filter(x => x.affectation_id === a.id && x.semaine <= au && +x.heures > 0), cours = creneaux.filter(c => c.affectation_id === a.id && c.statut === "PREVU").sort((x, y) => (x.jour + x.debut).localeCompare(y.jour + y.debut));
    const volume = +a.volume || 0, cumul = faites.reduce((n, x) => n + +x.heures, 0), reste = Math.max(0, volume - cumul), passes = cours.filter(c => c.jour <= au);
    let date = "", retard = 0, estimee = false;
    if (!reste) date = passes.at(-1)?.jour || faites.map(x => x.jour || plus(x.semaine, weekend ? 1 : 5)).sort().at(-1) || "";
    else if (cumul || cours.length) {
      const suite = cours.filter(c => c.jour > au).map(c => ({ jour: c.jour, h: duree(c) })), pas = +a.heures_seance || 3;
      let q = reste, dernier = passes.at(-1)?.jour || au;
      while (dernier <= au) dernier = plus(dernier, 7);                    // prochaine semaine, même jour
      for (let i = 0; q > 1e-6 && i < 200; i++) {
        let x = suite[i];
        if (!x) { x = { jour: suite.length && i === suite.length ? plus(suite.at(-1).jour, 7) : i ? plus(date, 7) : dernier, h: pas }; estimee = true; }
        const h = Math.min(q, x.h); q -= h; date = x.jour; if (fin && x.jour > fin) retard += h;
      }
    }
    return { aff: a.id, module: a.module, prof: a.prof, filieres: a.filieres || "", volume, cumul, commence: cumul > 0, retard, estimee, fin: date, rattrapage: retard ? `RATTRAPAGE ${cuNb(retard)}H` : "", manuel: {} };
  }).sort((x, y) => x.module.localeCompare(y.module, "fr") || x.filieres.localeCompare(y.filieres));
}
// en retard : fin probable après la fin des cours fixée (la date peut être corrigée à la main)
const cuTard = (d, l) => !!(d.fin && l.fin && l.fin > d.fin);
// couleurs des modèles ENSUP : rouge = pas commencé, bleu = module de 30 H, noir = module de 20 H
const cuCouleur = l => !l.commence ? "FF0000" : l.volume >= 30 ? "0070C0" : "";
// remarques et dates corrigées à la main : gardées quand on recalcule
function garderManuel(lignes, avant) {
  for (const l of lignes) { const v = (avant || []).find(x => x.aff === l.aff); if (!v) continue; for (const k of ["rattrapage", "fin"]) if (v.manuel?.[k]) { l[k] = v[k]; l.manuel[k] = true; } }
  return lignes;
}
// un tableau par filière ; les filières qui ont exactement les mêmes modules partagent le leur
function tableauxCumul(d) {
  const codes = [...new Set(d.lignes.flatMap(l => cuCodes(l.filieres)))], o = Object.keys(CU_FILIERES), rang = c => o.includes(c) ? o.indexOf(c) : 99, t = new Map();
  if (!codes.length) return [{ titre: /TRONC/i.test(d.semestre) ? "Tronc commun" : "Toutes les filières", lignes: d.lignes }];
  for (const c of codes.sort((a, b) => rang(a) - rang(b) || a.localeCompare(b))) {
    const l = d.lignes.filter(x => !cuCodes(x.filieres).length || cuCodes(x.filieres).includes(c)), k = l.map(x => x.aff).join();
    t.has(k) ? t.get(k).codes.push(c) : t.set(k, { codes: [c], lignes: l });
  }
  return [...t.values()].map(({ codes, lignes }) => ({ titre: codes.map(c => CU_FILIERES[c] || c).join(codes.includes("GRH") ? " – " : " / "), lignes }));
}

// ---- écran : une ligne par module, les retards d'abord. action(l) : bouton facultatif au bout de la ligne
function resumeCumul(d) {
  const t = d.lignes.filter(l => cuTard(d, l)), h = t.reduce((n, l) => n + (l.retard || 0), 0), p = d.lignes.filter(l => !l.commence).length, r = [];
  if (!d.fin) r.push("La fin des cours de ce semestre n'est pas fixée : les retards ne peuvent pas être calculés.");
  else r.push(t.length ? `${cuPluriel(t.length, "module finira", "modules finiront")} après la fin des cours fixée au ${cuDate(d.fin)}${h ? ` : ${cuNb(h)} H à rattraper` : ""}.` : `Aucun retard : les modules commencés finissent avant le ${cuDate(d.fin)}.`);
  if (p) r.push(`${cuPluriel(p, "module n'a pas commencé", "modules n'ont pas commencé")}.`);
  return { texte: r.join(" "), alerte: !d.fin || !!t.length || !!p };
}
function vueCumul(d, modif, action) {
  const l = d.lignes.map((x, i) => [x, i]).sort(([a], [b]) => cuTard(d, b) - cuTard(d, a) || a.commence - b.commence);
  return `<table class="cumul"><thead><tr><th>Module</th><th>Professeur</th><th>Filières</th><th>Cumul</th><th>Rattrapage</th><th>Fin probable</th>${action ? "<th></th>" : ""}</tr></thead><tbody>${l.map(([x, i]) => {
    const t = cuTard(d, x), c = cuCouleur(x);
    return `<tr><td style="${c ? `color:#${c === "FF0000" ? "c00000" : c};` : ""}font-weight:600">${esc(x.module)}</td><td>${esc(x.prof)}</td><td>${esc(x.filieres || "Toutes")}</td><td style="white-space:nowrap">${x.commence ? cuNb(x.cumul) + " H" : "Pas commencé"}<br><small>sur ${cuNb(x.volume)} H</small></td>
      <td>${modif ? `<input data-cu="rattrapage" data-i="${i}" maxlength="120" value="${esc(x.rattrapage)}" aria-label="Rattrapage, ${esc(x.module)}" style="min-width:150px">` : esc(x.rattrapage)}</td>
      <td style="white-space:nowrap">${modif ? `<input type="date" data-cu="fin" data-i="${i}" value="${esc(x.fin)}" aria-label="Fin probable, ${esc(x.module)}">` : cuDate(x.fin)}${t ? `<br><small style="color:#b42420;font-weight:600">Après la fin des cours</small>` : ""}${x.estimee && !x.manuel?.fin ? "<br><small>Estimée, à raison d'une séance par semaine</small>" : ""}</td>${action ? `<td>${action(x, t)}</td>` : ""}</tr>`;
  }).join("")}</tbody></table>`;
}
const cuLu = c => [["direction", c.lu_direction_le], ["programmation", c.lu_programmation_le]].map(([q, l]) => l ? `Lu par la ${q} le ${new Date(l).toLocaleDateString("fr-FR")}` : `Pas encore lu par la ${q}`).join(". ") + ".";

// ---- Word
const DOCX = { src: "https://cdn.jsdelivr.net/npm/docx@9.5.1/dist/index.iife.js", integrity: "sha384-HWC8sFPgg/WYrr43jIR6e0YIKgPkS3VLdteGgh9MFlUet3xdAVEM8YS69xP4Puse", crossOrigin: "anonymous" };
const chargerDocx = () => window.docx ? Promise.resolve() : new Promise((ok, ko) => { const x = Object.assign(document.createElement("script"), DOCX); x.onload = ok; x.onerror = () => { x.remove(); ko(new Error("Module Word indisponible : vérifier la connexion internet.")); }; document.head.append(x); });
const nomCumul = (d, du, au) => `${d.niveau} Cumul ${d.groupe.replace(/^GROUPES?\s+/i, "")} ${d.semestre} ${cuPeriode(du, au).toLowerCase()}.docx`.replace(/[\\/:*?"<>|]/g, "-");
function documentCumul(d, du, au, logo) {
  const X = docx, C = X.AlignmentType.CENTER, D = X.AlignmentType.RIGHT, W = [3936, 1446, 1247, 1984, 1560], b = { style: X.BorderStyle.SINGLE, size: 4, color: "000000" }, bords = { top: b, bottom: b, left: b, right: b };
  const T = (text, pt, o = {}) => new X.TextRun({ text, size: pt * 2, ...o }), P = (r, o = {}) => new X.Paragraph({ children: [].concat(r), spacing: { before: 0, after: 0 }, ...o });
  const cel = (p, i, o = {}) => new X.TableCell({ children: [p], width: { size: W[i], type: X.WidthType.DXA }, borders: bords, margins: { left: 108, right: 108 }, ...o });
  const jm = i => cuJourMois(i).toUpperCase(), bleu = { bold: true, italics: true, color: "0070C0" };
  const dates = [d.debut && `Démarrage des cours : ${jm(d.debut)}`, d.fin && `Fin : ${jm(d.fin)} ${d.fin.slice(0, 4)}`].filter(Boolean).join(" – ");
  const corps = tableauxCumul(d).flatMap(t => [
    P(T(t.titre, 18, { font: "Times New Roman", bold: true }), { heading: X.HeadingLevel.HEADING_1, keepNext: true, spacing: { before: 240, after: 60 } }),
    new X.Table({ columnWidths: W, width: { size: W.reduce((a, x) => a + x), type: X.WidthType.DXA }, indent: { size: -108, type: X.WidthType.DXA }, layout: X.TableLayoutType.FIXED, rows: [
      new X.TableRow({ tableHeader: true, cantSplit: true, children: ["MODULES", "PROFS", "CUMUL", "Rattrapage", "FIN PROBABLE"].map((x, i) => cel(P(T(x, i === 4 ? 10 : 11, { bold: true }), { alignment: C, keepNext: true }), i, { shading: { fill: "BFBFBF", type: X.ShadingType.CLEAR } })) }),
      ...t.lignes.map((l, k) => {
        const c = cuCouleur(l) ? { color: cuCouleur(l) } : {}, o = { keepNext: k < t.lignes.length - 1 }, m = { alignment: C, ...o };
        return new X.TableRow({ cantSplit: true, height: { value: 381, rule: X.HeightRule.ATLEAST }, children: [
          cel(P(T(l.module, 12, { font: "Times New Roman", bold: true, ...c }), o), 0), cel(P(T(l.prof, 11, c), o), 1), cel(P(T(l.commence ? cuNb(l.cumul) + "H" : "", 14, c), m), 2),
          cel(P(T(l.rattrapage, 10, { bold: true }), m), 3), cel(P(T(l.fin ? l.fin.slice(2).split("-").reverse().join(" / ") : "", 11, cuTard(d, l) ? { bold: true } : {}), m), 4)] });
      })] }),
  ]);
  const note = [d.lignes.some(l => cuCouleur(l) === "0070C0") && T("Bleu : module de 30 H.  ", 9, { color: "0070C0" }), d.lignes.some(l => !l.commence) && T("Rouge : module pas encore commencé.  ", 9, { color: "FF0000" }), d.lignes.some(l => cuTard(d, l)) && T("Date en gras : après la fin des cours fixée.", 9, { bold: true })].filter(Boolean);
  return new X.Document({
    creator: "ENSUP Afrique, suivi des cours", title: nomCumul(d, du, au).replace(".docx", ""), styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 851, right: 1274, bottom: 500, left: 1134, header: 283, footer: 283 } } },
      headers: { default: new X.Header({ children: [
        P([new X.ImageRun({ type: "png", data: logo, transformation: { width: 128, height: 56 }, floating: { horizontalPosition: { relative: X.HorizontalPositionRelativeFrom.PAGE, offset: 560000 }, verticalPosition: { relative: X.VerticalPositionRelativeFrom.PAGE, offset: 110000 }, behindDocument: true } }),
          T(`${d.niveau} ${d.groupe} / ${d.semestre}`, 11, bleu)], { alignment: D }),
        ...(dates ? [P(T(dates, 11, bleu), { alignment: D })] : []), P(T(cuPeriode(du, au), 12), { alignment: D, spacing: { before: 60, after: 120 } })] }) },
      children: [...corps, ...(note.length ? [P(note, { spacing: { before: 160, after: 0 } })] : [])],
    }],
  });
}
async function exporterCumul(d, du, au) {
  await chargerDocx();
  const r = await fetch("logo-ensup.png"); if (!r.ok) throw new Error("Logo indisponible.");
  const blob = await docx.Packer.toBlob(documentCumul(d, du, au, new Uint8Array(await r.arrayBuffer())));
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: nomCumul(d, du, au) });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); return a.download;
}
