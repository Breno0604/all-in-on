import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5301";
const results = [];
const errors = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}
const STATUSES = ["A fazer", "Fazendo", "Feito", "Arquivo"];
const today = new Date();
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const TODAY = iso(today);

const browser = await chromium.launch({
  executablePath: process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell",
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));

const col = (status) => page.locator(".kanban-col").filter({ has: page.getByRole("heading", { name: status, exact: true }) });
const inCol = async (status, name) => (await col(status).locator(".kanban-card-name", { hasText: name }).count()) > 0;
const colCount = async (status) => Number(await col(status).locator(".kanban-count").innerText());
async function addCard(status, name, due) {
  await page.getByRole("button", { name: `Adicionar cartão em ${status}` }).click();
  await page.locator(".sheet input").first().fill(name);
  if (due === null) await page.locator('.sheet input[type="date"]').fill("");
  else if (due) await page.locator('.sheet input[type="date"]').fill(due);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await page.waitForTimeout(150);
}
async function moveSelect(name, to) {
  await page.getByLabel(`Mover ${name} para outra coluna`).selectOption(to);
  await page.waitForTimeout(150);
}
async function dragCard(name, targetStatus, targetCardName) {
  await page.evaluate(({ name, targetStatus, targetCardName }) => {
    const cards = [...document.querySelectorAll(".kanban-card")];
    const src = cards.find((c) => c.querySelector(".kanban-card-name")?.textContent === name);
    let dst;
    if (targetCardName) dst = cards.find((c) => c.querySelector(".kanban-card-name")?.textContent === targetCardName);
    else dst = [...document.querySelectorAll(".kanban-col")].find((s) => s.querySelector("h2")?.textContent === targetStatus);
    const dt = new DataTransfer();
    const fire = (el, type) => el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
    fire(src, "dragstart"); fire(dst, "dragover"); fire(dst, "drop"); fire(src, "dragend");
  }, { name, targetStatus, targetCardName });
  await page.waitForTimeout(200);
}
const calTitle = async () => (await page.locator(".calendar-title").innerText()).trim();

