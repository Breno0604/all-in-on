import { chromium } from "playwright-core";
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5299";
const results = []; const errors = [];
const check = (n, ok, d="") => { results.push(ok); console.log(`${ok?"OK  ":"FAIL"} ${n}${d?" — "+d:""}`); };
const browser = await chromium.launch({ executablePath: process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell" });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } }); // celular
page.on("console", m => { if (m.type()==="error") errors.push(m.text()); });
page.on("pageerror", e => errors.push(e.message));
try {
  await page.goto(BASE, { waitUntil: "networkidle" });
  // criar quadro pela gaveta mobile
  await page.getByRole("button", { name: "Abrir menu" }).click();
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill("Casa");
  await page.getByRole("button", { name: "Criar quadro" }).click();
  check("mobile: quadro criado", await page.locator(".boards-list").getByText("Casa").isVisible());
  await page.keyboard.press("Escape");

  // tarefa pelo kanban nasce no status da coluna
  await page.locator(".bottombar").getByRole("button", { name: "Kanban" }).click();
  await page.getByRole("button", { name: "Adicionar cartão em Fazendo" }).click();
  await page.locator(".sheet input").first().fill("Trocar lâmpada");
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  const fazendo = page.getByRole("region", { name: /Fazendo, 1 tarefa/ });
  await fazendo.getByText("Trocar lâmpada").waitFor({ timeout: 5000 }).catch(()=>{});
  check("cartão nasce em Fazendo", await fazendo.getByText("Trocar lâmpada").isVisible());

  // inspetor: abrir, notas, status Feito, fechar Esc
  await page.getByRole("button", { name: /Abrir detalhes de Trocar lâmpada/ }).click();
  await page.waitForTimeout(400);
  const notes = page.locator("textarea").first();
  await notes.fill("Comprar LED 9W");
  await notes.blur();
  await page.waitForTimeout(200);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  check("inspetor fecha com Esc", (await page.locator("textarea").count()) === 0);
  // reabre e confere nota salva
  await page.getByRole("button", { name: /Abrir detalhes de Trocar lâmpada/ }).click();
  await page.waitForTimeout(400);
  check("nota persistiu no inspetor", (await page.locator("textarea").first().inputValue()) === "Comprar LED 9W");
  await page.keyboard.press("Escape");

  // busca filtra
  await page.getByPlaceholder("Buscar").fill("lâmpada");
  await page.locator(".bottombar").getByRole("button", { name: "Hoje" }).click();
  await page.waitForTimeout(300);
  check("busca encontra tarefa em Hoje", await page.locator(".today").getByText("Trocar lâmpada").isVisible());
  await page.getByPlaceholder("Buscar").fill("nada-aqui-xyz");
  await page.waitForTimeout(300);
  check("busca sem resultado esvazia Hoje", (await page.locator(".today").getByText("Trocar lâmpada").count()) === 0);
  await page.getByPlaceholder("Buscar").fill("");

  // tabela: coluna personalizada texto + valor
  await page.locator(".bottombar").getByRole("button", { name: "Tabela" }).click();
  await page.waitForTimeout(400);
  const addCol = page.getByRole("button", { name: /nova coluna|adicionar coluna/i }).first();
  if (await addCol.count()) {
    await addCol.click();
    await page.waitForTimeout(300);
    const nameInput = page.getByLabel("Nome da coluna");
    await nameInput.fill("Responsável");
    const confirm = page.getByRole("button", { name: "Criar coluna" });
    await confirm.click();
    await page.waitForTimeout(300);
    check("coluna personalizada criada", await page.getByText("Responsável").first().isVisible());
  } else check("coluna personalizada criada", false, "botão não encontrado");

  check("sem erros console mobile", errors.length === 0, errors.slice(0,3).join(" | "));
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check("sem overflow horizontal 390px", overflow <= 0, `overflow=${overflow}`);
} catch (e) {
  check("fluxo mobile sem exceção", false, e.message.split("\n")[0]);
  await page.screenshot({ path: "/tmp/e2e-allinon/falha2.png" }).catch(()=>{});
} finally { await browser.close(); }
console.log(`\n${results.filter(Boolean).length}/${results.length} checks OK`);
process.exit(results.every(Boolean) ? 0 : 1);
