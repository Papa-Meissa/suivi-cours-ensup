const { test, expect } = require("@playwright/test");
const ExcelJS = require("exceljs");
const { ouvrir, chargerSemaine, table } = require("./outils");

// Fills presents and content on every card, so the week has no incomplete line.
async function remplir(page) {
  const cartes = page.locator("#s-cartes .carte");
  for (let i = 0; i < await cartes.count(); i++) {
    const c = cartes.nth(i);
    await c.locator('[data-f="presents"]').fill("20");
    await c.locator('[data-f="presents"]').dispatchEvent("change");
    await c.locator('[data-f="contenu"]').fill("chapitre 1");
    await c.locator('[data-f="contenu"]').dispatchEvent("change");
  }
}

test.describe("Saisie de la semaine", () => {
  test("charger une semaine propose une carte par module, semaine ramenée au lundi", async ({ page }) => {
    await ouvrir(page);
    await chargerSemaine(page, "2026-11-19");   // a Thursday
    await expect(page.locator("#s-date")).toHaveValue("2026-11-16");
    await expect(page.locator("#s-cartes .carte")).toHaveCount(2);
    await expect(page.locator("#s-bandeau")).toContainText("DU 16 AU 21 NOVEMBRE 2026");
    await expect(page.locator("#s-bandeau .statut")).toHaveText("Brouillon");
    // first week of a module: PRISE DE CONTACT, hours = heures_seance
    const premiere = page.locator("#s-cartes .carte").first();
    await expect(premiere.locator('[data-f="type"]')).toHaveValue("PRISE DE CONTACT");
    await expect(premiere.locator('[data-f="heures"]')).toHaveValue("3");
  });

  test("présents supérieurs à l'effectif : alerte sur la carte et enregistrement refusé", async ({ page }) => {
    await ouvrir(page);
    await chargerSemaine(page, "2026-11-16");
    const carte = page.locator("#s-cartes .carte").first();
    await carte.locator('[data-f="presents"]').fill("40");
    await carte.locator('[data-f="presents"]').dispatchEvent("change");
    await expect(carte.locator(".alerte")).toContainText("Présents supérieurs à l'effectif");
    await page.click("#s-enregistrer");
    await expect(page.locator("#m-saisie")).toContainText("présents supérieurs à l'effectif");
    expect(await table(page, "seances")).toHaveLength(0);
  });

  test("enregistrer écrit les séances, en majuscules, et crée la semaine en brouillon", async ({ page }) => {
    await ouvrir(page);
    await chargerSemaine(page, "2026-11-16");
    await remplir(page);
    await page.click("#s-enregistrer");
    await expect(page.locator("#m-saisie")).toHaveText("Semaine enregistrée.");
    const seances = await table(page, "seances");
    expect(seances).toHaveLength(2);
    expect(seances.every(s => s.semaine === "2026-11-16" && s.contenu === "CHAPITRE 1" && s.presents === 20)).toBe(true);
    expect(await table(page, "semaines")).toEqual([expect.objectContaining({ niveau_id: "n1", semaine: "2026-11-16", statut: "BROUILLON" })]);
  });
});

test.describe("Soumission", () => {
  test("soumettre passe la semaine en SOUMISE et la verrouille pour l'assistant", async ({ page }) => {
    await ouvrir(page);
    await chargerSemaine(page, "2026-11-16");
    await remplir(page);
    await page.click("#s-soumettre");
    await expect(page.locator("#m-saisie")).toHaveText("Semaine soumise à la direction.");
    expect((await table(page, "semaines"))[0].statut).toBe("SOUMISE");
    await expect(page.locator("#s-bandeau .statut")).toHaveText("Soumise");
    await expect(page.locator("#s-enregistrer")).toBeHidden();
    await expect(page.locator("#s-retirer")).toBeVisible();
    await expect(page.locator('#s-cartes [data-f="contenu"]').first()).toBeDisabled();
  });

  test("lignes incomplètes : confirmation demandée, refus = rien n'est soumis", async ({ page }) => {
    await ouvrir(page);
    await chargerSemaine(page, "2026-11-16");
    let question = "";
    page.once("dialog", d => { question = d.message(); d.dismiss(); });
    await page.click("#s-soumettre");
    await expect.poll(() => question).toContain("2 ligne(s) incomplète(s)");
    expect((await table(page, "semaines"))[0].statut).toBe("BROUILLON");
  });

  test("retirer la soumission rend la semaine modifiable", async ({ page }) => {
    await ouvrir(page);
    await chargerSemaine(page, "2026-11-16");
    await remplir(page);
    await page.click("#s-soumettre");
    await expect(page.locator("#s-retirer")).toBeVisible();
    await page.click("#s-retirer");
    await expect(page.locator("#m-saisie")).toContainText("Soumission retirée");
    expect((await table(page, "semaines"))[0].statut).toBe("BROUILLON");
    await expect(page.locator('#s-cartes [data-f="contenu"]').first()).toBeEnabled();
  });
});

test.describe("Export Excel", () => {
  test("exporter enregistre puis télécharge un classeur, une feuille par semaine", async ({ page }) => {
    await ouvrir(page);
    await chargerSemaine(page, "2026-11-16");
    await remplir(page);
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#s-exporter")]);
    expect(dl.suggestedFilename()).toBe("L1 TABLEAU DE SUIVI L1 2026 - 2027.xlsx");
    await expect(page.locator("#m-saisie")).toContainText("1 semaine(s)");

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(await dl.path());
    expect(wb.worksheets.map(w => w.name)).toEqual(["DU 16 AU 21 NOVEMBRE 2026"]);
    const ws = wb.worksheets[0];
    const textes = [];
    ws.eachRow(r => r.eachCell(c => textes.push(String(c.value))));
    expect(ws.getCell("A1").value).toBe("DU 16 AU 21 NOVEMBRE 2026");
    expect(textes).toContain("SEMESTRE 1  GROUPE A");
    expect(textes).toContain("M. DIOP // COMPTABILITE");
    expect(textes).toContain("CHAPITRE 1");
    expect(textes).toContain("3H");          // cumul after the week
    expect(textes).toContain("20 SUR 25");   // attendance
  });
});
