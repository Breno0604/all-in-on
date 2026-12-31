// Estabilidade visual: nenhuma tela pode piscar (opacity/transform de
// entrada), saltar de largura ao navegar, crescer no hover nem deslocar
// quando a barra de rolagem some (inspetor trava o scroll do body).
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5331";
const results = [];
const errors = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

const browser = await chromium.launch({
  executablePath:
    process.env.HOME +
    "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell",
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));

// Amostra .content quadro a quadro (opacity/transform/largura) por ~450ms.
async function sampleContent(label) {
  return page.evaluate(async () => {
    const frames = [];
    const start = performance.now();
    await new Promise((resolve) => {
      const tick = () => {
        const el = document.querySelector(".content");
        if (el) {
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          frames.push({ opacity: Number(cs.opacity), transform: cs.transform, x: r.x, width: r.width });
        }
        if (performance.now() - start < 450) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    return frames;
  }).then((frames) => {
    const minOpacity = Math.min(...frames.map((f) => f.opacity));
    const moved = frames.some((f) => f.transform !== "none");
    const widths = [...new Set(frames.map((f) => Math.round(f.width)))];
    check(`${label}: sem piscada de entrada`, minOpacity === 1 && !moved,
      `opacityMin=${minOpacity} transform=${moved ? "sim" : "não"}`);
    return widths;
  });
}

try {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill("Trabalho");
  await page.getByRole("button", { name: "Criar quadro" }).click();
  for (const name of ["Tarefa um", "Tarefa dois"]) {
    await page.getByRole("button", { name: "Nova tarefa" }).click();
    await page.locator(".sheet input").first().fill(name);
    await page.getByRole("button", { name: "Criar tarefa" }).click();
    await page.waitForTimeout(150);
  }

  // Largura do conteúdo igual em todas as visões (sem salto horizontal).
  const widthsByView = {};
  for (const view of ["Hoje", "Tabela", "Kanban", "Calendário", "Painel"]) {
    const sampling = sampleContent(view);
    await page.locator(".sidenav").getByRole("button", { name: view }).click();
    widthsByView[view] = await sampling;
  }
  const allWidths = [...new Set(Object.values(widthsByView).flat())];
  check("largura do conteúdo igual nas 5 visões", allWidths.length === 1,
    JSON.stringify(widthsByView));

  // Kanban: hover não pode crescer o cartão nem empurrar o de baixo.
  await page.locator(".sidenav").getByRole("button", { name: "Kanban" }).click();
  await page.waitForTimeout(300);
  const cards = page.locator(".kanban-card");
  const before = await cards.evaluateAll((els) =>
    els.map((el) => { const r = el.getBoundingClientRect(); return { y: r.y, h: r.height }; }));
  await cards.first().hover();
  await page.waitForTimeout(350);
  const after = await cards.evaluateAll((els) =>
    els.map((el) => { const r = el.getBoundingClientRect(); return { y: r.y, h: r.height }; }));
  check("hover no cartão não muda altura nem posição dos vizinhos",
    JSON.stringify(before) === JSON.stringify(after),
    `antes=${JSON.stringify(before)} depois=${JSON.stringify(after)}`);
  const moveVisible = await page.locator(".kanban-card").first()
    .locator(".kanban-move").evaluate((el) => getComputedStyle(el).opacity);
  check("seletor Mover aparece no hover (só opacity)", moveVisible === "1");

  // Inspetor trava o scroll: conteúdo atrás não pode deslocar (scrollbar).
  await page.locator(".sidenav").getByRole("button", { name: "Hoje" }).click();
  await page.waitForTimeout(300);
  // Força página rolável para existir barra de rolagem.
  await page.evaluate(() => { document.querySelector(".content").style.minHeight = "200dvh"; });
  await page.waitForTimeout(100);
  const xBefore = await page.evaluate(() =>
    document.querySelector(".content").getBoundingClientRect().x);
  await page.locator(".today-name").first().click();
  await page.waitForTimeout(400);
  const xAfter = await page.evaluate(() =>
    document.querySelector(".content").getBoundingClientRect().x);
  check("abrir inspetor não desloca o conteúdo (scrollbar reservada)",
    Math.abs(xAfter - xBefore) < 0.5, `x ${xBefore} -> ${xAfter}`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);

  // Nenhuma transition anima propriedade de layout (max-height/margin/width…).
  const layoutTransitions = await page.evaluate(() => {
    const bad = [];
    for (const sheet of document.styleSheets) {
      let rules;
      try { rules = sheet.cssRules; } catch { continue; }
      const walk = (list) => {
        for (const rule of list) {
          if (rule.cssRules) walk(rule.cssRules);
          const t = rule.style?.transitionProperty;
          if (t && /(max-height|max-width|width|height|margin|padding|top|left|right|bottom|font-size)/.test(t))
            bad.push(`${rule.selectorText}: ${t}`);
        }
      };
      walk(rules);
    }
    return bad;
  });
  check("nenhuma transition anima layout", layoutTransitions.length === 0,
    layoutTransitions.join(" | "));

  check("zero erros de console/página", errors.length === 0, errors.join(" | "));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks OK`);
process.exit(failed ? 1 : 0);
