import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const OUT = process.env.HOME + "/workspace/your_files/all-in-on-kanban-altura-menu";
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell" });

async function seed(page, mobile) {
  await page.goto("http://127.0.0.1:5431", { waitUntil: "networkidle" });
  if (mobile) { await page.getByRole("button", { name: "Abrir menu" }).click(); await page.waitForTimeout(400); }
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill("Trabalho");
  await page.getByRole("button", { name: "Criar quadro" }).click();
  await page.waitForTimeout(300);
  if (mobile) { await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
  const sheet = page.locator(".sheet");
  for (let i = 1; i <= 30; i++) {
    await page.getByRole("button", { name: "Nova tarefa", exact: true }).click();
    await sheet.getByLabel("Nome").fill(`Tarefa número ${i} do quadro`);
    await page.getByRole("button", { name: "Criar tarefa" }).click();
    await sheet.waitFor({ state: "detached" });
  }
  // duas em Fazendo via seletor (prova mover sem arraste também)
  await page.locator(mobile ? ".bottombar" : ".sidenav").getByRole("button", { name: "Kanban" }).click();
  await page.waitForTimeout(700);
}

async function measure(page, label) {
  const m = await page.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), h: Math.round(b.height) }; };
    const cards = document.querySelector(".kanban-cards");
    const bar = document.querySelector(".bottombar");
    const on = document.querySelector(".bottombar button.on");
    const off = document.querySelector(".bottombar button:not(.on)");
    const cs = (e) => e ? getComputedStyle(e) : null;
    return {
      ih: innerHeight, iw: innerWidth, docScrollH: document.documentElement.scrollHeight,
      topbar: r(".topbar"), kanban: r(".kanban"), col: r(".kanban-col"), bottombar: r(".bottombar"),
      cards: { scrollH: cards.scrollHeight, clientH: cards.clientHeight, scrollbarWidth: cs(cards).scrollbarWidth, overflowY: cs(cards).overflowY },
      barStyle: bar && getComputedStyle(bar).display !== "none" ? { bg: cs(bar).backgroundColor, padding: cs(bar).padding, border: cs(bar).borderTopWidth, shadow: cs(bar).boxShadow } : null,
      onStyle: on ? { bg: cs(on).backgroundColor, border: cs(on).borderTopWidth + " " + cs(on).borderTopColor } : null,
      offStyle: off ? { bg: cs(off).backgroundColor, border: cs(off).borderTopWidth + " " + cs(off).borderTopColor } : null,
    };
  });
  console.log(label, JSON.stringify(m));
  return m;
}

// Desktop
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "pt-BR", timezoneId: "America/Fortaleza" });
  const page = await ctx.newPage(); const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  await seed(page, false);
  await measure(page, "desktop");
  await page.screenshot({ path: `${OUT}/desktop-kanban.png` });
  // teclado: foco na área rolável + PageDown
  await page.locator(".kanban-cards").first().focus();
  await page.keyboard.press("PageDown"); await page.waitForTimeout(400);
  console.log("desktop scroll teclado", await page.evaluate(() => document.querySelector(".kanban-cards").scrollTop));
  await page.screenshot({ path: `${OUT}/desktop-kanban-rolado.png` });
  // arraste HTML5: cartão 1 -> coluna Fazendo
  const card = page.locator(".kanban-card").first();
  const target = page.locator('.kanban-col[data-status="Fazendo"] .kanban-cards');
  await card.dragTo(target); await page.waitForTimeout(800);
  console.log("desktop apos arraste", await page.evaluate(() =>
    [...document.querySelectorAll(".kanban-col")].map((c) => c.dataset.status + "=" + c.querySelectorAll(".kanban-card").length).join(" ")));
  console.log("desktop errors", errors);
  await ctx.close();
}

// Mobile
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR", timezoneId: "America/Fortaleza", isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage(); const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  await seed(page, true);
  await measure(page, "mobile");
  await page.screenshot({ path: `${OUT}/mobile-kanban.png` });
  await page.locator(".kanban-cards").first().focus();
  await page.keyboard.press("PageDown"); await page.waitForTimeout(400);
  console.log("mobile scroll teclado", await page.evaluate(() => document.querySelector(".kanban-cards").scrollTop));
  await page.screenshot({ path: `${OUT}/mobile-kanban-rolado.png` });
  console.log("mobile errors", errors);
  await ctx.close();
}
await browser.close();
