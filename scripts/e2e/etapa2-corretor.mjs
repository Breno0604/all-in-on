import { chromium } from "playwright-core";
import { mkdirSync, readFileSync } from "node:fs";
const OUT = process.env.HOME + "/workspace/your_files/all-in-on-etapa2-corretor";
mkdirSync(OUT, { recursive: true });
const URL = "http://127.0.0.1:5451";
const browser = await chromium.launch({ executablePath: process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell" });
const errors = [];
const log = (...a) => console.log(...a);

async function seed(page, mobile, tasks = 14) {
  await page.goto(URL, { waitUntil: "networkidle" });
  if (mobile) { await page.getByRole("button", { name: "Abrir menu" }).click(); await page.waitForTimeout(400); }
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill("Trabalho");
  await page.getByRole("button", { name: "Criar quadro" }).click();
  await page.waitForTimeout(300);
  log("novo quadro sucesso:", await page.locator(".boards-panel__success").textContent().catch(() => null));
  if (mobile) { await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
  const sheet = page.locator(".sheet");
  for (let i = 1; i <= tasks; i++) {
    await page.getByRole("button", { name: "Nova tarefa", exact: true }).click();
    await sheet.getByLabel("Nome").fill(`Tarefa ${i} programar ordens da regional metropolitana`);
    await page.getByRole("button", { name: "Criar tarefa" }).click();
    await sheet.waitFor({ state: "detached" });
  }
}

// MOBILE 320/360/390: barra 6 itens + conteúdo atrás do menu
for (const w of [320, 360, 390]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, locale: "pt-BR", timezoneId: "America/Fortaleza", isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", e => errors.push(e.message));
  await seed(page, true, w === 390 ? 14 : 3);
  const m = await page.evaluate(() => {
    const btns = [...document.querySelectorAll(".bottombar button")];
    const bar = document.querySelector(".bottombar").getBoundingClientRect();
    const content = document.querySelector(".content");
    const cr = content.getBoundingClientRect();
    return {
      iw: innerWidth, sw: document.documentElement.scrollWidth,
      items: btns.map(b => { const s = b.querySelector("span"); return { t: s.textContent, bw: Math.round(b.getBoundingClientRect().width), sw: s.scrollWidth, cw: s.clientWidth, trunc: s.scrollWidth > s.clientWidth }; }),
      barTop: Math.round(bar.top), barBottom: Math.round(bar.bottom),
      contentBottom: Math.round(cr.bottom), contentScrollH: content.scrollHeight, contentClientH: content.clientHeight,
      docScrollH: document.documentElement.scrollHeight, ih: innerHeight,
    };
  });
  log(`mobile ${w} barra:`, JSON.stringify(m));
  await page.screenshot({ path: `${OUT}/mobile-${w}-hoje.png` });
  if (w === 390) {
    // rola até o fim: último conteúdo visível acima do menu?
    await page.evaluate(() => { const c = document.querySelector(".content"); c.scrollTop = c.scrollHeight; window.scrollTo(0, document.body.scrollHeight); });
    await page.waitForTimeout(500);
    log("mobile fim rolagem:", JSON.stringify(await page.evaluate(() => {
      const bar = document.querySelector(".bottombar").getBoundingClientRect();
      const els = [...document.querySelectorAll(".content *")].filter(e => e.getBoundingClientRect().height > 0);
      const maxBottom = Math.max(...els.map(e => e.getBoundingClientRect().bottom));
      return { barTop: Math.round(bar.top), maxContentBottom: Math.round(maxBottom), atrasDoMenu: Math.round(maxBottom - bar.top) };
    })));
    await page.screenshot({ path: `${OUT}/mobile-390-hoje-fim.png` });
    // Kanban altura + arraste (seletor) + scroll coluna
    await page.locator(".bottombar").getByRole("button", { name: /Kanban/ }).click();
    await page.waitForTimeout(700);
    log("mobile kanban:", JSON.stringify(await page.evaluate(() => {
      const r = s => { const b = document.querySelector(s).getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height) }; };
      const cards = document.querySelector(".kanban-cards");
      return { topbar: r(".topbar"), kanban: r(".kanban"), bottombar: r(".bottombar"), ih: innerHeight,
        cardsScroll: [cards.scrollHeight, cards.clientHeight], scrollbarWidth: getComputedStyle(cards).scrollbarWidth };
    })));
    await page.screenshot({ path: `${OUT}/mobile-390-kanban.png` });
    const sel = page.locator(".kanban-card .kanban-move select").first();
    await sel.selectOption({ label: "Fazendo" }).catch(async () => { await sel.selectOption("Fazendo"); });
    await page.waitForTimeout(800);
    log("mobile kanban mover:", await page.evaluate(() => [...document.querySelectorAll(".kanban-col")].map(c => c.dataset.status + "=" + c.querySelectorAll(".kanban-card").length).join(" ")));
    // Configurações salvar/resetar/tema/exportar
    await page.locator(".bottombar").getByRole("button", { name: /Ajustes|Configurações/ }).click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${OUT}/mobile-390-configuracoes.png` });
    await page.getByLabel("Nome exibido").fill("Breno Barroso");
    await page.getByRole("button", { name: "Escuro", exact: true }).click();
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await page.waitForTimeout(400);
    log("cfg salvo:", JSON.stringify(await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, stored: localStorage.getItem("allinon-theme"), feedback: document.querySelector(".settings-feedback")?.textContent }))));
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exportar tudo (JSON)" }).click()]);
    const p = await dl.path(); const json = JSON.parse(readFileSync(p, "utf8"));
    log("cfg export json:", dl.suggestedFilename(), "tarefas:", json.tasks?.length ?? json.dados?.tasks?.length);
    const [dl2] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exportar planilha (CSV)" }).click()]);
    log("cfg export csv:", dl2.suggestedFilename());
    await page.getByRole("button", { name: "Resetar" }).click();
    await page.waitForTimeout(400);
    log("cfg reset:", JSON.stringify(await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, input: document.querySelector("#cfg-nome")?.value, feedback: document.querySelector(".settings-feedback")?.textContent }))));
    await page.screenshot({ path: `${OUT}/mobile-390-configuracoes-reset.png` });
    // Novo quadro duplicado + criar pela gaveta
    await page.getByRole("button", { name: "Abrir menu" }).click(); await page.waitForTimeout(400);
    await page.getByRole("button", { name: "+ Novo quadro" }).click();
    await page.getByLabel("Nome do quadro").fill("Trabalho");
    await page.waitForTimeout(300);
    log("novo quadro duplicado erro:", await page.locator(".boards-form__error").textContent().catch(() => null));
    await page.getByLabel("Nome do quadro").fill("Estudos");
    await page.screenshot({ path: `${OUT}/mobile-390-novo-quadro.png` });
    await page.getByRole("button", { name: "Criar quadro" }).click(); await page.waitForTimeout(400);
    log("novo quadro criado:", await page.locator(".boards-panel__success").textContent().catch(() => null),
      await page.locator(".boards-row__name").allTextContents());
  }
  await ctx.close();
}

// DESKTOP kanban altura/arraste + configurações
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "pt-BR", timezoneId: "America/Fortaleza" });
  const page = await ctx.newPage();
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", e => errors.push(e.message));
  await seed(page, false, 20);
  await page.locator(".sidenav").getByRole("button", { name: "Kanban" }).click();
  await page.waitForTimeout(700);
  log("desktop kanban:", JSON.stringify(await page.evaluate(() => {
    const r = s => { const b = document.querySelector(s).getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height) }; };
    const cards = document.querySelector(".kanban-cards");
    return { topbar: r(".topbar"), kanban: r(".kanban"), ih: innerHeight, docScrollH: document.documentElement.scrollHeight, cardsScroll: [cards.scrollHeight, cards.clientHeight] };
  })));
  const card = page.locator(".kanban-card").first();
  const target = page.locator('.kanban-col[data-status="Fazendo"] .kanban-cards');
  await card.dragTo(target); await page.waitForTimeout(900);
  log("desktop arraste:", await page.evaluate(() => [...document.querySelectorAll(".kanban-col")].map(c => c.dataset.status + "=" + c.querySelectorAll(".kanban-card").length).join(" ")));
  await page.screenshot({ path: `${OUT}/desktop-kanban.png` });
  await page.locator(".sidenav").getByRole("button", { name: "Configurações" }).click();
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/desktop-configuracoes.png` });
  log("desktop cfg overflow:", JSON.stringify(await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }))));
  await ctx.close();
}
log("erros console/pagina:", errors);
await browser.close();
