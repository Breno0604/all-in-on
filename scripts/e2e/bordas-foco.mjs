// Auditoria de bordas, raios, sombras e foco: consistência entre telas,
// borda dupla ou faltando, foco visível sem salto nem corte, e estado
// selecionado/ativo legível parado e após clique. Mede estilo computado e
// geometria real no Chromium (desktop, celular e dark).
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5347";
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

async function seed(page) {
  await page.goto(BASE, { waitUntil: "networkidle" });
  const menu = page.getByRole("button", { name: "Abrir menu" });
  if (await menu.isVisible().catch(() => false)) await menu.click();
  for (const board of ["Trabalho", "Estudos"]) {
    await page.getByRole("button", { name: "+ Novo quadro" }).click();
    await page.getByLabel("Nome do quadro").fill(board);
    await page.getByRole("button", { name: "Criar quadro" }).click();
    await page.waitForTimeout(150);
  }
  if (await page.locator(".sidebar.open").count()) await page.keyboard.press("Escape");
  for (const name of ["Tarefa um", "Tarefa dois", "Tarefa três"]) {
    await page.getByRole("button", { name: "Nova tarefa" }).click();
    await page.locator(".sheet").waitFor({ state: "visible" });
    await page.locator(".sheet input").first().fill(name);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(400);
  }
}

// Raios só da escala de tokens (4/8/12/16/pílula/círculo).
async function radiiCheck(page, label) {
  const bad = await page.evaluate(() => {
    const allowed = new Set(["0px", "4px", "8px", "12px", "16px", "999px", "50%"]);
    const found = {};
    for (const el of document.querySelectorAll(".content *, .sidebar *, .topbar *, .bottombar *")) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.opacity === "0") continue;
      if (!allowed.has(cs.borderTopLeftRadius))
        found[cs.borderTopLeftRadius] = (found[cs.borderTopLeftRadius] ?? 0) + 1;
    }
    return found;
  });
  check(`${label}: raios só da escala`, Object.keys(bad).length === 0, JSON.stringify(bad));
}

// Tab por tudo que é focável: outline visível, sem salto, sem corte.
async function focusWalk(page, label, maxTabs = 60) {
  const before = await page.evaluate(() => {
    const els = [...document.querySelectorAll("button, input, select, textarea, a[href]")]
      .filter((e) => {
        const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
        return r.width && r.height && cs.visibility !== "hidden" && !e.disabled && e.tabIndex >= 0;
      });
    els.forEach((e, i) => e.dataset.focusIdx = String(i));
    return els.map((e) => {
      const r = e.getBoundingClientRect();
      return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
    });
  });
  await page.evaluate(() => document.body.focus());
  const seen = new Set();
  const problems = [];
  for (let i = 0; i < maxTabs; i++) {
    await page.keyboard.press("Tab");
    await page.waitForTimeout(25);
    const info = await page.evaluate(() => {
      const e = document.activeElement;
      if (!e || e === document.body || e.dataset.focusIdx === undefined) return null;
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      let outline = `${cs.outlineWidth} ${cs.outlineStyle}`;
      // Busca: o anel fica no contêiner :focus-within.
      if (cs.outlineStyle === "none" && e.closest(".search")) {
        const w = getComputedStyle(e.closest(".search"));
        outline = `${w.outlineWidth} ${w.outlineStyle}`;
      }
      let clip = null, p = e.parentElement;
      const need = Math.max(0, (parseFloat(cs.outlineOffset) || 0) + (parseFloat(cs.outlineWidth) || 0));
      while (p && need > 0) {
        const pcs = getComputedStyle(p);
        if (/(hidden|auto|scroll)/.test(pcs.overflowX + pcs.overflowY)) {
          const pr = p.getBoundingClientRect();
          if (r.left - need < pr.left - 0.5 || r.right + need > pr.right + 0.5 ||
              r.top - need < pr.top - 0.5 || r.bottom + need > pr.bottom + 0.5) {
            clip = p.className || p.tagName;
            break;
          }
        }
        p = p.parentElement;
      }
      return {
        idx: Number(e.dataset.focusIdx),
        label: (e.getAttribute("aria-label") || e.textContent || e.tagName).trim().slice(0, 28),
        outline, clip,
        rect: { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height },
      };
    });
    if (!info || seen.has(info.idx)) { if (info) break; else continue; }
    seen.add(info.idx);
    const b = before[info.idx];
    const jump = b && (Math.abs(b.x - info.rect.x) > 0.5 ||
      Math.abs(b.w - info.rect.w) > 0.5 || Math.abs(b.h - info.rect.h) > 0.5);
    if (!/^([23])px solid/.test(info.outline)) problems.push(`${info.label}: outline ${info.outline}`);
    if (jump) problems.push(`${info.label}: saltou ao focar`);
    if (info.clip) problems.push(`${info.label}: anel cortado por ${info.clip}`);
  }
  check(`${label}: foco visível sem salto nem corte (${seen.size} elementos)`,
    problems.length === 0, problems.slice(0, 6).join(" | "));
}

