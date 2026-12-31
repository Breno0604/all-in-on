import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const OUT = process.env.HOME + "/workspace/your_files/all-in-on-qa-kanban-gesto";
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell" });

async function seed(page) {
  await page.goto("http://127.0.0.1:5441", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Abrir menu" }).click(); await page.waitForTimeout(400);
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill("Trabalho");
  await page.getByRole("button", { name: "Criar quadro" }).click(); await page.waitForTimeout(300);
  await page.keyboard.press("Escape"); await page.waitForTimeout(400);
  const sheet = page.locator(".sheet");
  for (let i = 1; i <= 20; i++) {
    await page.getByRole("button", { name: "Nova tarefa", exact: true }).click();
    await sheet.getByLabel("Nome").fill(`Tarefa número ${i} do quadro`);
    await page.getByRole("button", { name: "Criar tarefa" }).click();
    await sheet.waitFor({ state: "detached" });
  }
  await page.locator(".bottombar").getByRole("button", { name: "Kanban" }).click();
  await page.waitForTimeout(800);
}

async function swipe(cdp, x1, y1, x2, y2, steps = 16) {
  const pt = (x, y) => [{ x, y, id: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(x1, y1) });
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps) });
    await new Promise(r => setTimeout(r, 16));
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

const state = (page) => page.evaluate(() => {
  const k = document.querySelector(".kanban"), c = document.querySelector(".kanban-cards");
  const col = document.querySelector(".kanban-col"), head = document.querySelector(".kanban-col-head");
  const card = document.querySelector(".kanban-card");
  const r = (e) => { const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
  return { scrollLeft: Math.round(k.scrollLeft), scrollTopCards: Math.round(c.scrollTop),
    kanban: r(k), col: r(col), head: r(head), card: r(card),
    snapType: getComputedStyle(k).scrollSnapType, touchActionCards: getComputedStyle(c).touchAction,
    touchActionCard: getComputedStyle(card).touchAction, overflowX: getComputedStyle(k).overflowX,
    cardsScrollH: c.scrollHeight, cardsClientH: c.clientHeight, docOverflowX: document.documentElement.scrollWidth - innerWidth };
});
const reset = async (page) => { await page.evaluate(() => { const k=document.querySelector(".kanban"); k.style.scrollBehavior="auto"; k.scrollLeft = 0; document.querySelector(".kanban-cards").scrollTop = 0; }); await page.waitForFunction(() => document.querySelector(".kanban").scrollLeft === 0); await page.waitForTimeout(500); };

for (const w of [390, 360, 320]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 844 }, locale: "pt-BR", timezoneId: "America/Fortaleza", isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage(); const errors = [];
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", e => errors.push(e.message));
  await seed(page);
  const cdp = await ctx.newCDPSession(page);
  const s0 = await state(page);
  console.log(`\n=== ${w}px inicial`, JSON.stringify(s0));
  await page.screenshot({ path: `${OUT}/${w}-inicial.png` });

  // 1. Horizontal sobre cartão (meio do 1º cartão visível)
  let y = s0.card.y + Math.min(30, s0.card.h / 2);
  await swipe(cdp, w - 60, y, 60, y); await page.waitForTimeout(900);
  console.log(`${w} horizontal SOBRE CARTAO ->`, JSON.stringify(await state(page)));
  await page.screenshot({ path: `${OUT}/${w}-apos-cartao.png` });

  // 2. Horizontal sobre título
  await reset(page); const s1 = await state(page);
  y = s1.head.y + s1.head.h / 2;
  await swipe(cdp, w - 60, y, 60, y); await page.waitForTimeout(900);
  console.log(`${w} horizontal SOBRE TITULO ->`, JSON.stringify(await state(page)));

  // 3. Vertical sobre cartões
  await reset(page); const s2 = await state(page);
  const x = Math.min(s2.card.x + 60, w - 60);
  await swipe(cdp, x, 650, x, 300); await page.waitForTimeout(900);
  console.log(`${w} vertical SOBRE CARTOES ->`, JSON.stringify(await state(page)));

  // 4. Snap: gesto curto (25% da coluna) sobre título, deve voltar ou encaixar numa coluna
  await reset(page); const s3 = await state(page);
  y = s3.head.y + s3.head.h / 2;
  await swipe(cdp, w - 60, y, w - 60 - Math.round(s3.col.w * 0.25), y, 10); await page.waitForTimeout(900);
  console.log(`${w} snap gesto curto titulo ->`, JSON.stringify(await state(page)));

  // 5. Snap uma coluna: gesto longo sobre título não pula 2 colunas (snap-stop)
  await reset(page);
  await swipe(cdp, w - 40, y, 20, y, 8); await page.waitForTimeout(900);
  const s5 = await state(page);
  console.log(`${w} snap gesto longo rapido titulo -> scrollLeft=${s5.scrollLeft} colW=${s5.col.w} esperado1col=${s5.col.w + 8}`);
  // 6. Gesto curto lento 30px sobre cartão: abaixo do limiar, volta
  await reset(page); const s6 = await state(page); y = s6.card.y + 30;
  await swipe(cdp, w - 60, y, w - 90, y, 12); await page.waitForTimeout(900);
  console.log(`${w} gesto curto 30px cartao -> scrollLeft=${(await state(page)).scrollLeft} (esperado 0)`);
  // 7. Diagonal predominante lateral sobre cartão (dx -220, dy +50)
  await reset(page); const s7 = await state(page); y = s7.card.y + 20;
  await swipe(cdp, w - 60, y, w - 280, y + 50); await page.waitForTimeout(900);
  const st7 = await state(page); console.log(`${w} diagonal lateral cartao -> scrollLeft=${st7.scrollLeft} scrollTop=${st7.scrollTopCards}`);
  // 8. Voltar: gesto para direita sobre cartão da 2ª coluna
  y = 200; await swipe(cdp, 60, y, w - 60, y); await page.waitForTimeout(900);
  console.log(`${w} voltar direita -> scrollLeft=${(await state(page)).scrollLeft} (esperado 0)`);
  console.log(`${w} errors`, errors);
  await ctx.close();
}
await browser.close();
