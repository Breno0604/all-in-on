import { chromium } from "playwright-core";
const BASE = "http://localhost:5391";
const OUT = process.env.HOME + "/workspace/your_files/all-in-on-referencia";
const iso = (o) => {
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const d = new Date(`${hoje}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + o);
  return d.toISOString().slice(0, 10);
};
// dados da maquete aprovada
const TASKS = [
  ["Exportar Base Serviços da manhã", "Trabalho", -1, "A fazer", "Alta", null],
  ["Conferir retornos de Maracanaú e Caucaia", "Trabalho", -1, "Fazendo", "Alta", null],
  ["Revisar aula 1 do curso de programação", "Estudos", -2, "A fazer", "Média", null],
  ["Programar ordens da equipe de amanhã", "Trabalho", 0, "Fazendo", "Alta", "16:00"],
  ["Enviar planilha de acompanhamento", "Trabalho", 0, "A fazer", "Média", null],
  ["Reunião de alinhamento com a equipe", "Trabalho", 0, "Feito", "Média", "09:00"],
  ["Estudar React: componentes e estado", "Estudos", 0, "A fazer", "Alta", "20:00"],
  ["Inglês: capítulo da história da semana", "Estudos", 0, "A fazer", "Média", null],
  ["Treino de força em casa", "Pessoal", 0, "Feito", "Baixa", "06:30"],
];
const browser = await chromium.launch({ executablePath: process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell" });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light", locale: "pt-BR", timezoneId: "America/Fortaleza" });
const page = await ctx.newPage(); page.setDefaultTimeout(9000);
const errors = []; page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", e => errors.push(e.message));
const sheet = page.locator(".sheet"), inspector = page.locator(".task-inspector"), boardsList = page.locator(".boards-list");
async function createBoard(name, color) {
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill(name);
  await page.getByLabel(color, { exact: true }).check();
  await page.getByRole("button", { name: "Criar quadro" }).click();
  await boardsList.getByText(name, { exact: true }).waitFor();
}
await page.goto(BASE, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "Hoje", exact: true }).waitFor();
await page.screenshot({ path: `${OUT}/app-hoje-vazio-desktop.png` });
await createBoard("Trabalho", "Azul"); await createBoard("Estudos", "Roxo"); await createBoard("Pessoal", "Verde-azulado");
for (const [name, board, due] of TASKS) {
  await page.getByRole("button", { name: "Nova tarefa", exact: true }).click();
  await sheet.getByLabel("Nome").fill(name);
  await sheet.getByLabel("Quadro").selectOption({ label: board });
  await sheet.getByLabel("Prazo").fill(iso(due));
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await sheet.waitFor({ state: "detached" });
}
for (const board of ["Trabalho", "Estudos", "Pessoal"]) {
  await boardsList.locator(".boards-row__main", { hasText: board }).click();
  await page.locator(".sidenav").getByRole("button", { name: "Kanban" }).click();
  await page.waitForTimeout(400);
  for (const [name, , , status, priority, time] of TASKS.filter(t => t[1] === board)) {
    await page.locator(".kanban-card-open", { hasText: name }).click();
    await inspector.waitFor();
    if (status !== "A fazer") await inspector.getByLabel("Status").selectOption(status);
    if (priority) await inspector.getByLabel("Prioridade").selectOption(priority);
    if (time) await inspector.getByLabel("Hora").fill(time);
    await page.waitForTimeout(120);
    await inspector.getByRole("button", { name: "Fechar detalhes" }).click();
    await inspector.waitFor({ state: "detached" });
  }
}
await page.locator(".sidenav").getByRole("button", { name: "Hoje" }).click();
await page.waitForTimeout(600);
await page.mouse.move(900, 300);
await page.screenshot({ path: `${OUT}/app-hoje-desktop.png` });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(600);
await page.screenshot({ path: `${OUT}/app-hoje-mobile.png` });
console.log("erros:", errors.length, errors.slice(0, 3));
await browser.close();
