// Programmation automatique d'un semestre : place les heures restantes de chaque module, une séance par semaine
// à jour et heure fixes tant que c'est possible. Fonction pure (aucun accès à la base), testée par programmation-auto.test.mjs.
// Toujours respecté : disponibilités, un professeur, une salle ou une classe à un seul endroit à la fois,
// pas deux campus le même jour pour un professeur, nombre maximal de séances par jour, un module une seule fois par jour.
const enMin = h => +h.slice(0, 2) * 60 + +h.slice(3, 5), enHeure = m => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(Math.round(m % 60)).padStart(2, "0");
const JOURNEE = { "LUN-SAM": { jours: [0, 1, 2, 3, 4, 5], fin: 17 }, "SAM-DIM": { jours: [5, 6], fin: 20 } };
// heures de début possibles selon la durée d'une séance, sans dépasser la fin de la journée
const debuts = (h, fin) => (h <= 3 ? [8, 11, 14, 17] : h <= 4 ? [8, 13] : [8, 14]).filter(t => t + h <= fin).map(t => t * 60);

// modules : à placer ; A : tous les modules ; seances : séances gardées de tous les campus ; salles : celles du campus
// reunir : les filières d'un même groupe qui ont le même module avec le même professeur suivent un seul cours commun ;
// si l'une a plus d'heures (30 H contre 20 H), elle suit les premières heures avec les autres, puis termine seule, à des dates suivantes
// dispos : { prof_id: plages } ; sansCours : Set de dates ; campusDe(a) : campus d'un module
function programmerAuto({ modules, A, seances, salles, dispos, du, au, sansCours = new Set(), type, maxJour = 2, reunir = true, campus, essais = 40, budget = 4000 }) {
  const J = JOURNEE[type] || JOURNEE["LUN-SAM"], jourDe = i => (jour(i).getDay() + 6) % 7, niveau = modules[0]?.niveau;
  const tous = Object.values(A).filter(a => a.niveau === niveau), univers = {};
  for (const a of tous) for (const g of atomes(a.groupe)) (univers[g] ||= new Set(["*"])), filieres(a.filieres).forEach(f => univers[g].add(f));
  // une classe = un groupe et une filière ; un cours sans filière occupe toutes les filières du groupe
  const cles = a => atomes(a.groupe).flatMap(g => (filieres(a.filieres).length ? filieres(a.filieres) : [...(univers[g] || ["*"])]).map(f => a.niveau + g + "/" + f));
  const base = new Map(), prevues = {};
  const noter = (m, k, x) => { const l = m.get(k); l ? l.push(x) : m.set(k, [x]); };
  const occuper = (m, a, c, j, d, f, salle, ks) => { const x = { d, f, c, id: a.id }; if (!a.aDefinir) noter(m, "p" + a.prof_id + j, x); if (salle) noter(m, "s" + salle + j, x); for (const k of ks) noter(m, "c" + k + j, x); };
  for (const s of seances) {
    const a = A[s.affectation_id]; if (!a || s.statut === "DEPROGRAMME") continue;
    const d = enMin(s.debut), f = enMin(s.fin); prevues[a.id] = (prevues[a.id] || 0) + (f - d) / 60;
    occuper(base, a, campus(a), s.jour, d, f, s.salle_id, a.niveau === niveau ? cles(a) : []);
  }
  const resteDe = a => Math.max(0, +a.volume - (prevues[a.id] || 0)), paquets = new Map();
  for (const a of modules) { const k = reunir && !a.aDefinir ? [a.semestre_id, a.groupe, a.module_id, a.prof_id, a.heures_seance, prevues[a.id] || 0, a.du, a.au].join("|") : a.id; paquets.has(k) ? paquets.get(k).push(a) : paquets.set(k, [a]); }
  // étapes d'un cours commun : { l : modules présents, reste : heures de l'étape, avant : étape précédente }
  const etapes = [...paquets.values()].flatMap(p => {
    const r = [], l = [...p].sort((x, y) => resteDe(y) - resteDe(x)); let fait = 0;   // le plus long en premier : présent à toutes les étapes
    for (const h of [...new Set(l.map(resteDe))].sort((x, y) => x - y)) if (h - fait > 0.01) { r.push({ l: l.filter(a => resteDe(a) >= h), reste: h - fait, avant: r.at(-1) }); fait = h; }
    return r;
  });
  const parEtape = new Map(), L = etapes.map(e => {
    const { l, reste } = e;
    const a = l.length > 1 ? { ...l[0], filieres: l.map(x => x.filieres).filter(Boolean).join(", "), effectif: l.reduce((n, x) => n + (x.effectif || 0), 0) } : l[0];
    const h = +a.heures_seance || 3, de = [du, a.du].sort().at(-1), fin = [au, a.au].sort()[0], parJour = {};
    for (let j = de, n = 0; j <= fin && n < 400; j = plus(j, 1), n++) if (!sansCours.has(j)) (parJour[jourDe(j)] ||= []).push(j);
    const D = a.aDefinir ? null : dispos[a.prof_id], grand = atomes(a.groupe).length > 1;
    // l'horaire doit tenir dans les disponibilités pour une séance entière
    const cases = J.jours.flatMap(w => debuts(h, J.fin).filter(t => !D || couvre(D, w, enHeure(t), enHeure(t + h * 60))).map(t => ({ w, t, dates: parJour[w] || [] }))).filter(c => c.dates.length);
    const S = salles.filter(s => !(s.capacite && a.effectif && s.capacite < a.effectif)).sort((x, y) => (/AMPHI/i.test(y.nom) === grand) - (/AMPHI/i.test(x.nom) === grand) || (x.capacite || 1e4) - (y.capacite || 1e4)).map(s => s.id);
    const x = { a, avant: parEtape.get(e.avant), ids: l.map(x => x.id), reste, h, cases, S, ks: [...new Set(l.flatMap(cles))], c: campus(a), dispo: !!D, jours: Object.values(parJour).flat().length };
    parEtape.set(e, x); return x;
  });
  const tete = x => x.avant ? tete(x.avant) : x, suites = new Map(); for (const x of L) if (x.avant) noter(suites, tete(x), x);

  const lire = (m, k) => { const x = base.get(k), y = m.get(k); return x ? y ? x.concat(y) : x : y || []; };
  // ce qui empêche le module d'avoir lieu ce jour à cette heure, sans la salle
  const obstacle = (m, x, j, t, f) => {
    if (!x.a.aDefinir) for (const o of lire(m, "p" + x.a.prof_id + j)) if (o.c !== x.c || o.d < f && t < o.f) return "prof";
    for (const k of x.ks) { const l = lire(m, "c" + k + j); if (l.length >= maxJour || l.some(o => x.ids.includes(o.id) || o.d < f && t < o.f)) return "classe"; }
    return "";
  };
  const libre = (m, s, j, t, f) => !lire(m, "s" + s + j).some(o => o.d < f && t < o.f);
  let graine = 7; const hasard = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
  const poids = new Map(L.map(x => [x, 0])), difficulte = x => x.cases.length - Math.ceil(x.reste / x.h) / 2 - x.ks.length / 20;
  let mieux = null; const depart = Date.now();
  for (let e = 0; e < essais && (e < 1 || Date.now() - depart < budget); e++) {
    const m = new Map(), lignes = [], manque = new Map(), habitude = {}, dernier = new Map(); let cout = 0;
    for (const x of L.filter(x => !x.avant).sort((p, q) => poids.get(q) - poids.get(p) || difficulte(p) - difficulte(q) + (e ? (hasard() - 0.5) * 6 : 0)).flatMap(x => [x, ...(suites.get(x) || [])])) {
      const apres = dernier.get(x.avant) || ""; dernier.set(x, apres);
      let reste = x.reste, C = x.cases;
      while (reste > 0.01 && C.length) {
        const n = Math.ceil(reste / x.h - 1e-9), D = x.h * 60;
        const L2 = C.map(c => {
          const ok = c.dates.filter(j => j > apres && !obstacle(m, x, j, c.t, c.t + D)); if (!ok.length) return null;
          let trou = 0; for (const k of x.ks) for (const o of lire(m, "c" + k + ok[0])) trou = Math.max(trou, o.f <= c.t ? c.t - o.f : o.d - c.t - D);   // éviter les heures creuses
          return { c, ok, note: Math.min(ok.length, n) * 100 - trou / 20 - c.t / 120 + (e ? hasard() * 12 : 0) };
        }).filter(Boolean).sort((p, q) => q.note - p.note);
        let pris = null;
        for (const o of L2) {                                            // une même salle pour toute la série si possible, sinon une salle par date
          const veut = o.ok.slice(0, n), S = x.S.includes(habitude[x.a.groupe]) ? [habitude[x.a.groupe], ...x.S] : x.S, une = S.find(s => veut.every(j => libre(m, s, j, o.c.t, o.c.t + D)));
          const l = une ? veut.map(j => [j, une]) : o.ok.map(j => [j, S.find(s => libre(m, s, j, o.c.t, o.c.t + D))]).filter(p => p[1]).slice(0, n);
          if (l.length && (!pris || l.length > pris.l.length)) pris = { c: o.c, l };
          if (pris && pris.l.length >= Math.min(n, L2[0].ok.length)) break;
        }
        if (!pris) break;
        for (const [j, s] of pris.l) { const f = pris.c.t + Math.min(D, Math.round(reste * 60)); occuper(m, x.a, x.c, j, pris.c.t, f, s, x.ks); for (const id of x.ids) lignes.push({ affectation_id: id, jour: j, debut: enHeure(pris.c.t), fin: enHeure(f), salle_id: s }); reste -= (f - pris.c.t) / 60; if (j > dernier.get(x)) dernier.set(x, j); }
        habitude[x.a.groupe] = pris.l[0][1]; cout += 1; C = C.filter(c => c !== pris.c);
      }
      if (reste > 0.01) { manque.set(x, reste); cout += reste * x.ids.length * 1000; poids.set(tete(x), poids.get(tete(x)) + 1); }
    }
    if (!mieux || cout < mieux.cout) mieux = { cout, lignes, manque, m, dernier };
    if (!mieux.manque.size && e >= 8) break;
  }
  // raison principale des heures non placées
  const raison = x => {
    if (!x.jours) return "aucune date entre le début et la fin de ce module";
    if (!x.cases.length) return x.dispo ? `le professeur n'a aucune disponibilité pour une séance de ${x.h} H` : `une séance de ${x.h} H ne tient pas dans la journée`;
    if (!x.S.length) return salles.length ? "aucune salle assez grande sur ce campus" : "aucune salle utilisable sur ce campus";
    const apres = mieux.dernier.get(x.avant) || "";
    if (apres && !x.cases.some(c => c.dates.some(j => j > apres && !obstacle(mieux.m, x, j, c.t, c.t + x.h * 60)))) return "plus de créneau possible après les heures suivies avec les autres filières";
    const n = { prof: 0, classe: 0, salle: 0 }; for (const c of x.cases) for (const j of c.dates) if (j > apres) n[obstacle(mieux.m, x, j, c.t, c.t + x.h * 60) || "salle"]++;
    const t = Object.entries(n).sort((a, b) => b[1] - a[1])[0][0];
    return { prof: "le professeur est déjà pris ailleurs aux heures possibles", classe: `la classe est déjà en cours aux heures possibles, ou a déjà ${maxJour} séances ces jours-là`, salle: "aucune salle libre aux heures possibles" }[t] + (x.dispo ? ", vu les disponibilités du professeur" : "");
  };
  return { lignes: mieux?.lignes || [], modules: new Set(L.flatMap(x => x.ids)).size, communs: L.filter(x => x.ids.length > 1).length, manque: mieux ? [...mieux.manque].map(([x, h]) => ({ a: x.a, h, classes: x.ids.length, raison: raison(x) })).sort((p, q) => q.h - p.h) : [] };
}
