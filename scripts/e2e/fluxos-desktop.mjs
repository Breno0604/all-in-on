import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5299";
const results = [];
const errors = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

const browser = await chromium.launch({
  executablePath:
    process.env.HOME +
    "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell",
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));

try {
  await page.goto(BASE, { waitUntil: "networkidle" });
  check("app abre sem login em dev", await page.getByRole("heading", { name: "Hoje" }).isVisible());

  // 1. Criar quadro
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill("Trabalho E2E");
  await page.getByRole("button", { name: "Criar quadro" }).click();
  check("quadro criado aparece na lateral",
    await page.locator(".boards-list").getByText("Trabalho E2E").isVisible());

  // 2. Criar tarefa (prazo padrão = hoje)
  await page.getByRole("button", { name: "Nova tarefa" }).click();
  await page.locator(".sheet input").first().fill("Revisar ordens E2E");
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  check("tarefa aparece em Hoje",
    await page.locator(".today").getByText("Revisar ordens E2E").isVisible());

  // 3. Concluir em Hoje -> sai da lista
  await page.getByRole("button", { name: /Marcar “Revisar ordens E2E” como concluída/ }).click();
  await page.waitForTimeout(300);
  check("concluir remove de Hoje",
    (await page.locator(".today").getByText("Revisar ordens E2E").count()) === 0);

  // 4. Kanban: cartão em Feito, mover para Fazendo pelo seletor
  await page.locator(".sidenav").getByRole("button", { name: "Kanban" }).click();
  const feitoCol = page.getByRole("region", { name: /Feito, 1 tarefa/ });
  await feitoCol.getByText("Revisar ordens E2E").waitFor({timeout:5000}).catch(()=>{});
  check("kanban mostra cartão em Feito", await feitoCol.getByText("Revisar ordens E2E").isVisible());
  await page.getByLabel("Mover Revisar ordens E2E para outra coluna").selectOption("Fazendo");
  await page.waitForTimeout(300);
  const fazendoCol = page.getByRole("region", { name: /Fazendo, 1 tarefa/ });
  check("mover no kanban muda de coluna", await fazendoCol.getByText("Revisar ordens E2E").isVisible());
  check("contador Feito zerou",
    (await page.getByRole("region", { name: /Feito, 0 tarefas/ }).count()) === 1);

  // 5. Calendário mês + dia
  await page.locator(".sidenav").getByRole("button", { name: "Calendário" }).click();
  await page.getByRole("button", { name: "Mês", exact: true }).click();
  await page.waitForTimeout(300);
  check("calendário mês mostra tarefa", await page.getByText("Revisar ordens E2E").first().isVisible());
  await page.getByRole("button", { name: "Dia", exact: true }).click();
  await page.waitForTimeout(300);
  check("calendário dia mostra tarefa", await page.getByText("Revisar ordens E2E").first().isVisible());
  await page.getByRole("button", { name: "Semana", exact: true }).click();
  await page.waitForTimeout(300);
  check("calendário semana mostra tarefa", await page.getByText("Revisar ordens E2E").first().isVisible());

  // 6. Painel + exportação CSV e JSON
  await page.locator(".sidenav").getByRole("button", { name: "Painel" }).click();
  await page.waitForTimeout(300);
  const [csvDl] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /Exportar planilha/ }).click(),
  ]);
  const csvPath = "/tmp/e2e-allinon/export.csv";
  await csvDl.saveAs(csvPath);
  const csv = readFileSync(csvPath, "utf8");
  check("export CSV contém tarefa e quadro",
    csv.includes("Revisar ordens E2E") && csv.includes("Trabalho E2E"),
    `arquivo=${csvDl.suggestedFilename()}`);

  const [jsonDl] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /Exportar tudo/ }).click(),
  ]);
  const jsonPath = "/tmp/e2e-allinon/export.json";
  await jsonDl.saveAs(jsonPath);
  const data = JSON.parse(readFileSync(jsonPath, "utf8"));
  const tasks = data.tasks ?? data.data?.tasks ?? [];
  check("export JSON válido com a tarefa",
    JSON.stringify(data).includes("Revisar ordens E2E"),
    `chaves=${Object.keys(data).join(",")} tarefas=${Array.isArray(tasks) ? tasks.length : "?"}`);

  // 7. Tabela: status célula cheia troca para Feito
  await page.locator(".sidenav").getByRole("button", { name: "Tabela" }).click();
  await page.waitForTimeout(300);
  check("tabela mostra tarefa", await page.getByText("Revisar ordens E2E").first().isVisible());

  check("sem erros de console/página", errors.length === 0, errors.slice(0, 3).join(" | "));
} catch (e) {
  check("fluxo sem exceção", false, e.message.split("\n")[0]);
  await page.screenshot({ path: "/tmp/e2e-allinon/falha.png" }).catch(() => {});
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks OK`);
process.exit(failed.length ? 1 : 0);
