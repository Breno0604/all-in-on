import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

// Teste exaustivo de uso diário (desktop): quadros, tarefas (todos os
// campos), Hoje concluir/reabrir, busca e inspetor.
// Requer o dev server: npm run dev -- --port 5299 --strictPort
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5299";
mkdirSync("/tmp/e2e-allinon", { recursive: true });

const results = [];
const errors = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}
async function step(name, fn) {
  try {
    const detail = await fn();
    check(name, true, typeof detail === "string" ? detail : "");
  } catch (e) {
    check(name, false, String(e.message).split("\n")[0]);
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const iso = (offsetDays) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const HOJE = iso(0);
const ONTEM = iso(-1);
const AMANHA = iso(1);

const browser = await chromium.launch({
  executablePath:
    process.env.HOME +
    "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell",
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.setDefaultTimeout(6000);

const today = page.locator(".today");
const boardsList = page.locator(".boards-list");
const sheet = page.locator(".sheet");
const inspector = page.locator(".task-inspector");
const search = page.getByPlaceholder("Buscar");

async function createBoard(name, colorLabel) {
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill(name);
  if (colorLabel) await page.getByLabel(colorLabel, { exact: true }).check();
  await page.getByRole("button", { name: "Criar quadro" }).click();
  await boardsList.getByText(name, { exact: true }).waitFor();
}

async function createTask({ name, board, due }) {
  await page.getByRole("button", { name: "Nova tarefa" }).click();
  await sheet.getByLabel("Nome").fill(name);
  if (board) await sheet.getByLabel("Quadro").selectOption({ label: board });
  if (due !== undefined) await sheet.getByLabel("Prazo").fill(due);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await sheet.waitFor({ state: "detached" });
}

async function openInspector(taskName) {
  await page.getByRole("button", { name: `Abrir detalhes de ${taskName}` }).first().click();
  await inspector.waitFor();
}
async function closeInspector() {
  await inspector.getByRole("button", { name: "Fechar detalhes" }).click();
  await inspector.waitFor({ state: "detached" });
}

try {
  await page.goto(BASE, { waitUntil: "networkidle" });

  await step("abre vazio: Hoje livre e Nova tarefa desabilitada", async () => {
    assert(await page.getByRole("heading", { name: "Hoje" }).isVisible(), "sem título Hoje");
    assert(await today.getByText("Nada para hoje. Dia livre.").isVisible(), "sem estado vazio");
    assert(await page.getByRole("button", { name: "Nova tarefa" }).isDisabled(), "Nova tarefa habilitada sem quadro");
    assert(await page.getByText("Nenhum quadro ainda.").isVisible(), "sem estado vazio de quadros");
  });

  await step("quadro: nome vazio é recusado e Cancelar fecha", async () => {
    await page.getByRole("button", { name: "+ Novo quadro" }).click();
    await page.getByRole("button", { name: "Criar quadro" }).click();
    assert(await page.getByRole("alert").filter({ hasText: "Dê um nome ao quadro." }).isVisible(), "sem erro de nome vazio");
    await page.getByRole("button", { name: "Cancelar" }).click();
    assert((await page.getByLabel("Nome do quadro").count()) === 0, "formulário não fechou");
  });

  await step("quadro: criar Trabalho (azul) e Pessoal (rosa), selecionar", async () => {
    await createBoard("Trabalho", "Azul");
    await createBoard("Pessoal", "Rosa");
    await boardsList.getByRole("button", { name: /Trabalho/ }).first().click();
    const current = await boardsList.locator("[aria-current='true']").textContent();
    assert(current.includes("Trabalho"), `selecionado=${current}`);
  });

  await step("quadro: nome duplicado (outra caixa) é recusado", async () => {
    await page.getByRole("button", { name: "+ Novo quadro" }).click();
    await page.getByLabel("Nome do quadro").fill("trabalho");
    await page.getByRole("button", { name: "Criar quadro" }).click();
    assert(await page.getByRole("alert").filter({ hasText: "Já existe um quadro com esse nome." }).isVisible(), "duplicado aceito");
    await page.getByRole("button", { name: "Cancelar" }).click();
  });

  await step("quadro: editar nome e cor; cancelar edição não altera", async () => {
    await page.getByRole("button", { name: "Editar quadro Pessoal" }).click();
    await page.getByLabel("Nome do quadro").fill("Casa");
    await page.getByLabel("Verde-azulado", { exact: true }).check();
    await page.getByRole("button", { name: "Salvar" }).click();
    await boardsList.getByText("Casa", { exact: true }).waitFor();
    const dot = boardsList.locator(".boards-row", { hasText: "Casa" }).locator(".boards-row__dot");
    const bg = await dot.evaluate((el) => el.style.background);
    assert(bg.includes("0, 168, 168") || bg.includes("#00a8a8"), `cor=${bg}`);
    await page.getByRole("button", { name: "Editar quadro Casa" }).click();
    await page.getByLabel("Nome do quadro").fill("Não salva");
    await page.getByRole("button", { name: "Cancelar" }).click();
    assert(await boardsList.getByText("Casa", { exact: true }).isVisible(), "cancelar alterou o nome");
    assert((await boardsList.getByText("Não salva").count()) === 0, "nome cancelado apareceu");
  });

  await step("tarefas: criar com todos os prazos e quadros", async () => {
    await createTask({ name: "Revisão de ordens", due: ONTEM });
    await createTask({ name: "Ligar para equipe", due: HOJE });
    await createTask({ name: "Planejar semana", due: AMANHA });
    await createTask({ name: "Sem prazo definido", due: "" });
    await createTask({ name: "Repetida", due: HOJE });
    await createTask({ name: "Repetida", due: HOJE });
    await createTask({ name: "Comprar filtro", board: "Casa", due: HOJE });
    await createTask({ name: "Ação #1 — çãõ & <teste>", due: HOJE });
  });

  await step("Hoje: atrasada primeiro, hoje entra, futura e sem prazo fora", async () => {
    const names = await today.locator(".today-name").allTextContents();
    assert(names[0] === "Revisão de ordens", `primeira=${names[0]} lista=${names.join("|")}`);
    for (const n of ["Ligar para equipe", "Comprar filtro", "Ação #1 — çãõ & <teste>"])
      assert(names.includes(n), `faltou ${n}`);
    assert(names.filter((n) => n === "Repetida").length === 2, "duplicadas não são 2");
    assert(!names.includes("Planejar semana"), "futura entrou em Hoje");
    assert(!names.includes("Sem prazo definido"), "sem prazo entrou em Hoje");
    assert(await today.getByText(/Atrasada/).isVisible(), "sem selo de atrasada");
    assert(await today.getByRole("heading", { name: "Trabalho" }).isVisible(), "sem grupo Trabalho");
    assert(await today.getByRole("heading", { name: "Casa" }).isVisible(), "sem grupo Casa");
  });

  await step("folha Nova tarefa: nome vazio desabilita, Esc fecha, prazo volta a hoje", async () => {
    await page.getByRole("button", { name: "Nova tarefa" }).click();
    assert(await page.getByRole("button", { name: "Criar tarefa" }).isDisabled(), "criar habilitado sem nome");
    const due = await sheet.getByLabel("Prazo").inputValue();
    assert(due === HOJE, `prazo inicial=${due}, esperado hoje (não o da tarefa anterior)`);
    await sheet.getByLabel("Prazo").fill(AMANHA);
    await page.keyboard.press("Escape");
    await sheet.waitFor({ state: "detached", timeout: 2000 });
    await page.getByRole("button", { name: "Nova tarefa" }).click();
    const due2 = await sheet.getByLabel("Prazo").inputValue();
    assert(due2 === HOJE, `prazo vazou da abertura anterior: ${due2}`);
    await page.keyboard.press("Escape");
    await sheet.waitFor({ state: "detached", timeout: 2000 });
  });

  await step("busca: sem acento, caixa alta, duplicadas, vazia e limpar", async () => {
    await search.fill("revisao");
    await page.waitForTimeout(250);
    assert(await today.getByText("Revisão de ordens").isVisible(), "busca sem acento não achou");
    await search.fill("LIGAR");
    await page.waitForTimeout(250);
    assert(await today.getByText("Ligar para equipe").isVisible(), "busca caixa alta não achou");
    assert((await today.getByText("Revisão de ordens").count()) === 0, "busca não filtrou");
    await search.fill("repetida");
    await page.waitForTimeout(250);
    assert((await today.locator(".today-name").count()) === 2, "busca duplicadas != 2");
    assert(await page.getByText("2 tarefas encontradas").isVisible(), "sem anúncio de resultados");
    await search.fill("xyz-inexistente");
    await page.waitForTimeout(250);
    assert(await today.getByText("Nada para hoje. Dia livre.").isVisible(), "busca vazia sem estado vazio");
    await search.fill("");
    await page.waitForTimeout(250);
    assert(await today.getByText("Ligar para equipe").isVisible(), "limpar busca não restaurou");
  });

  await step("Hoje: concluir sai, reabrir pelo kanban volta", async () => {
    await search.fill("");
    await page.waitForTimeout(250);
    await page.getByRole("button", { name: /Marcar “Ligar para equipe” como concluída/ }).click();
    await page.waitForTimeout(250);
    assert((await today.getByText("Ligar para equipe").count()) === 0, "concluída continua em Hoje");
    await page.locator(".sidenav").getByRole("button", { name: "Kanban" }).click();
    await page.getByRole("region", { name: /Feito,/ }).waitFor();
    const feito = page.getByRole("region", { name: /Feito, 1 tarefa/ });
    assert(await feito.getByText("Ligar para equipe").isVisible(),
      "não foi para Feito no kanban: " + (await page.locator("body").innerText()).replace(/\n+/g, " | ").slice(0, 600));
    await page.getByLabel("Mover Ligar para equipe para outra coluna").selectOption("A fazer");
    await page.locator(".sidenav").getByRole("button", { name: "Hoje" }).click();
    await today.waitFor();
    await page.waitForTimeout(250);
    assert(await today.getByText("Ligar para equipe").isVisible(), "reaberta não voltou a Hoje");
  });

  await step("inspetor: prioridade, hora e notas persistem ao reabrir", async () => {
    await page.locator(".sidenav").getByRole("button", { name: "Hoje" }).click();
    await today.waitFor();
    await openInspector("Ligar para equipe");
    assert(await inspector.getByRole("heading", { name: "Ligar para equipe" }).isVisible(), "título errado");
    await inspector.getByLabel("Prioridade").selectOption("Alta");
    await inspector.getByLabel("Hora").fill("09:30");
    await inspector.getByLabel("Notas").fill("Ligar antes da reunião.\nLevar a lista de ordens.");
    await inspector.getByLabel("Status").focus(); // blur salva a nota
    await page.waitForTimeout(200);
    await closeInspector();
    const row = today.locator(".today-task", { hasText: "Ligar para equipe" });
    assert(await row.getByText("Alta").isVisible(), "prioridade não aparece em Hoje");
    assert((await row.textContent()).includes("09:30"), "hora não aparece em Hoje");
    await openInspector("Ligar para equipe");
    assert((await inspector.getByLabel("Prioridade").inputValue()) === "Alta", "prioridade não persistiu");
    assert((await inspector.getByLabel("Hora").inputValue()) === "09:30", "hora não persistiu");
    assert((await inspector.getByLabel("Data").inputValue()) === HOJE, "data não persistiu");
    assert((await inspector.getByLabel("Notas").inputValue()).includes("Levar a lista"), "nota não persistiu");
  });

  await step("inspetor: trocar prioridade e limpar; status Fazendo reflete em Hoje", async () => {
    for (const p of ["Média", "Baixa"]) {
      await inspector.getByLabel("Prioridade").selectOption(p);
      assert((await inspector.getByLabel("Prioridade").inputValue()) === p, `prioridade ${p}`);
    }
    await inspector.getByLabel("Prioridade").selectOption("");
    await inspector.getByLabel("Status").selectOption("Fazendo");
    await closeInspector();
    const row = today.locator(".today-task", { hasText: "Ligar para equipe" });
    assert(await row.getByText("Fazendo").isVisible(), "status Fazendo não refletiu");
    assert((await row.getByText("Baixa").count()) === 0, "prioridade limpa ainda aparece");
    await openInspector("Ligar para equipe");
    await inspector.getByLabel("Status").selectOption("A fazer");
  });

  await step("inspetor: prazo amanhã sai de Hoje; limpar data limpa e trava hora", async () => {
    await inspector.getByLabel("Data").fill(AMANHA);
    await page.waitForTimeout(200);
    assert((await today.getByText("Ligar para equipe").count()) === 0, "amanhã continua em Hoje");
    assert((await inspector.getByLabel("Hora").inputValue()) === "09:30", "trocar data perdeu a hora");
    await inspector.getByLabel("Data").fill(HOJE);
    await page.waitForTimeout(200);
    assert(await today.getByText("Ligar para equipe").isVisible(), "voltar a hoje não restaurou");
    await inspector.getByLabel("Data").fill("");
    await page.waitForTimeout(200);
    assert((await inspector.getByLabel("Hora").inputValue()) === "", "limpar data não limpou hora");
    assert(await inspector.getByLabel("Hora").isDisabled(), "hora habilitada sem data");
    await inspector.getByLabel("Data").fill(HOJE);
    await inspector.getByLabel("Hora").fill("14:00");
    await page.waitForTimeout(200);
    assert(await today.getByText("Ligar para equipe").isVisible(), "não voltou a Hoje");
  });

  await step("inspetor: nota salva com Ctrl+Enter e ao fechar com Esc", async () => {
    await inspector.getByLabel("Notas").fill("Nota via Ctrl+Enter");
    await inspector.getByLabel("Notas").press("Control+Enter");
    await page.waitForTimeout(200);
    await closeInspector();
    await openInspector("Ligar para equipe");
    assert((await inspector.getByLabel("Notas").inputValue()) === "Nota via Ctrl+Enter", "Ctrl+Enter não salvou");
    await inspector.getByLabel("Notas").fill("Nota fechada com Esc");
    await page.keyboard.press("Escape");
    await inspector.waitFor({ state: "detached" });
    await openInspector("Ligar para equipe");
    assert((await inspector.getByLabel("Notas").inputValue()) === "Nota fechada com Esc", "Esc perdeu a nota digitada");
    await inspector.getByLabel("Notas").fill("");
    await inspector.getByLabel("Status").focus();
    await page.waitForTimeout(200);
    await closeInspector();
    await openInspector("Ligar para equipe");
    assert((await inspector.getByLabel("Notas").inputValue()) === "", "limpar nota não persistiu");
    await closeInspector();
  });

  await step("inspetor: excluir pede confirmação, cancelar mantém, excluir remove só uma duplicada", async () => {
    await openInspector("Repetida");
    await inspector.getByRole("button", { name: "Excluir tarefa" }).click();
    assert(await inspector.getByText("Excluir esta tarefa? Não dá para desfazer.").isVisible(), "sem confirmação");
    await inspector.getByRole("button", { name: "Cancelar" }).click();
    await closeInspector();
    assert((await today.locator(".today-name", { hasText: "Repetida" }).count()) === 2, "cancelar excluiu");
    await openInspector("Repetida");
    await inspector.getByRole("button", { name: "Excluir tarefa" }).click();
    await inspector.getByRole("button", { name: "Excluir", exact: true }).click();
    await inspector.waitFor({ state: "detached" });
    await page.waitForTimeout(250);
    assert((await today.locator(".today-name", { hasText: "Repetida" }).count()) === 1, "excluir duplicada removeu as duas ou nenhuma");
  });

  await step("quadro: excluir avisa total de tarefas (inclui concluída), cancelar mantém", async () => {
    await page.getByRole("button", { name: /Marcar “Comprar filtro” como concluída/ }).click();
    await page.waitForTimeout(250);
    await page.getByRole("button", { name: "Excluir quadro Casa" }).click();
    const confirm = page.getByRole("group", { name: "Confirmar exclusão de Casa" });
    assert((await confirm.textContent()).includes("1 tarefa"), `aviso sem total: ${await confirm.textContent()}`);
    await confirm.getByRole("button", { name: "Cancelar" }).click();
    assert(await boardsList.getByText("Casa", { exact: true }).isVisible(), "cancelar excluiu quadro");
  });

  await step("quadro: excluir confirma, apaga tarefas junto e seleção cai no outro", async () => {
    await boardsList.getByRole("button", { name: /Casa/ }).first().click();
    await page.getByRole("button", { name: "Excluir quadro Casa" }).click();
    await page.getByRole("group", { name: "Confirmar exclusão de Casa" })
      .getByRole("button", { name: "Excluir", exact: true }).click();
    await page.waitForTimeout(300);
    assert((await boardsList.getByText("Casa", { exact: true }).count()) === 0, "quadro não sumiu");
    await search.fill("Comprar filtro");
    await page.waitForTimeout(250);
    assert((await today.getByText("Comprar filtro").count()) === 0, "tarefa do quadro excluído sobrou");
    await search.fill("");
    const current = await boardsList.locator("[aria-current='true']").textContent();
    assert(current.includes("Trabalho"), `seleção após excluir=${current}`);
  });

  await step("quadro: renomear reflete no grupo de Hoje; editar para nome existente é recusado", async () => {
    await createBoard("Estudos", "Laranja");
    await page.getByRole("button", { name: "Editar quadro Estudos" }).click();
    await page.getByLabel("Nome do quadro").fill("Trabalho");
    await page.getByRole("button", { name: "Salvar" }).click();
    assert(await page.getByRole("alert").filter({ hasText: "Já existe um quadro com esse nome." }).isVisible(), "renomear duplicado aceito");
    await page.getByRole("button", { name: "Cancelar" }).click();
    await page.getByRole("button", { name: "Editar quadro Trabalho" }).click();
    await page.getByLabel("Nome do quadro").fill("Trabalho Editado");
    await page.getByLabel("Roxo", { exact: true }).check();
    await page.getByRole("button", { name: "Salvar" }).click();
    await page.waitForTimeout(250);
    assert(await today.getByRole("heading", { name: "Trabalho Editado" }).isVisible(), "grupo Hoje não renomeou");
  });

  await step("sem overflow horizontal e sem erros de console/página", async () => {
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert(overflow <= 0, `overflow=${overflow}px`);
    assert(errors.length === 0, errors.slice(0, 3).join(" | "));
  });
} catch (e) {
  check("fluxo sem exceção", false, String(e.message).split("\n")[0]);
  await page.screenshot({ path: "/tmp/e2e-allinon/exaustivo-desktop-falha.png" }).catch(() => {});
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks OK`);
process.exit(failed.length ? 1 : 0);