try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 }, locale: "pt-BR", timezoneId: "America/Fortaleza",
  });
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  await seed(page);

  for (const view of ["Hoje", "Tabela", "Kanban", "Calendário", "Painel"]) {
    await page.locator(".sidenav").getByRole("button", { name: view }).click();
    await page.waitForTimeout(350);
    await radiiCheck(page, view);
  }

  // Sombras de cartão consistentes entre Hoje, Kanban e Painel.
  const shadows = {};
  for (const [view, sel] of [["Hoje", ".today-task"], ["Kanban", ".kanban-card"], ["Painel", ".dashboard-board"]]) {
    await page.locator(".sidenav").getByRole("button", { name: view }).click();
    await page.waitForTimeout(300);
    shadows[view] = await page.locator(sel).first().evaluate((e) => getComputedStyle(e).boxShadow);
  }
  check("sombra de cartão igual em Hoje/Kanban/Painel",
    shadows.Hoje !== "none" && shadows.Hoje === shadows.Kanban && shadows.Hoje === shadows.Painel,
    JSON.stringify(shadows));

  // Tabela: sem faixa vazia à direita, sem borda externa dupla.
  await page.locator(".sidenav").getByRole("button", { name: "Tabela" }).click();
  await page.waitForTimeout(350);
  const table = await page.evaluate(() => {
    const wrap = document.querySelector(".table-view__scroll");
    const t = document.querySelector(".table-view__table");
    const wr = wrap.getBoundingClientRect(), tr = t.getBoundingClientRect();
    return {
      gapRight: (wr.x + wr.width) - (tr.x + tr.width),
      gapBottom: (wr.y + wr.height) - (tr.y + tr.height),
      gapLeft: tr.x - wr.x, gapTop: tr.y - wr.y,
    };
  });
  check("tabela encosta nas bordas do contêiner (sem faixa nem dupla)",
    [table.gapRight, table.gapBottom, table.gapLeft, table.gapTop].every((g) => Math.abs(g - 1) < 0.6),
    JSON.stringify(table));

  // Calendário: grade com borda simples e selecionado legível fora de hoje.
  await page.locator(".sidenav").getByRole("button", { name: "Calendário" }).click();
  await page.waitForTimeout(350);
  const cal = await page.evaluate(() => {
    const m = document.querySelector(".calendar-month");
    const days = [...document.querySelectorAll(".calendar-month__day")];
    const mr = m.getBoundingClientRect(), last = days[days.length - 1].getBoundingClientRect();
    const cs = (e) => getComputedStyle(e);
    return {
      right: (mr.x + mr.width) - (last.x + last.width),
      bottom: (mr.y + mr.height) - (last.y + last.height),
      internal: cs(days[1]).borderLeftWidth + "/" + cs(days[0]).borderRightWidth,
    };
  });
  check("calendário mês: borda externa simples, interna única",
    Math.abs(cal.right - 1) < 0.6 && Math.abs(cal.bottom - 1) < 0.6 && cal.internal === "1px/0px",
    JSON.stringify(cal));
  const otherDay = page.locator(".calendar-month__day:not(.is-today) .calendar-day-number").first();
  await otherDay.click();
  await page.waitForTimeout(300);
  // Clicar no dia abre a visão Dia; volta ao Mês e confere o selecionado.
  await page.getByRole("button", { name: "Mês", exact: true }).click();
  await page.waitForTimeout(300);
  const selected = await page.evaluate(() => {
    const e = document.querySelector(".calendar-month__day.is-selected:not(.is-today)");
    if (!e) return null;
    const cs = getComputedStyle(e);
    return { bg: cs.backgroundColor, shadow: cs.boxShadow };
  });
  check("dia selecionado (não hoje) tem fundo e anel fortes",
    !!selected && selected.bg !== "rgba(0, 0, 0, 0)" && selected.shadow.includes("2px"),
    JSON.stringify(selected));

  // Selecionados da lateral e foco sobre fundo escuro.
  await page.locator(".sidenav").getByRole("button", { name: "Hoje" }).click();
  await page.waitForTimeout(300);
  const side = await page.evaluate(() => {
    const on = document.querySelector(".sidenav button.on");
    const board = document.querySelector(".boards-row--selected");
    const cs = (e) => getComputedStyle(e);
    return {
      navBg: cs(on).backgroundColor, navAria: on.getAttribute("aria-current"),
      boardBg: cs(board).backgroundColor,
      boardAria: board.querySelector(".boards-row__main").getAttribute("aria-current"),
      focusVar: cs(document.querySelector(".sidebar")).getPropertyValue("--color-focus").trim(),
    };
  });
  check("selecionados da lateral legíveis e anunciados",
    side.navBg === "rgb(0, 115, 234)" && side.navAria === "page" &&
    side.boardBg !== "rgba(0, 0, 0, 0)" && side.boardAria === "true",
    JSON.stringify(side));
  check("anel de foco claro sobre a sidebar escura", side.focusVar === "#6db3ff", side.focusVar);

  // Pressionar (:active) muda só a cor, sem mover nada.
  const navBtn = page.locator(".sidenav button:not(.on)").first();
  const rectBefore = await navBtn.evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
  const box = await navBtn.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(80);
  const pressed = await navBtn.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { bg: getComputedStyle(e).backgroundColor, rect: [r.x, r.y, r.width, r.height] };
  });
  await page.mouse.up();
  check(":active da navegação colore sem saltar",
    pressed.bg !== "rgba(0, 0, 0, 0)" && JSON.stringify(pressed.rect) === JSON.stringify(rectBefore),
    JSON.stringify(pressed));

  await focusWalk(page, "desktop Hoje");
  await page.locator(".sidenav").getByRole("button", { name: "Tabela" }).click();
  await page.waitForTimeout(350);
  await focusWalk(page, "desktop Tabela");
  await page.locator(".sidenav").getByRole("button", { name: "Calendário" }).click();
  await page.waitForTimeout(350);
  await focusWalk(page, "desktop Calendário", 80);

  // Celular + dark.
  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 }, locale: "pt-BR", timezoneId: "America/Fortaleza",
  });
  mobile.on("pageerror", (e) => errors.push("mobile: " + e.message));
  await seed(mobile);
  await radiiCheck(mobile, "celular Hoje");
  const bottom = await mobile.evaluate(() => {
    const on = document.querySelector(".bottombar button.on");
    const cs = getComputedStyle(on);
    return { bg: cs.backgroundColor, radius: cs.borderTopLeftRadius, aria: on.getAttribute("aria-current") };
  });
  check("barra inferior: selecionado legível, raio da escala",
    bottom.bg !== "rgba(0, 0, 0, 0)" && bottom.radius === "8px" && bottom.aria === "page",
    JSON.stringify(bottom));
  await focusWalk(mobile, "celular Hoje", 40);
  await mobile.getByRole("button", { name: /Modo escuro/ }).click();
  await mobile.waitForTimeout(300);
  const dark = await mobile.evaluate(() => {
    const task = document.querySelector(".today-task");
    const cs = getComputedStyle(task);
    return { border: cs.borderTopColor, shadow: cs.boxShadow, bg: cs.backgroundColor };
  });
  check("dark: cartão mantém borda e sombra", dark.shadow !== "none" && dark.border !== dark.bg,
    JSON.stringify(dark));
  await radiiCheck(mobile, "celular dark");

  check("zero erros de console/página", errors.length === 0, errors.join(" | "));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks OK`);
process.exit(failed ? 1 : 0);
