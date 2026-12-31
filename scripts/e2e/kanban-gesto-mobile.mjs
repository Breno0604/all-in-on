import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const OUT = process.env.HOME + "/workspace/your_files/all-in-on-kanban-gesto";
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell" });

async function seed(page, mobile, n = 20) {
  await page.goto("http://127.0.0.1:5432", { waitUntil: "networkidle" });
  if (mobile) { await page.getByRole("button", { name: "Abrir menu" }).click(); await page.waitForTimeout(400); }
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill("Trabalho");
  await page.getByRole("button", { name: "Criar quadro" }).click();
  await page.waitForTimeout(300);
  if (mobile) { await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
  const sheet = page.locator(".sheet");
  for (let i = 1; i <= n; i++) {
    await page.getByRole("button", { name: "Nova tarefa", exact: true }).click();
    await sheet.getByLabel("Nome").fill(`Tarefa número ${i} do quadro`);
    await page.getByRole("button", { name: "Criar tarefa" }).click();
    await sheet.waitFor({ state: "detached" });
  }
  await page.locator(mobile ? ".bottombar" : ".sidenav").getByRole("button", { name: "Kanban" }).click();
  await page.waitForTimeout(700);
}

const state = (page) => page.evaluate(() => {
  const k = document.querySelector(".kanban");
  const cols = [...document.querySelectorAll(".kanban-col")];
  const cards = document.querySelector(".kanban-cards");
  return {
    scrollLeft: Math.round(k.scrollLeft),
    colW: Math.round(cols[0].getBoundingClientRect().width),
    colLefts: cols.map((c) => Math.round(c.getBoundingClientRect().left)),
    cardsTop: Math.round(cards.scrollTop),
    counts: cols.map((c) => c.dataset.status + "=" + c.querySelectorAll(".kanban-card").length).join(" "),
    draggable: document.querySelector(".kanban-card")?.draggable,
    touchAction: getComputedStyle(cards).touchAction,
    snap: getComputedStyle(k).scrollSnapType,
    overflowX: document.documentElement.scrollWidth - innerWidth,
  };
});

// Deslize de toque real via CDP (touchStart/Move/End com passos).
async function swipe(cdp, x1, y1, x2, y2, steps = 12, stepMs = 16) {
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x1, y: y1, id: 1 }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: Math.round(x1 + ((x2 - x1) * i) / steps), y: Math.round(y1 + ((y2 - y1) * i) / steps), id: 1 }],
    });
    await new Promise((r) => setTimeout(r, stepMs));
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

const results = [];
const check = (name, ok, detail) => { results.push([name, ok, detail]); console.log(ok ? "OK " : "FALHA", name, detail); };

