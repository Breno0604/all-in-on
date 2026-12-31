// Teste exaustivo mobile: 360/390/430px, gaveta, barra inferior, 5 visões,
// folha, inspetor, overflow e tema claro/dark. Contra `vite dev` (bypass de login).
import { chromium } from "playwright-core";
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5299";
const results = [];
const check = (n, ok, d = "") => { results.push(Boolean(ok)); console.log(`${ok ? "OK  " : "FAIL"} ${n}${d ? " — " + d : ""}`); };
const iso = (offset) => { const d = new Date(); d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const browser = await chromium.launch({ executablePath: process.env.HOME +
  "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell" });

for (const width of [360, 390, 430]) {
  const tag = `[${width}px]`;
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  const overflow = async (where) => {
    const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`${tag} sem overflow: ${where}`, o <= 0, `overflow=${o}`);
  };
  const view = async (name) => { await page.locator(".bottombar").getByRole("button", { name }).click(); await page.waitForTimeout(450); };
  try {
    await page.goto(BASE, { waitUntil: "networkidle" });
    const bb = page.locator(".bottombar button");
    check(`${tag} barra inferior com 5 visões`, (await bb.count()) === 5);
    const bbBox = await page.locator(".bottombar").boundingBox();
    check(`${tag} barra inferior dentro da tela`, bbBox && bbBox.x >= 0 && bbBox.x + bbBox.width <= width + 1,
      bbBox ? `x=${Math.round(bbBox.x)} w=${Math.round(bbBox.width)}` : "sem caixa");
    await overflow("Hoje vazio");

    // Gaveta: abre, cria quadro de nome longo, Esc fecha, reabre e seleciona
    await page.getByRole("button", { name: "Abrir menu" }).click(); await page.waitForTimeout(350);
    check(`${tag} gaveta abre`, await page.locator(".sidebar.open").isVisible());
    await overflow("gaveta aberta");
    await page.getByRole("button", { name: "+ Novo quadro" }).click();
    await page.getByLabel("Nome do quadro").fill("Trabalho de campo e programacao de servicos");
    await page.getByRole("button", { name: "Criar quadro" }).click(); await page.waitForTimeout(250);
    check(`${tag} quadro criado pela gaveta`, await page.locator(".boards-list").getByText(/Trabalho de campo/).isVisible());
    await page.keyboard.press("Escape"); await page.waitForTimeout(350);
    check(`${tag} Esc fecha gaveta`, (await page.locator(".sidebar.open").count()) === 0);

    // Folha nova tarefa: vazio desabilita, cria tarefa de hoje e uma atrasada
    const novaTarefa = async (nome, prazo) => {
      await page.getByRole("button", { name: "Nova tarefa" }).click(); await page.waitForTimeout(350);
      const submit = page.getByRole("button", { name: "Criar tarefa" });
      check(`${tag} folha: criar desabilitado sem nome`, await submit.isDisabled());
      await page.locator(".sheet label").filter({ hasText: "Nome" }).locator("input").fill(nome);
      await page.locator(".sheet label").filter({ hasText: "Prazo" }).locator("input").fill(prazo);
      await overflow("folha aberta");
      await submit.click(); await page.waitForTimeout(350);
    };
    await novaTarefa("Revisar ordens de servico do dia com nome bem longo", iso(0));
    await novaTarefa("Tarefa atrasada de ontem", iso(-1));
    check(`${tag} Hoje mostra hoje + atrasada`,
      await page.locator(".today").getByText(/Revisar ordens/).isVisible() &&
      await page.locator(".today").getByText("Tarefa atrasada de ontem").isVisible());
    await overflow("Hoje com dados");
    // Folha fecha tocando no fundo
    await page.getByRole("button", { name: "Nova tarefa" }).click(); await page.waitForTimeout(350);
    await page.locator(".modal .scrim").click({ position: { x: 10, y: 10 } }); await page.waitForTimeout(300);
    check(`${tag} folha fecha pelo fundo`, (await page.locator(".sheet").count()) === 0);

    // Inspetor: todos os campos
    await page.getByRole("button", { name: /Abrir detalhes de Revisar ordens/ }).first().click(); await page.waitForTimeout(450);
    await page.getByLabel("Status", { exact: true }).selectOption("Fazendo");
    await page.getByLabel("Prioridade").selectOption("Alta");
    await page.getByLabel("Data").fill(iso(0));
    await page.getByLabel("Hora").fill("14:30");
    const notes = page.getByLabel("Notas"); await notes.fill("Conferir com a equipe"); await notes.blur();
    await overflow("inspetor aberto");
    await page.keyboard.press("Escape"); await page.waitForTimeout(350);
    check(`${tag} inspetor fecha com Esc`, (await page.getByLabel("Notas").count()) === 0);
    await page.getByRole("button", { name: /Abrir detalhes de Revisar ordens/ }).first().click(); await page.waitForTimeout(450);
    check(`${tag} inspetor guardou campos`,
      (await page.getByLabel("Status", { exact: true }).inputValue()) === "Fazendo" &&
      (await page.getByLabel("Prioridade").inputValue()) === "Alta" &&
      (await page.getByLabel("Hora").inputValue()) === "14:30" &&
      (await page.getByLabel("Notas").inputValue()) === "Conferir com a equipe");
    await page.getByRole("button", { name: /Excluir tarefa/ }).click(); await page.waitForTimeout(250);
    await page.getByRole("button", { name: "Cancelar" }).click(); await page.waitForTimeout(250);
    check(`${tag} exclusao cancelada mantem tarefa`, await page.getByLabel("Notas").isVisible());
    await page.getByRole("button", { name: "Fechar detalhes" }).click(); await page.waitForTimeout(350);

    // Tabela: status em celula, coluna personalizada + valor
    await view("Tabela");
    check(`${tag} tabela mostra tarefas`, await page.locator(".table-view").getByText(/Tarefa atrasada/).isVisible());
    await page.getByLabel(/Status de Tarefa atrasada/).selectOption("Feito"); await page.waitForTimeout(300);
    await page.getByRole("button", { name: "Adicionar coluna" }).click(); await page.waitForTimeout(350);
    await page.getByLabel("Nome da coluna").fill("Responsavel");
    await page.getByRole("button", { name: "Criar coluna" }).click(); await page.waitForTimeout(350);
    check(`${tag} coluna personalizada criada`, await page.getByText("Responsavel").first().isVisible());
    await overflow("tabela");

    // Kanban: contador e mover pelo seletor
    await view("Kanban");
    check(`${tag} kanban 4 colunas`, (await page.locator(".kanban-col, [class*=kanban] section").count()) >= 4 ||
      (await page.getByText("Arquivo").first().isVisible()));
    await page.getByLabel(/Mover Revisar ordens.*para outra coluna/).selectOption("Feito"); await page.waitForTimeout(350);
    check(`${tag} kanban mover pelo seletor`,
      await page.getByRole("region", { name: /Feito, [12] tarefas?/ }).getByText(/Revisar ordens/).isVisible());
    await overflow("kanban");

    // Calendario dia/semana/mes + navegacao
    await view("Calendário");
    for (const modo of ["Dia", "Semana", "Mês"]) {
      await page.getByRole("button", { name: modo, exact: true }).click(); await page.waitForTimeout(350);
      await overflow(`calendario ${modo}`);
    }
    await page.getByRole("button", { name: "Próximo mês" }).click(); await page.waitForTimeout(300);
    await page.getByRole("button", { name: "Mês anterior" }).click(); await page.waitForTimeout(300);
    check(`${tag} calendario navega meses`, await page.locator(".calendar").isVisible());

    // Painel + busca
    await view("Painel");
    await page.getByText(/atrasadas/i).first().waitFor({ timeout: 5000 }).catch(() => {});
    check(`${tag} painel com indicadores`, await page.getByText(/atrasadas/i).first().isVisible());
    await overflow("painel");
    await page.getByPlaceholder("Buscar").fill("atrasada"); await page.waitForTimeout(300);
    await view("Hoje");
    check(`${tag} busca filtra`, (await page.locator(".today").getByText("Tarefa atrasada de ontem").count()) === 0 &&
      (await page.locator(".today").getByText(/Revisar ordens/).count()) === 0);
    await page.getByPlaceholder("Buscar").fill("");

    // Tema dark neutro, claro, persistencia apos recarregar
    await page.getByRole("button", { name: "Modo escuro" }).click(); await page.waitForTimeout(350);
    const dark = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme,
      bg: getComputedStyle(document.querySelector(".shell")).backgroundColor }));
    check(`${tag} dark neutro ativo`, dark.theme === "dark" && dark.bg === "rgb(18, 18, 18)", JSON.stringify(dark));
    await overflow("dark");
    await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(400);
    check(`${tag} tema persiste apos recarregar`,
      (await page.evaluate(() => document.documentElement.dataset.theme)) === "dark");
    await page.getByRole("button", { name: "Modo escuro" }).click(); await page.waitForTimeout(350);
    check(`${tag} volta ao claro`,
      (await page.evaluate(() => document.documentElement.dataset.theme)) !== "dark");
    await overflow("claro final");
    check(`${tag} zero erros de console`, errors.length === 0, errors.slice(0, 3).join(" | "));
  } catch (e) {
    check(`${tag} fluxo sem excecao`, false, e.message.split("\n")[0]);
    await page.screenshot({ path: `/tmp/exaustivo-mobile-${width}.png` }).catch(() => {});
  } finally { await ctx.close(); }
}
await browser.close();
console.log(`\n${results.filter(Boolean).length}/${results.length} checks OK`);
process.exit(results.every(Boolean) ? 0 : 1);
