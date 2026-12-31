// Teste exaustivo da Tabela: colunas texto/número/data/escolha,
// criar/editar célula válida e inválida/excluir, status, prioridade
// (via inspetor) e tarefas com nomes duplicados.
// Rodar: npm run dev -- --port 5299 --strictPort  (outro terminal)
//        node scripts/e2e/exaustivo-tabela.mjs
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5299";
const results = [];
const errors = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
};

const browser = await chromium.launch({
  executablePath:
    process.env.HOME +
    "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell",
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(e.message));

const rows = () => page.locator(".table-view__table tbody tr");
const cellBtn = (row, col) =>
  rows().nth(row).getByRole("button", { name: new RegExp(`^Editar ${col} de`) });
const cellText = async (row, col) => (await cellBtn(row, col).innerText()).trim();

async function addTask(name) {
  await page.getByRole("button", { name: "Nova tarefa" }).click();
  await page.locator(".sheet input").first().fill(name);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await page.waitForTimeout(200);
}

async function addColumn(name, typeLabel, options) {
  await page.getByRole("button", { name: "Adicionar coluna" }).click();
  await page.getByLabel("Nome da coluna").fill(name);
  await page.locator(".table-view__new-column select").selectOption({ label: typeLabel });
  if (options !== undefined)
    await page.getByLabel(/Opções/).fill(options);
  await page.getByRole("button", { name: "Criar coluna" }).click();
  await page.waitForTimeout(300);
}

async function editCell(row, col, value, commit = "Enter") {
  await cellBtn(row, col).click();
  const input = rows().nth(row).locator("input, select").last();
  await input.fill(value);
  if (commit === "Enter") await page.keyboard.press("Enter");
  else if (commit === "Escape") await page.keyboard.press("Escape");
  else await page.locator(".table-view__group h2").click(); // blur
  await page.waitForTimeout(250);
}

try {
  await page.goto(BASE, { waitUntil: "networkidle" });

  // Quadro + 3 tarefas, duas com o mesmo nome
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill("Tabela Exaustiva");
  await page.getByRole("button", { name: "Criar quadro" }).click();
  await addTask("Repetida");
  await addTask("Repetida");
  await addTask("Única");
  await page.locator(".sidenav").getByRole("button", { name: "Tabela" }).click();
  await page.waitForTimeout(400);
  check("tabela com 3 tarefas (2 nomes duplicados)", (await rows().count()) === 3);

  // Criar os 4 tipos de coluna
  await addColumn("Responsável", "Texto");
  check("coluna texto criada", await page.getByRole("columnheader", { name: /Responsável/ }).isVisible());
  await addColumn("Valor", "Número");
  check("coluna número criada", await page.getByRole("columnheader", { name: /Valor/ }).isVisible());
  await addColumn("Entrega", "Data");
  check("coluna data criada", await page.getByRole("columnheader", { name: /Entrega/ }).isVisible());
  await addColumn("Etapa", "Escolha", "Novo, Andando, Pronto");
  check("coluna escolha criada", await page.getByRole("columnheader", { name: /Etapa/ }).isVisible());

  // Coluna inválida: nome duplicado
  await addColumn("Responsável", "Texto");
  const alert1 = page.getByRole("alert");
  check("nome de coluna duplicado recusado com erro",
    (await alert1.count()) > 0 && (await page.getByRole("columnheader", { name: /Responsável/ }).count()) === 1,
    await alert1.first().innerText().catch(() => ""));
  await page.getByRole("button", { name: "Cancelar" }).click();
  await page.waitForTimeout(200);

  // Coluna inválida: escolha sem opções
  await addColumn("Sem Opções", "Escolha", "");
  check("escolha sem opções recusada",
    (await page.getByRole("alert").count()) > 0 &&
    (await page.getByRole("columnheader", { name: /Sem Opções/ }).count()) === 0);
  await page.getByRole("button", { name: "Cancelar" }).click();
  await page.waitForTimeout(200);

  // Célula texto válida (Enter) e edição posterior (blur)
  await editCell(0, "Responsável", "Breno");
  check("texto salvo com Enter", (await cellText(0, "Responsável")) === "Breno");
  await editCell(0, "Responsável", "Breno Barroso", "blur");
  check("texto editado com blur", (await cellText(0, "Responsável")) === "Breno Barroso");

  // Esc cancela edição de texto
  await editCell(0, "Responsável", "Não deve salvar", "Escape");
  check("Esc cancela e mantém valor", (await cellText(0, "Responsável")) === "Breno Barroso");

  // Número válido pt-BR e inválido
  await editCell(0, "Valor", "1.234,56");
  check("número 1.234,56 formatado pt-BR", (await cellText(0, "Valor")) === "1.234,56", await cellText(0, "Valor"));
  await cellBtn(0, "Valor").click();
  const numInput = rows().nth(0).locator("input").last();
  await numInput.fill("abc");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(250);
  check("número inválido mostra erro e mantém edição aberta",
    (await page.getByRole("alert").count()) > 0 && (await numInput.count()) > 0,
    await page.getByRole("alert").first().innerText().catch(() => ""));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(250);
  check("após Esc número antigo permanece", (await cellText(0, "Valor")) === "1.234,56");

  // Número negativo e limpar célula
  await editCell(2, "Valor", "-42,5");
  check("número negativo aceito", (await cellText(2, "Valor")) === "-42,5", await cellText(2, "Valor"));
  await editCell(2, "Valor", "");
  check("limpar número esvazia célula", (await cellText(2, "Valor")) === "—");

  // Data válida, exibição pt-BR, limpar
  await editCell(0, "Entrega", "2027-01-15");
  check("data exibida 15/01/2027", (await cellText(0, "Entrega")) === "15/01/2027", await cellText(0, "Entrega"));
  await editCell(0, "Entrega", "");
  check("limpar data esvazia célula", (await cellText(0, "Entrega")) === "—");
  await editCell(0, "Entrega", "2027-02-28");
  check("data reeditada após limpar", (await cellText(0, "Entrega")) === "28/02/2027");

  // Escolha: selecionar, trocar e limpar
  await cellBtn(0, "Etapa").click();
  await rows().nth(0).locator("select").last().selectOption("Andando");
  await page.locator(".table-view__group h2").click();
  await page.waitForTimeout(300);
  check("escolha Andando salva", (await cellText(0, "Etapa")) === "Andando", await cellText(0, "Etapa"));
  await cellBtn(0, "Etapa").click();
  await rows().nth(0).locator("select").last().selectOption("Pronto");
  await page.locator(".table-view__group h2").click();
  await page.waitForTimeout(300);
  check("escolha trocada para Pronto", (await cellText(0, "Etapa")) === "Pronto");
  await cellBtn(0, "Etapa").click();
  await rows().nth(0).locator("select").last().selectOption("");
  await page.locator(".table-view__group h2").click();
  await page.waitForTimeout(300);
  check("escolha limpa volta a —", (await cellText(0, "Etapa")) === "—");

  // Nomes duplicados: editar a 2ª Repetida não toca a 1ª
  await editCell(1, "Responsável", "Outra pessoa");
  check("duplicada: 2ª linha editada", (await cellText(1, "Responsável")) === "Outra pessoa");
  check("duplicada: 1ª linha intacta", (await cellText(0, "Responsável")) === "Breno Barroso");

  // Status: ciclo completo na Única + duplicada isolada
  const statusSel = (row) => rows().nth(row).locator("select").first();
  for (const s of ["Fazendo", "Feito", "Arquivo", "A fazer"]) {
    await statusSel(2).selectOption(s);
    await page.waitForTimeout(200);
    check(`status Única -> ${s}`, (await statusSel(2).inputValue()) === s);
  }
  await statusSel(1).selectOption("Feito");
  await page.waitForTimeout(200);
  check("status da 2ª Repetida muda só nela",
    (await statusSel(1).inputValue()) === "Feito" && (await statusSel(0).inputValue()) === "A fazer");
  const battery = await page.locator(".table-view__battery").getAttribute("aria-label");
  check("bateria reflete 1 feito de 3", /33% feito/.test(battery ?? ""), battery ?? "");

  // Prioridade via inspetor (tabela só exibe)
  await rows().nth(2).getByRole("button", { name: "Abrir detalhes de Única" }).click();
  await page.waitForTimeout(400);
  await page.getByLabel("Prioridade", { exact: true }).selectOption("Alta");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  check("prioridade Alta aparece na tabela",
    (await rows().nth(2).locator(".table-view__priority").innerText()).trim() === "Alta");
  await rows().nth(2).getByRole("button", { name: "Abrir detalhes de Única" }).click();
  await page.waitForTimeout(400);
  await page.getByLabel("Prioridade", { exact: true }).selectOption("Baixa");
  await page.getByLabel("Prioridade", { exact: true }).selectOption("");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  check("prioridade removida volta a —",
    (await rows().nth(2).locator(".table-view__priority").count()) === 0);

  // Excluir coluna: cancelar pelo blur, depois confirmar
  await page.getByRole("button", { name: "Excluir coluna Entrega" }).click();
  await page.waitForTimeout(200);
  check("excluir pede confirmação Excluir?",
    await page.getByRole("button", { name: /Confirmar exclusão da coluna Entrega/ }).isVisible());
  await page.locator(".table-view__group h2").click();
  await page.waitForTimeout(200);
  check("blur cancela confirmação, coluna fica",
    (await page.getByRole("columnheader", { name: /Entrega/ }).count()) === 1);
  await page.getByRole("button", { name: "Excluir coluna Entrega" }).click();
  await page.getByRole("button", { name: /Confirmar exclusão da coluna Entrega/ }).click();
  await page.waitForTimeout(300);
  check("coluna Entrega excluída, demais ficam",
    (await page.getByRole("columnheader", { name: /Entrega/ }).count()) === 0 &&
    (await page.getByRole("columnheader", { name: /Responsável/ }).count()) === 1 &&
    (await page.getByRole("columnheader", { name: /Etapa/ }).count()) === 1);

  // Adicionar item pela tabela
  await page.getByRole("button", { name: "+ Adicionar item" }).click();
  await page.locator(".sheet input").first().fill("Criada pela tabela");
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await page.waitForTimeout(300);
  check("+ Adicionar item cria tarefa na tabela", (await rows().count()) === 4);

  check("sem erros de console/página", errors.length === 0, errors.slice(0, 3).join(" | "));
} catch (e) {
  check("fluxo sem exceção", false, e.message.split("\n")[0]);
  await page.screenshot({ path: "/tmp/exaustivo-tabela-falha.png" }).catch(() => {});
} finally {
  await browser.close();
}
console.log(`\n${results.filter(Boolean).length}/${results.length} checks OK`);
process.exit(results.every(Boolean) ? 0 : 1);