// ---------- Mobile ----------
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR", timezoneId: "America/Fortaleza", isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage(); const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  await seed(page, true);
  const cdp = await ctx.newCDPSession(page);
  let s = await state(page);
  console.log("mobile inicial", JSON.stringify(s));
  check("próxima coluna espiando", s.colLefts[1] > 0 && s.colLefts[1] < 390, `col2 left=${s.colLefts[1]} colW=${s.colW}`);
  check("draggable desligado no toque", s.draggable === false, `draggable=${s.draggable}`);
  check("touch-action pan-y nos cartões", s.touchAction === "pan-y", s.touchAction);

  // 1) Lateral SOBRE UM CARTÃO -> uma coluna (Fazendo), encaixada
  const card = await page.locator(".kanban-card").first().boundingBox();
  await swipe(cdp, card.x + card.width / 2, card.y + 30, card.x + card.width / 2 - 220, card.y + 34);
  await page.waitForTimeout(700);
  s = await state(page);
  check("lateral sobre cartão avança 1 coluna", Math.abs(s.colLefts[1] - 8) <= 2, `scrollLeft=${s.scrollLeft} col2left=${s.colLefts[1]}`);
  check("não abriu cartão ao soltar", await page.locator(".task-inspector").count() === 0, "inspetor fechado");
  await page.screenshot({ path: `${OUT}/mobile-apos-lateral-cartao.png` });

  // 2) Lateral de volta sobre o TÍTULO -> A fazer
  const head = await page.locator('.kanban-col[data-status="Fazendo"] .kanban-col-head').boundingBox();
  await swipe(cdp, head.x + 80, head.y + head.height / 2, head.x + 300, head.y + head.height / 2);
  await page.waitForTimeout(700);
  s = await state(page);
  check("lateral sobre título volta 1 coluna", s.scrollLeft <= 2, `scrollLeft=${s.scrollLeft}`);

  // 3) Vertical sobre cartões -> rola cartões, coluna não anda
  const cardsBox = await page.locator(".kanban-cards").first().boundingBox();
  await swipe(cdp, cardsBox.x + 150, cardsBox.y + 420, cardsBox.x + 154, cardsBox.y + 140);
  await page.waitForTimeout(700);
  s = await state(page);
  check("vertical rola cartões sem andar coluna", s.cardsTop > 100 && s.scrollLeft <= 2, `cardsTop=${s.cardsTop} scrollLeft=${s.scrollLeft}`);
  await page.screenshot({ path: `${OUT}/mobile-apos-vertical.png` });

  // 4) Deslize lateral curto (<48px, devagar) -> volta encaixado na mesma coluna
  await swipe(cdp, 300, 400, 268, 402, 10, 40);
  await page.waitForTimeout(700);
  s = await state(page);
  check("deslize curto volta à mesma coluna", s.scrollLeft <= 2, `scrollLeft=${s.scrollLeft}`);

  // 5) Lateral sobre área VAZIA (coluna Fazendo vazia) -> avança
  await page.evaluate(() => { document.querySelector(".kanban").scrollLeft = 328; });
  await page.waitForTimeout(400);
  const empty = await page.locator('.kanban-col[data-status="Fazendo"] .kanban-cards').boundingBox();
  await swipe(cdp, empty.x + 220, empty.y + 120, empty.x + 20, empty.y + 124);
  await page.waitForTimeout(700);
  s = await state(page);
  check("lateral sobre vazio avança 1 coluna", Math.abs(s.colLefts[2] - 8) <= 2, `scrollLeft=${s.scrollLeft} col3left=${s.colLefts[2]}`);

  // 6) Seletor Mover para continua funcionando
  await page.evaluate(() => { document.querySelector(".kanban").scrollLeft = 0; document.querySelector(".kanban-cards").scrollTop = 0; });
  await page.waitForTimeout(400);
  await page.locator(".kanban-move select").first().selectOption("Feito");
  await page.waitForTimeout(800);
  s = await state(page);
  check("seletor move cartão", s.counts.includes("Feito=1"), s.counts);
  check("sem overflow horizontal", s.overflowX <= 0, `overflow=${s.overflowX}`);
  check("mobile sem erros", errors.length === 0, errors.join(" | ") || "0 erros");
  await ctx.close();
}

// ---------- Desktop: arraste e rolagem intactos ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "pt-BR", timezoneId: "America/Fortaleza" });
  const page = await ctx.newPage(); const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await seed(page, false, 6);
  let s = await state(page);
  check("draggable ligado no desktop", s.draggable === true, `draggable=${s.draggable}`);
  const card = page.locator(".kanban-card").first();
  const target = page.locator('.kanban-col[data-status="Fazendo"] .kanban-cards');
  await card.dragTo(target); await page.waitForTimeout(800);
  s = await state(page);
  check("arraste desktop move cartão", s.counts.includes("Fazendo=1"), s.counts);
  check("desktop sem erros", errors.length === 0, errors.join(" | ") || "0 erros");
  await page.screenshot({ path: `${OUT}/desktop-kanban.png` });
  await ctx.close();
}

await browser.close();
const failed = results.filter((r) => !r[1]);
console.log(`\n${results.length - failed.length}/${results.length} checks`);
process.exit(failed.length ? 1 : 0);
