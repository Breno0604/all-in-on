// QA visual: 5 telas desktop 1440 + mobile 390, dados semeados pela interface.
// Uso: subir `npm run dev -- --port 5391 --strictPort` e rodar este script.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5391";
const OUT =
  process.env.OUT_DIR ??
  process.env.HOME + "/workspace/your_files/all-in-on-qa";
mkdirSync(OUT, { recursive: true });

const iso = (offset) => {
  const hoje = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Fortaleza",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

// [nome, quadro, prazo offset, status, prioridade, hora]
const TASKS = [
  ["Exportar Base Serviços da manhã", "Trabalho", -1, "Fazendo", "Alta", "07:30"],
  ["Conferir retornos de Maracanaú e Caucaia", "Trabalho", -1, "A fazer", "Alta", null],
  ["Programar ordens da equipe de amanhã", "Trabalho", 0, "Fazendo", "Alta", "16:00"],
  ["Enviar planilha de acompanhamento", "Trabalho", 0, "A fazer", "Média", null],
  ["Reunião de alinhamento com a equipe", "Trabalho", 0, "Feito", "Média", "09:00"],
  ["Revisar ordens suspensas", "Trabalho", 1, "A fazer", "Alta", null],
  ["Estudar React: componentes e estado", "Estudos", 0, "A fazer", "Alta", "20:00"],
  ["Inglês: capítulo da história da semana", "Estudos", 0, "A fazer", "Média", "21:00"],
  ["Revisar anotações do curso de programação", "Estudos", -1, "Feito", "Baixa", "06:40"],
  ["Treino de força em casa", "Pessoal", 0, "Feito", "Baixa", "06:30"],
  ["Comprar itens do mercado", "Pessoal", 0, "A fazer", "Média", "18:30"],
  ["Pagar parcela do carro", "Pessoal", 5, "A fazer", "Alta", null],
  ["Organizar documentos da casa", "Casa", 2, "A fazer", "Baixa", null],
];

const browser = await chromium.launch({
  executablePath:
    process.env.HOME +
    "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell",
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  colorScheme: "light",
  locale: "pt-BR",
  timezoneId: "America/Fortaleza",
});
const page = await context.newPage();
page.setDefaultTimeout(10000);
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));

const sheet = page.locator(".sheet");
const inspector = page.locator(".task-inspector");
const boardsList = page.locator(".boards-list");

async function createBoard(name, colorLabel) {
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill(name);
  await page.getByLabel(colorLabel, { exact: true }).check();
  await page.getByRole("button", { name: "Criar quadro" }).click();
  await boardsList.getByText(name, { exact: true }).waitFor();
}

async function createTask(name, board, dueOffset) {
  await page.getByRole("button", { name: "Nova tarefa" }).first().click();
  await sheet.getByLabel("Nome").fill(name);
  await sheet.getByLabel("Quadro").selectOption({ label: board });
  await sheet.getByLabel("Prazo").fill(iso(dueOffset));
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await sheet.waitFor({ state: "detached" });
}

async function selectBoard(name) {
  await boardsList.locator(".boards-row__main", { hasText: name }).click();
  await page.waitForTimeout(200);
}

async function goDesktop(label) {
  await page.locator(".sidenav").getByRole("button", { name: label }).click();
  await page.waitForTimeout(600);
}

async function goMobile(label) {
  await page.locator(".bottombar").getByRole("button", { name: label }).click();
  await page.waitForTimeout(600);
}

async function shot(file) {
  await page.mouse.move(10, 10);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${file}` });
  console.log("print", file);
}

try {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Hoje", exact: true }).waitFor();

  await createBoard("Trabalho", "Azul");
  await createBoard("Estudos", "Roxo");
  await createBoard("Pessoal", "Verde-azulado");
  await createBoard("Casa", "Laranja");
  for (const [name, board, due] of TASKS) await createTask(name, board, due);

  for (const board of ["Trabalho", "Estudos", "Pessoal", "Casa"]) {
    await selectBoard(board);
    await goDesktop("Kanban");
    for (const [name, b, , status, priority, time] of TASKS.filter((t) => t[1] === board)) {
      if (status === "A fazer" && !priority && !time) continue;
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

  // Desktop 1440x900, 5 telas.
  await goDesktop("Hoje");
  await shot("qa-desktop-hoje.png");
  await selectBoard("Trabalho");
  await goDesktop("Tabela");
  await shot("qa-desktop-tabela.png");
  await goDesktop("Kanban");
  await shot("qa-desktop-kanban.png");
  await goDesktop("Calendário");
  const mes = page.getByRole("button", { name: "Mês", exact: true });
  if (await mes.count()) { await mes.click(); await page.waitForTimeout(400); }
  await shot("qa-desktop-calendario.png");
  await goDesktop("Painel");
  await shot("qa-desktop-painel.png");

  // Mobile 390x844, mesmos dados.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(600);
  await goMobile("Hoje");
  await shot("qa-mobile-hoje.png");
  await goMobile("Tabela");
  await shot("qa-mobile-tabela.png");
  await goMobile("Kanban");
  await shot("qa-mobile-kanban.png");
  await goMobile("Calendário");
  await shot("qa-mobile-calendario.png");
  await goMobile("Painel");
  await shot("qa-mobile-painel.png");

  const overflow = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    inner: window.innerWidth,
  }));
  console.log("overflow mobile painel:", JSON.stringify(overflow));
  console.log("erros de console/página:", errors.length, errors.slice(0, 3).join(" | "));
} finally {
  await browser.close();
}
