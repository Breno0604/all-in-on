// Prints reais desktop 1280 claro, com dados semeados pela interface.
// Uso: subir `npm run dev -- --port 5321 --strictPort` e rodar este script.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5321";
const OUT =
  process.env.OUT_DIR ??
  process.env.HOME + "/workspace/your_files/all-in-on-prints";
mkdirSync(OUT, { recursive: true });

const iso = (offset) => {
  // "Hoje" no fuso do aparelho (America/Fortaleza), não no do processo Node.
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

// [nome, quadro, prazo (dias a partir de hoje; null = sem prazo), status, prioridade, hora]
const TASKS = [
  ["Conferir retorno de campo de Maracanaú", "Trabalho", -1, "A fazer", "Alta", "08:00"],
  ["Revisar ordens de serviço do dia", "Trabalho", 0, "Fazendo", "Alta", "09:30"],
  ["Exportar Base Serviços da manhã", "Trabalho", 0, "A fazer", "Média", "07:30"],
  ["Programar equipes da semana", "Trabalho", 1, "Fazendo", "Média", null],
  ["Fechar relatório mensal de serviços", "Trabalho", 2, "A fazer", "Alta", null],
  ["Atualizar planilha de acompanhamento", "Trabalho", 0, "Feito", "Baixa", null],
  ["Arquivar ordens finalizadas de novembro", "Trabalho", -6, "Arquivo", null, null],
  ["Estudar React e TypeScript", "Estudos", 0, "A fazer", "Média", "20:00"],
  ["Capítulo de inglês da semana", "Estudos", 3, "A fazer", null, null],
  ["Revisar anotações do curso", "Estudos", -1, "Feito", null, null],
  ["Treino de força", "Pessoal", 0, "Fazendo", "Baixa", "18:30"],
  ["Pagar parcela do carro", "Pessoal", 5, "A fazer", "Alta", null],
  ["Ligar para o banco", "Pessoal", 1, "A fazer", null, null],
  ["Comprar itens do mercado", "Casa", 0, "A fazer", "Média", null],
  ["Trocar filtro do ar-condicionado", "Casa", 6, "A fazer", null, null],
  ["Organizar documentos antigos", "Casa", null, "Arquivo", null, null],
];

const browser = await chromium.launch({
  executablePath:
    process.env.HOME +
    "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell",
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  colorScheme: "light",
  locale: "pt-BR",
  timezoneId: "America/Fortaleza",
});
const page = await context.newPage();
page.setDefaultTimeout(8000);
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
  await page.getByRole("button", { name: "Nova tarefa" }).click();
  await sheet.getByLabel("Nome").fill(name);
  await sheet.getByLabel("Quadro").selectOption({ label: board });
  await sheet.getByLabel("Prazo").fill(dueOffset === null ? "" : iso(dueOffset));
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await sheet.waitFor({ state: "detached" });
}

async function selectBoard(name) {
  await boardsList.locator(".boards-row__main", { hasText: name }).click();
  await page.waitForTimeout(200);
}

async function goView(label) {
  await page.locator(".sidenav").getByRole("button", { name: label }).click();
  await page.waitForTimeout(500);
}

async function shot(file) {
  await page.mouse.move(640, 400);
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${OUT}/${file}` });
  console.log("print", file);
}

try {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Hoje" }).waitFor();

  await createBoard("Trabalho", "Azul");
  await createBoard("Estudos", "Roxo");
  await createBoard("Pessoal", "Verde-azulado");
  await createBoard("Casa", "Laranja");

  for (const [name, board, due] of TASKS) await createTask(name, board, due);

  // Status, prioridade e hora pelo inspetor, quadro a quadro no kanban.
  for (const board of ["Trabalho", "Estudos", "Pessoal", "Casa"]) {
    await selectBoard(board);
    await goView("Kanban");
    for (const [name, b, , status, priority, time] of TASKS.filter((t) => t[1] === board)) {
      if (status === "A fazer" && !priority && !time) continue;
      await page.locator(".kanban-card-open", { hasText: name }).click();
      await inspector.waitFor();
      if (status !== "A fazer") await inspector.getByLabel("Status").selectOption(status);
      if (priority) await inspector.getByLabel("Prioridade").selectOption(priority);
      if (time) await inspector.getByLabel("Hora").fill(time);
      await page.waitForTimeout(150);
      await inspector.getByRole("button", { name: "Fechar detalhes" }).click();
      await inspector.waitFor({ state: "detached" });
    }
  }

  // Colunas personalizadas no quadro Trabalho, com valores.
  await selectBoard("Trabalho");
  await goView("Tabela");
  async function addColumn(name, typeLabel, options) {
    await page.getByRole("button", { name: "Adicionar coluna" }).click();
    await page.getByLabel("Nome da coluna").fill(name);
    await page.locator(".table-view__new-column select").selectOption({ label: typeLabel });
    if (options) await page.getByLabel(/Opções/).fill(options);
    await page.getByRole("button", { name: "Criar coluna" }).click();
    await page.waitForTimeout(300);
  }
  await addColumn("Responsável", "Texto");
  await addColumn("Etapa", "Escolha", "Novo, Andando, Pronto");
  const rows = page.locator(".table-view__table tbody tr");
  const cellBtn = (row, col) =>
    rows.nth(row).getByRole("button", { name: new RegExp(`^Editar ${col} de`) });
  const responsaveis = ["Breno", "Breno", "Equipe de campo", "Breno"];
  for (let i = 0; i < responsaveis.length; i++) {
    await cellBtn(i, "Responsável").click();
    await rows.nth(i).locator("input").last().fill(responsaveis[i]);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(200);
  }
  const etapas = ["Andando", "Andando", "Novo", "Andando"];
  for (let i = 0; i < etapas.length; i++) {
    await cellBtn(i, "Etapa").click();
    await rows.nth(i).locator("select").last().selectOption(etapas[i]);
    await page.locator(".table-view__group h2").click();
    await page.waitForTimeout(300);
  }

  // Prints na ordem pedida.
  await goView("Hoje");
  await shot("desktop-hoje.png");

  await selectBoard("Trabalho");
  await goView("Tabela");
  await shot("desktop-tabela.png");

  await goView("Kanban");
  await shot("desktop-kanban.png");

  await goView("Calendário");
  await page.getByRole("button", { name: "Mês", exact: true }).click();
  await page.waitForTimeout(400);
  await shot("desktop-calendario-mes.png");

  await goView("Painel");
  await shot("desktop-painel.png");

  console.log("erros de console/página:", errors.length, errors.slice(0, 3).join(" | "));
} finally {
  await browser.close();
}
