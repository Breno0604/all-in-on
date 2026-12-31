// Teste exaustivo: Painel (números conferidos), exportação CSV/JSON
// (conteúdo parseado e conferido célula a célula) e busca global
// (vazia, resultados, maiúsculas, espaços, sem resultado, limpar),
// incluindo estados vazios antes de semear qualquer dado.
//
// Uso: dev server rodando (bypass de login só em vite dev) e
//   node scripts/e2e/exaustivo-painel.mjs
// Outra URL: BASE_URL=http://127.0.0.1:5317 node scripts/e2e/exaustivo-painel.mjs
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5317";
const OUT = "/tmp/e2e-painel";
mkdirSync(OUT, { recursive: true });

const results = [];
const errors = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}
function eq(name, got, want) {
  check(name, JSON.stringify(got) === JSON.stringify(want),
    `obtido=${JSON.stringify(got)} esperado=${JSON.stringify(want)}`);
}

// Hoje em America/Fortaleza (mesmo fuso do contexto do navegador).
const today = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Fortaleza", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date());
function offset(days) {
  const [y, m, d] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
const ONTEM = offset(-1), AMANHA = offset(1), FUTURO = offset(3);

// Parser CSV RFC 4180 com separador ; (aspas, aspas dobradas, quebras).
function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  const body = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (quoted) {
      if (ch === '"') {
        if (body[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ";") { row.push(cell); cell = ""; }
    else if (ch === "\r") { /* espera o \n */ }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const browser = await chromium.launch({
  executablePath:
    process.env.HOME +
    "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell",
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  acceptDownloads: true,
  timezoneId: "America/Fortaleza",
  locale: "pt-BR",
});
const page = await context.newPage();
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));

const nav = (label) => page.locator(".sidenav").getByRole("button", { name: label }).click();
const searchInput = page.getByPlaceholder("Buscar");
const searchStatus = page.locator('span[role="status"]', { hasText: /encontrada/ });

async function dashboardCards() {
  const cards = page.locator(".dashboard-card");
  const out = {};
  for (let i = 0; i < await cards.count(); i++) {
    const label = (await cards.nth(i).locator(".dashboard-card__label").innerText()).trim();
    out[label] = Number((await cards.nth(i).locator(".dashboard-card__value").innerText()).trim());
  }
  return out;
}
async function batteryLabel(scope) {
  return scope.locator(".dashboard-battery").first().getAttribute("aria-label");
}
async function download(buttonName, file) {
  const [dl] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: buttonName }).click(),
  ]);
  const path = `${OUT}/${file}`;
  await dl.saveAs(path);
  return { name: dl.suggestedFilename(), text: readFileSync(path, "utf8") };
}
async function createBoard(name) {
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill(name);
  await page.getByRole("button", { name: "Criar quadro" }).click();
  await page.locator(".boards-list").getByText(name).waitFor();
}
async function createTask(name, board, due) {
  await page.getByRole("button", { name: "Nova tarefa" }).click();
  await page.locator(".sheet input").first().fill(name);
  await page.locator(".sheet select").selectOption({ label: board });
  await page.locator('.sheet input[type="date"]').fill(due ?? "");
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await page.locator(".sheet").waitFor({ state: "detached" });
}
async function selectBoard(name) {
  await page.locator(".boards-list").getByRole("button", { name: new RegExp(name) }).first().click();
  await page.waitForTimeout(150);
}
async function setStatus(task, status) {
  await page.getByLabel(`Status de ${task}`, { exact: true }).selectOption(status);
  await page.waitForTimeout(100);
}