try {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill("Exaustivo KC");
  await page.getByRole("button", { name: "Criar quadro" }).click();
  await page.locator(".sidenav").getByRole("button", { name: "Kanban" }).click();
  await page.waitForTimeout(300);

  // Colunas vazias
  for (const s of STATUSES) {
    check(`kanban coluna ${s} vazia com contador 0 e estado vazio`,
      (await colCount(s)) === 0 && (await col(s).getByText("Nada aqui").count()) === 1);
  }

  // Criar por coluna, com prazos-limite
  const base = [
    ["A fazer", "KC hoje", TODAY],
    ["Fazendo", "KC virada ano", "2026-12-31"],
    ["Feito", "KC ano novo", "2027-01-01"],
    ["Arquivo", "KC bissexto", "2028-02-29"],
  ];
  for (const [status, name, due] of base) {
    await addCard(status, name, due);
    check(`criar em ${status} nasce na coluna certa`, await inCol(status, name));
    check(`contador ${status} = 1`, (await colCount(status)) === 1);
  }
  check("prazo exibido no cartão (31/12)", (await col("Fazendo").getByText("31/12").count()) === 1);
  check("prazo bissexto exibido (29/02)", (await col("Arquivo").getByText("29/02").count()) === 1);

  // Mover cada cartão para todas as outras colunas e voltar (seletor)
  for (const [origin, name] of base) {
    for (const target of [...STATUSES.filter((s) => s !== origin), origin]) {
      await moveSelect(name, target);
      check(`mover "${name}" -> ${target}`, await inCol(target, name));
    }
  }
  for (const s of STATUSES) check(`após ciclo completo contador ${s} = 1`, (await colCount(s)) === 1);

  // Arrastar entre colunas e de volta
  await dragCard("KC hoje", "Fazendo");
  check("arrastar KC hoje A fazer -> Fazendo", await inCol("Fazendo", "KC hoje"));
  await dragCard("KC hoje", "A fazer");
  check("arrastar KC hoje Fazendo -> A fazer", await inCol("A fazer", "KC hoje"));

  // Reordenar dentro da coluna arrastando sobre outro cartão
  for (const n of ["KC ordem 1", "KC ordem 2", "KC ordem 3"]) await addCard("A fazer", n, null);
  await dragCard("KC ordem 3", "A fazer", "KC ordem 1");
  const order = await col("A fazer").locator(".kanban-card-name").allInnerTexts();
  check("reordenar na coluna: ordem 3 antes de ordem 1",
    order.indexOf("KC ordem 3") < order.indexOf("KC ordem 1"), order.join(" | "));
  check("cartão sem prazo não mostra data",
    (await col("A fazer").locator(".kanban-card").filter({ hasText: "KC ordem 1" }).locator(".kanban-due").count()) === 0);

  // Inspetor a partir do kanban: status, prioridade, hora, Esc
  await page.getByRole("button", { name: /Abrir detalhes de KC virada ano/ }).click();
  await page.locator(".task-inspector").waitFor();
  await page.getByLabel("Prioridade").selectOption("Alta");
  await page.getByLabel("Hora").fill("23:59");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  check("inspetor fecha com Esc", (await page.locator(".task-inspector").count()) === 0);
  check("prioridade Alta aparece no cartão", (await col("Fazendo").getByText("Alta").count()) >= 1);
  check("hora aparece no cartão (31/12 23:59)", (await col("Fazendo").getByText("31/12 23:59").count()) === 1);

  // 5 tarefas no mesmo dia (31/12) com horas extremas p/ ordenação e +N
  const sameDay = [["KC dia madrugada", "00:00"], ["KC dia manha", "07:30"], ["KC dia nove", "09:00"], ["KC dia sem hora", null]];
  for (const [name, time] of sameDay) {
    await addCard("A fazer", name, "2026-12-31");
    if (time) {
      await page.getByRole("button", { name: new RegExp(`Abrir detalhes de ${name}`) }).click();
      await page.locator(".task-inspector").waitFor();
      await page.getByLabel("Hora").fill(time);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(150);
    }
  }

  // Celular 390px: seletor visível, mover, rolagem horizontal interna, sem overflow
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const sel = page.getByLabel("Mover KC ano novo para outra coluna");
  check("celular: seletor Mover para visível", await sel.isVisible());
  await sel.selectOption("Fazendo"); await page.waitForTimeout(200);
  check("celular: mover Feito -> Fazendo", await inCol("Fazendo", "KC ano novo"));
  await page.getByLabel("Mover KC ano novo para outra coluna").selectOption("Feito");
  await page.waitForTimeout(200);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check("celular: sem overflow horizontal da página", overflow <= 0, `overflow=${overflow}`);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForTimeout(200);

  // ===== Calendário =====
  await page.locator(".sidenav").getByRole("button", { name: "Calendário" }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Mês", exact: true }).click();
  await page.waitForTimeout(200);
  check("calendário abre no mês atual", (await calTitle()) === "Dezembro de 2026", await calTitle());
  check("mês mostra tarefa de hoje", (await page.locator(".calendar-event__name", { hasText: "KC hoje" }).count()) >= 1);
  check("mês mostra +N no dia cheio (31/12, 5 tarefas -> +2 ou mais)",
    (await page.locator(".calendar-more").count()) >= 1,
    await page.locator(".calendar-more").first().innerText().catch(() => "sem +N"));
  check("tarefa sem prazo não aparece no calendário",
    (await page.locator(".calendar-event__name", { hasText: "KC ordem 1" }).count()) === 0);

  // Navegação de mês: próximo (virada de ano), anterior x2, Hoje
  await page.getByRole("button", { name: "Próximo mês" }).click(); await page.waitForTimeout(200);
  check("próximo mês = Janeiro de 2027", (await calTitle()) === "Janeiro de 2027", await calTitle());
  check("janeiro mostra tarefa do dia 1", (await page.locator(".calendar-event__name", { hasText: "KC ano novo" }).count()) >= 1);
  await page.getByRole("button", { name: "Mês anterior" }).click(); await page.waitForTimeout(150);
  await page.getByRole("button", { name: "Mês anterior" }).click(); await page.waitForTimeout(200);
  check("mês anterior x2 = Novembro de 2026", (await calTitle()) === "Novembro de 2026", await calTitle());
  await page.locator(".calendar-nav").getByRole("button", { name: "Hoje", exact: true }).click(); await page.waitForTimeout(200);
  check("botão Hoje volta a Dezembro de 2026", (await calTitle()) === "Dezembro de 2026", await calTitle());

  // Clicar num dia vazio do mês abre a visão Dia vazia
  await page.getByRole("button", { name: /Abrir .*29 de dezembro de 2026/ }).click();
  await page.waitForTimeout(200);
  check("clicar dia 29 abre visão Dia", /29 de dezembro de 2026/.test(await calTitle()), await calTitle());
  check("dia vazio mostra estado vazio", (await page.getByText("Nada neste dia.").count()) === 1);

  // Dia: navegar 29 -> 30 (hoje) -> 31 (ordenação por hora) -> 01/01 -> voltar -> Hoje
  await page.getByRole("button", { name: "Próximo dia" }).click(); await page.waitForTimeout(200);
  check("próximo dia = 30/12 com tarefa de hoje",
    /30 de dezembro/.test(await calTitle()) && (await page.locator(".calendar-event__name", { hasText: "KC hoje" }).count()) === 1);
  await page.getByRole("button", { name: "Próximo dia" }).click(); await page.waitForTimeout(200);
  const dayNames = await page.locator(".calendar-day .calendar-event__name").allInnerTexts();
  check("dia 31/12 ordenado por hora, sem hora por último",
    JSON.stringify(dayNames) === JSON.stringify(["KC dia madrugada", "KC dia manha", "KC dia nove", "KC virada ano", "KC dia sem hora"]),
    dayNames.join(" | "));
  const dayTimes = await page.locator(".calendar-day time").allInnerTexts();
  check("horas extremas 00:00 e 23:59 exibidas", dayTimes[0] === "00:00" && dayTimes.includes("23:59") && dayTimes.at(-1) === "Sem hora", dayTimes.join(","));
  await page.getByRole("button", { name: "Próximo dia" }).click(); await page.waitForTimeout(200);
  check("próximo dia atravessa o ano = 01/01/2027",
    /1 de janeiro de 2027/.test(await calTitle()) && (await page.locator(".calendar-event__name", { hasText: "KC ano novo" }).count()) === 1, await calTitle());
  await page.getByRole("button", { name: "Dia anterior" }).click(); await page.waitForTimeout(150);
  check("dia anterior volta a 31/12", /31 de dezembro/.test(await calTitle()));
  await page.locator(".calendar-nav").getByRole("button", { name: "Hoje", exact: true }).click(); await page.waitForTimeout(200);
  check("Hoje na visão Dia volta a 30/12", /30 de dezembro/.test(await calTitle()), await calTitle());

  // Semana atravessando mês/ano + navegação + clicar dia da semana
  await page.getByRole("button", { name: "Semana", exact: true }).click(); await page.waitForTimeout(200);
  check("semana atual atravessa o ano (28 de dez a 3 de jan)", (await calTitle()) === "28 de dez a 3 de jan", await calTitle());
  check("semana mostra tarefas de 30, 31 e 01",
    (await page.locator(".calendar-week .calendar-event__name", { hasText: "KC hoje" }).count()) >= 1 &&
    (await page.locator(".calendar-week .calendar-event__name", { hasText: "KC ano novo" }).count()) >= 1);
  await page.getByRole("button", { name: "Próxima semana" }).click(); await page.waitForTimeout(200);
  check("próxima semana = 4 a 10 de jan", (await calTitle()) === "4 a 10 de jan", await calTitle());
  await page.getByRole("button", { name: "Semana anterior" }).click(); await page.waitForTimeout(150);
  await page.getByRole("button", { name: "Semana anterior" }).click(); await page.waitForTimeout(200);
  check("semana anterior x2 = 21 a 27 de dez", (await calTitle()) === "21 a 27 de dez", await calTitle());
  await page.locator(".calendar-nav").getByRole("button", { name: "Hoje", exact: true }).click(); await page.waitForTimeout(200);
  check("Hoje na semana volta à semana atual", (await calTitle()) === "28 de dez a 3 de jan", await calTitle());
  await page.getByRole("button", { name: /Abrir .*1 de janeiro de 2027/ }).click(); await page.waitForTimeout(200);
  check("clicar dia na semana abre visão Dia 01/01", /1 de janeiro de 2027/.test(await calTitle()), await calTitle());

  // Evento clicável abre inspetor; Esc fecha
  await page.locator(".calendar-day .calendar-event").first().click(); await page.waitForTimeout(300);
  check("clicar evento abre inspetor", (await page.locator(".task-inspector").count()) === 1);
  await page.keyboard.press("Escape"); await page.waitForTimeout(200);
  check("Esc fecha inspetor do calendário", (await page.locator(".task-inspector").count()) === 0);

  // +N abre o dia cheio
  await page.getByRole("button", { name: "Mês", exact: true }).click(); await page.waitForTimeout(150);
  await page.locator(".calendar-nav").getByRole("button", { name: "Hoje", exact: true }).click(); await page.waitForTimeout(200);
  await page.locator(".calendar-more").first().click(); await page.waitForTimeout(200);
  check("+N abre visão Dia 31/12 com todas", /31 de dezembro/.test(await calTitle()) &&
    (await page.locator(".calendar-day .calendar-event__name").count()) === 5, await calTitle());

  // 31/jan -> próximo mês não pula fevereiro
  await page.getByRole("button", { name: "Mês", exact: true }).click(); await page.waitForTimeout(150);
  await page.getByRole("button", { name: "Próximo mês" }).click(); await page.waitForTimeout(200); // Jan/2027
  await page.getByRole("button", { name: /Abrir .*31 de janeiro de 2027/ }).click(); await page.waitForTimeout(200);
  await page.getByRole("button", { name: "Mês", exact: true }).click(); await page.waitForTimeout(150);
  await page.getByRole("button", { name: "Próximo mês" }).click(); await page.waitForTimeout(200);
  check("31/jan + próximo mês = Fevereiro (não pula p/ março)", (await calTitle()) === "Fevereiro de 2027", await calTitle());
  await page.getByRole("button", { name: "Mês anterior" }).click(); await page.waitForTimeout(200);
  check("voltar = Janeiro de 2027", (await calTitle()) === "Janeiro de 2027", await calTitle());

  // Fevereiro bissexto 2028: navegar até lá, dia 29 existe com a tarefa
  for (let i = 0; i < 16 && (await calTitle()) !== "Fevereiro de 2028"; i++) {
    await page.getByRole("button", { name: "Próximo mês" }).click(); await page.waitForTimeout(80);
  }
  check("navegou até Fevereiro de 2028", (await calTitle()) === "Fevereiro de 2028", await calTitle());
  check("29/02/2028 existe e mostra tarefa bissexto",
    (await page.getByRole("button", { name: /Abrir .*29 de fevereiro de 2028/ }).count()) === 1 &&
    (await page.locator(".calendar-event__name", { hasText: "KC bissexto" }).count()) >= 1);
  await page.getByRole("button", { name: /Abrir .*29 de fevereiro de 2028/ }).click(); await page.waitForTimeout(200);
  check("abrir 29/02 mostra a tarefa no Dia",
    /29 de fevereiro de 2028/.test(await calTitle()) &&
    (await page.locator(".calendar-day .calendar-event__name", { hasText: "KC bissexto" }).count()) === 1);
  await page.getByRole("button", { name: "Próximo dia" }).click(); await page.waitForTimeout(200);
  check("dia seguinte ao bissexto = 1 de março de 2028", /1 de março de 2028/.test(await calTitle()), await calTitle());
  await page.locator(".calendar-nav").getByRole("button", { name: "Hoje", exact: true }).click(); await page.waitForTimeout(200);
  check("Hoje de longe volta a 30/12/2026", /30 de dezembro de 2026/.test(await calTitle()), await calTitle());

  check("sem erros de console/página", errors.length === 0, errors.slice(0, 3).join(" | "));
} catch (e) {
  check("fluxo sem exceção", false, e.message.split("\n")[0]);
  mkdirSync("/tmp/e2e-allinon", { recursive: true });
  await page.screenshot({ path: "/tmp/e2e-allinon/falha-kanban-calendario.png" }).catch(() => {});
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks OK`);
process.exit(failed.length ? 1 : 0);
