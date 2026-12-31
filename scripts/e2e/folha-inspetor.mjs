import { chromium } from "playwright-core";
const OUT = process.env.HOME + "/workspace/your_files/all-in-on-qa-folha-inspetor";
const browser = await chromium.launch({ executablePath: process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell" });
for (const [name, vp] of [["desktop", { width: 1440, height: 900 }], ["mobile", { width: 390, height: 844 }]]) {
  const ctx = await browser.newContext({ viewport: vp, locale: "pt-BR", timezoneId: "America/Fortaleza" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:5397/", { waitUntil: "networkidle" });
  // criar quadro
  if (name === "mobile") { const m = page.getByRole("button", { name: /menu|abrir/i }).first(); if (await m.count()) await m.click().catch(()=>{}); }
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill("Trabalho");
  await page.getByRole("button", { name: "Criar quadro" }).click();
  await page.waitForTimeout(400);
  if (name === "mobile") { await page.locator(".boards-list").getByText("Trabalho", { exact: true }).first().click().catch(()=>{}); await page.waitForTimeout(300); await page.keyboard.press("Escape").catch(()=>{}); await page.waitForTimeout(300); }
  // abrir folha nova tarefa
  await page.locator(".new-task").first().click();
  await page.locator(".sheet").waitFor();
  await page.waitForTimeout(350);
  const sheetBox = await page.locator(".sheet").boundingBox();
  await page.screenshot({ path: `${OUT}/fix-${name}-nova-tarefa.png` });
  await page.locator(".sheet").getByLabel("Nome").fill("Programar ordens da equipe de amanhã");
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await page.locator(".sheet").waitFor({ state: "detached" });
  await page.waitForTimeout(400);
  // abrir inspetor clicando na tarefa
  await page.getByText("Programar ordens da equipe de amanhã").first().click();
  await page.locator(".task-inspector").waitFor();
  await page.waitForTimeout(400);
  const inspBox = await page.locator(".task-inspector").boundingBox();
  const notesBox = await page.locator(".task-inspector textarea").boundingBox();
  await page.screenshot({ path: `${OUT}/fix-${name}-inspetor.png` });
  console.log(name, "sheet", JSON.stringify(sheetBox), "inspetor", JSON.stringify(inspBox), "notasH", notesBox?.height, "erros", errors.length);
  await ctx.close();
}
await browser.close();
