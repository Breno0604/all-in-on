import { chromium } from "playwright-core";
const OUT = process.env.HOME + "/workspace/your_files/all-in-on-prints";
const iso = (o) => { const h = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); const d = new Date(h + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + o); return d.toISOString().slice(0, 10); };
const browser = await chromium.launch({ executablePath: process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell" });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "pt-BR", timezoneId: "America/Fortaleza", colorScheme: "light" });
const page = await ctx.newPage(); const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(process.env.URL || "http://127.0.0.1:5392", { waitUntil: "networkidle" });
const sheet = page.locator(".sheet"), boards = page.locator(".boards-list");
for (const [n, c] of [["Trabalho", "Azul"], ["Estudos", "Roxo"], ["Pessoal", "Verde-azulado"]]) {
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill(n); await page.getByLabel(c, { exact: true }).check();
  await page.getByRole("button", { name: "Criar quadro" }).click(); await boards.getByText(n, { exact: true }).waitFor();
}
const T = [
  ["Programar ordens da equipe de amanhã cedo", "Trabalho", 0],
  ["Reunião de alinhamento com a supervisão", "Trabalho", 0],
  ["Exportar Base Serviços do Spotfire", "Trabalho", 0],
  ["Fechar relatório mensal de ordens", "Trabalho", 0],
  ["Revisar retornos de Maracanaú e Caucaia", "Trabalho", 0],
  ["Estudar React: componentes e estado", "Estudos", 0],
  ["Inglês da semana: capítulo novo", "Estudos", 2],
  ["Treino de força em casa", "Pessoal", 1],
];
for (const [n, b, o] of T) {
  await page.getByRole("button", { name: "Nova tarefa", exact: true }).click();
  await sheet.getByLabel("Nome").fill(n); await sheet.getByLabel("Quadro").selectOption({ label: b });
  await sheet.getByLabel("Prazo").fill(iso(o));
  await page.getByRole("button", { name: "Criar tarefa" }).click(); await sheet.waitFor({ state: "detached" });
}
async function go(label) { await page.locator(".sidenav").getByRole("button", { name: label }).click(); await page.waitForTimeout(600); }
async function shot(f) { await page.mouse.move(720, 450); await page.waitForTimeout(300); await page.screenshot({ path: `${OUT}/${f}` }); console.log(f); }
await go("Calendário"); await shot("ref2-desktop-calendario-mes.png");
await page.getByRole("button", { name: "Semana", exact: true }).click(); await page.waitForTimeout(400); await shot("ref2-desktop-calendario-semana.png");
await page.getByRole("button", { name: "Dia", exact: true }).click(); await page.waitForTimeout(400); await shot("ref2-desktop-calendario-dia.png");
await go("Painel"); await shot("ref2-desktop-painel.png");
// Busca ativa: indicadores rotulados como filtrados
await page.getByPlaceholder("Buscar tarefa").fill("React"); await page.waitForTimeout(500); await shot("ref2-desktop-painel-busca.png");
await go("Calendário"); await shot("ref2-desktop-calendario-busca.png");
await page.getByPlaceholder("Buscar tarefa").fill(""); await page.waitForTimeout(400);
// Mobile para comparar as mesmas peças
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(600); await shot("ref2-mobile-calendario-mes.png");
await page.locator(".bottombar").getByRole("button", { name: "Painel" }).click(); await page.waitForTimeout(600); await shot("ref2-mobile-painel.png");
console.log("errors", errors); await browser.close();