try {
  await page.goto(BASE, { waitUntil: "networkidle" });
  check("app abre sem login em dev", await page.getByRole("heading", { name: "Hoje" }).isVisible());

  // ---------- Estados vazios: Hoje, busca, Painel, exportação ----------
  check("Hoje vazio mostra estado vazio",
    await page.getByText("Nada para hoje. Dia livre.").isVisible());
  check("sem busca, nenhum contador de resultados", (await searchStatus.count()) === 0);

  await searchInput.fill("qualquer coisa");
  await page.waitForTimeout(200);
  eq("busca sem dados anuncia 0", (await searchStatus.innerText()).trim(), "0 tarefas encontradas");
  check("busca sem dados mantém Hoje vazio",
    await page.getByText("Nada para hoje. Dia livre.").isVisible());
  await searchInput.fill("");
  await page.waitForTimeout(200);
  check("limpar busca remove contador", (await searchStatus.count()) === 0);

  await nav("Painel");
  await page.waitForTimeout(300);
  eq("Painel vazio: cartões zerados", await dashboardCards(),
    { "Para hoje": 0, "Atrasadas": 0, "Concluídas na semana": 0, "Abertas": 0 });
  eq("Painel vazio: bateria geral zerada",
    await batteryLabel(page.locator(".dashboard")),
    "Status geral. A fazer: 0 (0%), Fazendo: 0 (0%), Feito: 0 (0%)");
  check("Painel vazio: nenhum segmento na bateria",
    (await page.locator(".dashboard-battery__segment").count()) === 0);
  check("Painel vazio: mensagem de nenhum quadro",
    await page.getByText("Nenhum quadro ainda. Crie um quadro para ver os indicadores aqui.").isVisible());
  check("Painel vazio: descrição da exportação",
    await page.getByText("0 tarefas em 0 quadros.").isVisible());

  const emptyCsv = await download(/Exportar planilha/, "vazio.csv");
  check("CSV vazio: nome datado", /^all-in-on-\d{4}-\d{2}-\d{2}\.csv$/.test(emptyCsv.name), emptyCsv.name);
  check("CSV vazio: BOM para Excel pt-BR", emptyCsv.text.charCodeAt(0) === 0xfeff);
  eq("CSV vazio: só cabeçalho", parseCsv(emptyCsv.text),
    [["Quadro", "Tarefa", "Status", "Prioridade", "Prazo", "Hora", "Notas"]]);

  const emptyJson = await download(/Exportar tudo/, "vazio.json");
  const emptyData = JSON.parse(emptyJson.text);
  eq("JSON vazio: formato/versão", [emptyData.format, emptyData.version], ["all-in-on", 1]);
  check("JSON vazio: exportedAt válido", !Number.isNaN(Date.parse(emptyData.exportedAt)));
  eq("JSON vazio: coleções vazias",
    [emptyData.boards, emptyData.tasks, emptyData.customColumns, emptyData.customValues],
    [[], [], [], []]);

  // ---------- Semeadura pela interface ----------
  await createBoard("Trabalho Painel");
  await createBoard("Pessoal Painel");
  await createBoard("Quadro Vazio");

  await createTask("Alpha hoje", "Trabalho Painel", today);
  await createTask("Beta hoje fazendo", "Trabalho Painel", today);
  await createTask("Gama atrasada", "Trabalho Painel", ONTEM);
  await createTask("Delta atrasada feita", "Trabalho Painel", ONTEM);
  await createTask("=Formula tarefa", "Trabalho Painel", AMANHA);
  await createTask("Epsilon futura", "Pessoal Painel", FUTURO);
  await createTask("Zeta sem prazo", "Pessoal Painel", null);
  await createTask("Eta arquivada", "Pessoal Painel", today);
  await createTask("Theta feita hoje", "Pessoal Painel", today);
  await createTask("Alpha hoje", "Pessoal Painel", AMANHA); // nome duplicado

  // Status pela Tabela de cada quadro.
  await nav("Tabela");
  await selectBoard("Trabalho Painel");
  await setStatus("Beta hoje fazendo", "Fazendo");
  await setStatus("Delta atrasada feita", "Feito");
  await selectBoard("Pessoal Painel");
  await setStatus("Zeta sem prazo", "Fazendo");
  await setStatus("Eta arquivada", "Arquivo");
  await setStatus("Theta feita hoje", "Feito");

  // Prioridade, hora e notas (com fórmula e caracteres especiais) no inspetor.
  await selectBoard("Trabalho Painel");
  await page.getByRole("button", { name: "Abrir detalhes de Alpha hoje" }).click();
  await page.getByLabel("Prioridade").selectOption("Alta");
  await page.getByLabel("Hora").fill("09:30");
  const NOTES = '=2+2 perigoso; "aspas", vírgula';
  await page.getByLabel("Notas").fill(NOTES);
  await page.getByLabel("Notas").blur();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  // Colunas personalizadas no quadro Trabalho: texto, número, escolha.
  async function addColumn(name, type, options) {
    await page.getByRole("button", { name: "Adicionar coluna" }).click();
    await page.getByLabel("Nome da coluna").fill(name);
    await page.getByLabel("Tipo").selectOption(type);
    if (options) await page.getByLabel("Opções, separadas por vírgula").fill(options);
    await page.getByRole("button", { name: "Criar coluna" }).click();
    await page.waitForTimeout(150);
  }
  await addColumn("Responsável", "text");
  await addColumn("Custo", "number");
  await addColumn("Etapa", "choice", "Início, Meio, Fim");

  async function setCell(task, column, value) {
    await page.getByRole("button", { name: new RegExp(`Editar ${column} de ${task}`) }).click();
    const editor = page.getByLabel(`${column} de ${task}`, { exact: true });
    if ((await editor.evaluate((el) => el.tagName)) === "SELECT") {
      await editor.selectOption(value);
    } else {
      await editor.fill(value);
      await editor.press("Enter");
    }
    await page.waitForTimeout(150);
  }
  await setCell("Alpha hoje", "Responsável", "Breno; Silva");
  await setCell("Alpha hoje", "Custo", "1234,56");
  await setCell("Alpha hoje", "Etapa", "Meio");

  // ---------- Painel: números conferidos ----------
  await nav("Painel");
  await page.waitForTimeout(300);
  eq("Painel: cartões conferidos", await dashboardCards(),
    { "Para hoje": 2, "Atrasadas": 1, "Concluídas na semana": 2, "Abertas": 7 });
  eq("Painel: bateria geral (5/2/2 de 9)",
    await batteryLabel(page.locator(".dashboard")),
    "Status geral. A fazer: 5 (56%), Fazendo: 2 (22%), Feito: 2 (22%)");
  check("Painel: descrição da exportação",
    await page.getByText("10 tarefas em 3 quadros.").isVisible());

  const boardRows = page.locator(".dashboard-board");
  eq("Painel: 3 linhas de quadro", await boardRows.count(), 3);
  const rowByName = async (name) => {
    for (let i = 0; i < await boardRows.count(); i++) {
      if ((await boardRows.nth(i).locator("h3").innerText()).trim() === name) return boardRows.nth(i);
    }
    return null;
  };
  const rowA = await rowByName("Trabalho Painel");
  check("Quadro Trabalho: 4 abertas", (await rowA.locator(".dashboard-board__open").innerText()).includes("4 abertas"));
  check("Quadro Trabalho: hoje 2, atrasadas 1",
    /Hoje:\s*2\s*·\s*Atrasadas:\s*1/.test(await rowA.locator(".dashboard-board__meta").innerText()));
  eq("Quadro Trabalho: bateria 3/1/1",
    await batteryLabel(rowA),
    "Status de Trabalho Painel. A fazer: 3 (60%), Fazendo: 1 (20%), Feito: 1 (20%)");
  const rowB = await rowByName("Pessoal Painel");
  check("Quadro Pessoal: 3 abertas", (await rowB.locator(".dashboard-board__open").innerText()).includes("3 abertas"));
  check("Quadro Pessoal: hoje 0, atrasadas 0, arquivadas 1",
    /Hoje:\s*0\s*·\s*Atrasadas:\s*0\s*·\s*Arquivadas:\s*1/.test(await rowB.locator(".dashboard-board__meta").innerText()));
  eq("Quadro Pessoal: bateria 2/1/1 (arquivo fora)",
    await batteryLabel(rowB),
    "Status de Pessoal Painel. A fazer: 2 (50%), Fazendo: 1 (25%), Feito: 1 (25%)");
  const rowC = await rowByName("Quadro Vazio");
  check("Quadro Vazio: 0 abertas, sem arquivadas",
    (await rowC.locator(".dashboard-board__open").innerText()).includes("0 abertas") &&
    !(await rowC.locator(".dashboard-board__meta").innerText()).includes("Arquivadas"));
  eq("Quadro Vazio: bateria zerada", await batteryLabel(rowC),
    "Status de Quadro Vazio. A fazer: 0 (0%), Fazendo: 0 (0%), Feito: 0 (0%)");

  // ---------- Exportação CSV: conteúdo conferido ----------
  const csv = await download(/Exportar planilha/, "cheio.csv");
  check("CSV: BOM + CRLF", csv.text.charCodeAt(0) === 0xfeff && csv.text.includes("\r\n"));
  const rows = parseCsv(csv.text);
  eq("CSV: cabeçalho com colunas personalizadas prefixadas", rows[0],
    ["Quadro", "Tarefa", "Status", "Prioridade", "Prazo", "Hora", "Notas",
     "Trabalho Painel: Responsável", "Trabalho Painel: Custo", "Trabalho Painel: Etapa"]);
  eq("CSV: 10 linhas de tarefa", rows.length - 1, 10);
  const byNameBoard = (name, board) => rows.slice(1).find((r) => r[1] === name && r[0] === board);
  eq("CSV: linha Alpha completa", byNameBoard("Alpha hoje", "Trabalho Painel"),
    ["Trabalho Painel", "Alpha hoje", "A fazer", "Alta", today, "09:30",
     `'${NOTES}`, "Breno; Silva", "1234.56", "Meio"]);
  eq("CSV: duplicada do outro quadro, células personalizadas vazias",
    byNameBoard("Alpha hoje", "Pessoal Painel"),
    ["Pessoal Painel", "Alpha hoje", "A fazer", "", AMANHA, "", "", "", "", ""]);
  check("CSV: fórmula no nome neutralizada",
    rows.some((r) => r[1] === "'=Formula tarefa"));
  check("CSV: arquivada exportada", byNameBoard("Eta arquivada", "Pessoal Painel")?.[2] === "Arquivo");
  check("CSV: sem prazo vazio", byNameBoard("Zeta sem prazo", "Pessoal Painel")?.[4] === "");
  check("CSV: feita com status Feito", byNameBoard("Delta atrasada feita", "Trabalho Painel")?.[2] === "Feito");

  // ---------- Exportação JSON: conteúdo e relações ----------
  const json = await download(/Exportar tudo/, "cheio.json");
  const data = JSON.parse(json.text);
  eq("JSON: contagens", [data.boards.length, data.tasks.length, data.customColumns.length],
    [3, 10, 3]);
  check("JSON: valores personalizados >= 3", data.customValues.length >= 3,
    `valores=${data.customValues.length}`);
  const boardIds = new Set(data.boards.map((b) => b._id));
  const taskIds = new Set(data.tasks.map((t) => t._id));
  const colIds = new Set(data.customColumns.map((c) => c._id));
  check("JSON: IDs únicos", taskIds.size === 10 && boardIds.size === 3 && colIds.size === 3);
  check("JSON: toda tarefa aponta para quadro existente",
    data.tasks.every((t) => boardIds.has(t.boardId)));
  check("JSON: todo valor aponta para tarefa e coluna existentes",
    data.customValues.every((v) => taskIds.has(v.taskId) && colIds.has(v.columnId)));
  const alpha = data.tasks.find((t) => t.name === "Alpha hoje" && t.priority === "Alta");
  eq("JSON: notas originais sem neutralização", alpha?.notes, NOTES);
  eq("JSON: hora preservada", alpha?.dueTime, "09:30");
  const alphaValues = data.customValues.filter((v) => v.taskId === alpha._id);
  const colName = (id) => data.customColumns.find((c) => c._id === id)?.name;
  eq("JSON: valores da Alpha por coluna",
    Object.fromEntries(alphaValues.map((v) => [colName(v.columnId),
      v.textValue ?? v.numberValue ?? v.choiceValue])),
    { "Responsável": "Breno; Silva", "Custo": 1234.56, "Etapa": "Meio" });
  check("JSON: concluídas têm completedAt",
    data.tasks.filter((t) => t.status === "Feito").every((t) => typeof t.completedAt === "number"));
  check("JSON: arquivada presente", data.tasks.some((t) => t.status === "Arquivo"));
  eq("JSON: nome duplicado preservado 2x",
    data.tasks.filter((t) => t.name === "Alpha hoje").length, 2);

  // ---------- Busca: resultados em todas as visões ----------
  await nav("Hoje");
  await page.waitForTimeout(200);
  check("Hoje sem busca: Alpha, Beta e Gama visíveis",
    await page.locator(".today").getByText("Alpha hoje").isVisible() &&
    await page.locator(".today").getByText("Beta hoje fazendo").isVisible() &&
    await page.locator(".today").getByText("Gama atrasada").isVisible());

  await searchInput.fill("alpha");
  await page.waitForTimeout(200);
  eq("busca 'alpha': 2 encontradas (duplicada conta)",
    (await searchStatus.innerText()).trim(), "2 tarefas encontradas");
  check("busca filtra Hoje: só Alpha de hoje",
    await page.locator(".today").getByText("Alpha hoje").isVisible() &&
    (await page.locator(".today").getByText("Beta hoje fazendo").count()) === 0 &&
    (await page.locator(".today").getByText("Gama atrasada").count()) === 0);

  await searchInput.fill("ALPHA HOJE");
  await page.waitForTimeout(200);
  eq("busca ignora maiúsculas", (await searchStatus.innerText()).trim(), "2 tarefas encontradas");
  await searchInput.fill("  alpha  ");
  await page.waitForTimeout(200);
  eq("busca ignora espaços nas pontas", (await searchStatus.innerText()).trim(), "2 tarefas encontradas");

  await nav("Tabela");
  await selectBoard("Trabalho Painel");
  check("busca filtra Tabela: só Alpha",
    await page.locator(".table-view").getByText("Alpha hoje").first().isVisible() &&
    (await page.locator(".table-view").getByText("Beta hoje fazendo").count()) === 0);
  await nav("Kanban");
  await page.getByRole("region", { name: /A fazer, 1 tarefa/ }).waitFor();
  check("busca filtra Kanban: Alpha em A fazer, resto vazio",
    await page.getByRole("region", { name: /A fazer, 1 tarefa/ }).getByText("Alpha hoje").isVisible() &&
    (await page.getByRole("region", { name: /Fazendo, 0 tarefas/ }).count()) === 1);
  await nav("Calendário");
  await page.getByRole("button", { name: "Mês", exact: true }).click();
  await page.waitForTimeout(200);
  check("busca filtra Calendário: Alpha visível, Beta não",
    await page.getByText("Alpha hoje").first().isVisible() &&
    (await page.getByText("Beta hoje fazendo").count()) === 0);

  // Painel com busca ativa: indicadores filtrados, exportação completa.
  await nav("Painel");
  await page.waitForTimeout(300);
  eq("Painel com busca 'alpha': indicadores filtrados", await dashboardCards(),
    { "Para hoje": 1, "Atrasadas": 0, "Concluídas na semana": 0, "Abertas": 2 });
  check("Painel com busca: descrição da exportação continua total",
    await page.getByText("10 tarefas em 3 quadros.").isVisible());
  const csvFiltered = await download(/Exportar planilha/, "busca.csv");
  eq("exportar com busca ativa exporta tudo (10 linhas)",
    parseCsv(csvFiltered.text).length - 1, 10);

  // Busca sem resultado em todas as visões.
  await searchInput.fill("inexistente-xyz");
  await page.waitForTimeout(200);
  eq("busca sem resultado anuncia 0", (await searchStatus.innerText()).trim(), "0 tarefas encontradas");
  eq("Painel sem resultado: cartões zerados", await dashboardCards(),
    { "Para hoje": 0, "Atrasadas": 0, "Concluídas na semana": 0, "Abertas": 0 });
  await nav("Hoje");
  check("Hoje sem resultado: estado vazio",
    await page.getByText("Nada para hoje. Dia livre.").isVisible());
  await nav("Tabela");
  check("Tabela sem resultado: estado vazio",
    await page.getByText("Nenhuma tarefa neste quadro.").isVisible());
  await nav("Kanban");
  eq("Kanban sem resultado: 4 colunas vazias",
    await page.locator(".kanban-empty").count(), 4);

  // Singular + tarefa fora de Hoje.
  await searchInput.fill("formula");
  await page.waitForTimeout(200);
  eq("busca 'formula': singular", (await searchStatus.innerText()).trim(), "1 tarefa encontrada");
  await nav("Hoje");
  check("tarefa de amanhã não entra em Hoje mesmo achada",
    await page.getByText("Nada para hoje. Dia livre.").isVisible());

  // Limpar restaura tudo.
  await searchInput.fill("");
  await page.waitForTimeout(200);
  check("limpar busca remove contador", (await searchStatus.count()) === 0);
  check("limpar busca restaura Hoje",
    await page.locator(".today").getByText("Beta hoje fazendo").isVisible() &&
    await page.locator(".today").getByText("Gama atrasada").isVisible());
  await nav("Painel");
  await page.waitForTimeout(300);
  eq("Painel após limpar: números totais de volta", await dashboardCards(),
    { "Para hoje": 2, "Atrasadas": 1, "Concluídas na semana": 2, "Abertas": 7 });

  check("sem erros de console/página", errors.length === 0, errors.slice(0, 3).join(" | "));
} catch (e) {
  check("fluxo sem exceção", false, e.message.split("\n").slice(0, 3).join(" | "));
  await page.screenshot({ path: `${OUT}/falha.png` }).catch(() => {});
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks OK`);
process.exit(failed.length ? 1 : 0);
