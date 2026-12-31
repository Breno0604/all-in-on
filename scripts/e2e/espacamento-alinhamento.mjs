// Auditoria de espaçamento/alinhamento: grade 4/8, margens, linhas,
// ícone/texto no mesmo centro, parado e após hover/clique.
// Uso: subir `npm run dev -- --port 5341 --strictPort` e rodar este script.
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:5341";
const results = [];
const errors = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}
const r1 = (n) => Math.round(n * 10) / 10;

const browser = await chromium.launch({
  executablePath:
    process.env.HOME +
    "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell",
});

async function seed(page, mobile = false) {
  await page.goto(BASE, { waitUntil: "networkidle" });
  if (mobile) { await page.getByRole("button", { name: "Abrir menu" }).click(); await page.waitForTimeout(400); }
  for (const name of ["Trabalho", "Estudos"]) {
    await page.getByRole("button", { name: "+ Novo quadro" }).click();
    await page.getByLabel("Nome do quadro").fill(name);
    await page.getByRole("button", { name: "Criar quadro" }).click();
    await page.waitForTimeout(120);
  }
  if (mobile) { await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
  const today = await page.evaluate(() => {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  });
  for (const [name, board] of [
    ["Revisar ordens de serviço", "Trabalho"],
    ["Exportar Base Serviços", "Trabalho"],
    ["Programar equipes da semana", "Trabalho"],
    ["Estudar React", "Estudos"],
  ]) {
    await page.getByRole("button", { name: "Nova tarefa" }).click();
    const sheet = page.locator(".sheet");
    await sheet.getByLabel("Nome").fill(name);
    await sheet.getByLabel("Quadro").selectOption({ label: board });
    await sheet.getByLabel("Prazo").fill(today);
    await page.getByRole("button", { name: "Criar tarefa" }).click();
    await sheet.waitFor({ state: "detached" });
  }
  await page.waitForTimeout(300);
}

// Mede, dentro de cada elemento, o centro vertical do ícone (svg) e do
// primeiro nó de texto visível; devolve o maior desvio em px.
async function iconTextDelta(page, selector) {
  return page.evaluate((sel) => {
    const out = [];
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const icon = el.querySelector("svg");
      let textRect = null;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (!node.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const rr = range.getBoundingClientRect();
        if (rr.width > 0) { textRect = rr; break; }
      }
      if (!textRect) continue;
      const textCenter = textRect.y + textRect.height / 2;
      const boxCenter = r.y + r.height / 2;
      out.push({
        label: el.textContent.trim().slice(0, 24),
        iconDelta: icon
          ? Math.abs(icon.getBoundingClientRect().y + icon.getBoundingClientRect().height / 2 - textCenter)
          : null,
        boxDelta: Math.abs(boxCenter - textCenter),
        x: r.x, y: r.y, w: r.width, h: r.height,
      });
    }
    return out;
  }, selector);
}

async function boxes(page, selector) {
  return page.evaluate((sel) =>
    [...document.querySelectorAll(sel)]
      .map((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, t: el.textContent.trim().slice(0, 20) }; })
      .filter((b) => b.w > 0 && b.h > 0), selector);
}

async function spacingOf(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const cs = getComputedStyle(el);
    const pick = {};
    for (const p of ["paddingTop","paddingRight","paddingBottom","paddingLeft","marginTop","marginBottom","rowGap","columnGap"])
      pick[p] = parseFloat(cs[p]);
    return pick;
  }, selector);
}

const offGrid = (vals) => Object.entries(vals ?? {})
  .filter(([, v]) => Number.isFinite(v) && v !== 0 && Math.round(v) % 4 !== 0)
  .map(([k, v]) => `${k}=${v}`);

try {
  // ---------- Desktop ----------
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 800 }, locale: "pt-BR",
    timezoneId: "America/Fortaleza", colorScheme: "light",
  });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  await seed(page);

  // Ícone x texto na navegação, marca, quadros e topo.
  for (const [label, sel] of [
    ["navegação lateral", ".sidenav button"],
    ["marca/usuário", ".brand, .user"],
    ["linhas de quadro", ".boards-row__main"],
    ["botões do topo", ".topbar .iconbtn, .topbar .new-task"],
  ]) {
    const rows = await iconTextDelta(page, sel);
    const worst = Math.max(0, ...rows.map((r) => r.iconDelta ?? 0));
    console.log(`  [medido] ${label}: ${rows.map((r) => `${r.label} íconeΔ=${r.iconDelta === null ? "-" : r1(r.iconDelta)} caixaΔ=${r1(r.boxDelta)} h=${r1(r.h)}`).join(" | ")}`);
    check(`${label}: ícone e texto no mesmo centro (≤1px)`, worst <= 1, `pior=${r1(worst)}px`);
  }

  // Bordas esquerdas alinhadas na lateral.
  const navBoxes = await boxes(page, ".sidenav button");
  const navX = [...new Set(navBoxes.map((b) => Math.round(b.x)))];
  const navH = [...new Set(navBoxes.map((b) => Math.round(b.h)))];
  check("navegação: mesma borda esquerda e mesma altura", navX.length === 1 && navH.length === 1,
    `x=${navX} h=${navH}`);
  const navGaps = navBoxes.slice(1).map((b, i) => r1(b.y - (navBoxes[i].y + navBoxes[i].h)));
  console.log(`  [medido] gaps navegação: ${navGaps.join(", ")}`);

  // Grade 4/8 nos contêineres principais.
  for (const [label, sel] of [
    ["sidebar", ".sidebar"], ["topbar", ".topbar"], ["content", ".content"],
    ["sidenav", ".sidenav"], ["marca", ".brand"],
  ]) {
    const sp = await spacingOf(page, sel);
    console.log(`  [medido] ${label}: ${JSON.stringify(sp)}`);
    check(`${label}: padding/margem/gap na grade 4/8`, offGrid(sp).length === 0, offGrid(sp).join(" "));
  }

  // Hoje: linhas mesma altura, status/prioridade centrados, grupos.
  const taskRows = await boxes(page, ".today-task");
  const rowH = [...new Set(taskRows.map((b) => Math.round(b.h)))];
  const rowX = [...new Set(taskRows.map((b) => Math.round(b.x)))];
  console.log(`  [medido] hoje linhas: ${taskRows.map((b) => `${b.t} x=${r1(b.x)} y=${r1(b.y)} h=${r1(b.h)}`).join(" | ")}`);
  check("Hoje: linhas mesma altura e borda esquerda", rowH.length === 1 && rowX.length === 1, `h=${rowH} x=${rowX}`);
  for (const [label, sel] of [["status Hoje", ".today-task .ui-status-slab"], ["prioridade Hoje", ".today-prio"]]) {
    const rows = await iconTextDelta(page, sel);
    const worst = Math.max(0, ...rows.map((r) => r.boxDelta));
    console.log(`  [medido] ${label}: ${rows.map((r) => `${r.label} Δ=${r1(r.boxDelta)} h=${r1(r.h)}`).join(" | ")}`);
    check(`${label}: texto centrado na caixa (≤1px)`, worst <= 1, `pior=${r1(worst)}px`);
  }

  // Hover/clique não move caixas (nav, linha Hoje).
  async function stableOnHover(selector, label) {
    const before = await boxes(page, selector);
    await page.locator(selector).first().hover();
    await page.waitForTimeout(300);
    const after = await boxes(page, selector);
    const same = JSON.stringify(before.map((b) => [r1(b.x), r1(b.y), r1(b.w), r1(b.h)])) ===
      JSON.stringify(after.map((b) => [r1(b.x), r1(b.y), r1(b.w), r1(b.h)]));
    check(`${label}: hover não move nem redimensiona`, same,
      same ? "" : `antes=${JSON.stringify(before)} depois=${JSON.stringify(after)}`);
  }
  await stableOnHover(".sidenav button", "navegação");
  await stableOnHover(".today-task", "linha Hoje");

  // Conteúdo: mesma borda/largura nas 5 visões + alturas de linha por visão.
  const contentByView = {};
  // Prioridade real numa tarefa (pílula com texto, não só o traço vazio).
  await page.locator(".today-name").first().click();
  await page.waitForTimeout(400);
  const prio = page.locator(".task-inspector select").nth(1);
  if (await prio.count()) await prio.selectOption({ label: "Alta" }).catch(() => {});
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  const prioRows = await iconTextDelta(page, ".today-prio");
  console.log(`  [medido] prioridade Hoje: ${prioRows.map((r) => `${r.label} Δ=${r1(r.boxDelta)} h=${r1(r.h)}`).join(" | ")}`);
  check("prioridade Hoje: texto centrado e altura na grade",
    prioRows.every((r) => r.boxDelta <= 1 && Math.round(r.h) % 4 === 0));

  // Coluna de texto da lateral: navegação e quadros começam no mesmo x.
  const textX = await page.evaluate(() => {
    const xOf = (el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let n; while ((n = walker.nextNode())) {
        if (!n.textContent.trim()) continue;
        const range = document.createRange(); range.selectNodeContents(n);
        return range.getBoundingClientRect().x;
      } return null;
    };
    return {
      nav: xOf(document.querySelector(".sidenav button")),
      board: xOf(document.querySelector(".boards-row__main")),
      navIconCenter: (() => { const r = document.querySelector(".sidenav button svg").getBoundingClientRect(); return r.x + r.width / 2; })(),
      boardDotCenter: (() => { const r = document.querySelector(".boards-row__dot").getBoundingClientRect(); return r.x + r.width / 2; })(),
    };
  });
  console.log(`  [medido] lateral texto/centros: ${JSON.stringify(textX)}`);
  check("lateral: texto da navegação e dos quadros no mesmo x (≤1px)",
    Math.abs(textX.nav - textX.board) <= 1, `nav=${r1(textX.nav)} quadro=${r1(textX.board)}`);
  check("lateral: centro do ícone e do ponto do quadro alinhados (≤1px)",
    Math.abs(textX.navIconCenter - textX.boardDotCenter) <= 1,
    `ícone=${r1(textX.navIconCenter)} ponto=${r1(textX.boardDotCenter)}`);

  await page.locator(".boards-row__main").first().click();
  await page.waitForTimeout(200);
  for (const view of ["Hoje", "Tabela", "Kanban", "Calendário", "Painel"]) {
    await page.locator(".sidenav").getByRole("button", { name: view }).click();
    await page.waitForTimeout(450);
    const c = await boxes(page, ".content");
    contentByView[view] = c[0] ? [Math.round(c[0].x), Math.round(c[0].w)] : null;
    if (view === "Tabela") {
      const rows = await boxes(page, ".table-view__table tbody tr");
      console.log(`  [medido] tabela linhas h: ${rows.map((b) => r1(b.h)).join(", ")}`);
      check("Tabela: linhas mesma altura", new Set(rows.map((b) => Math.round(b.h))).size <= 1);
      const sp = await spacingOf(page, ".table-view__table td");
      console.log(`  [medido] célula tabela: ${JSON.stringify(sp)}`);
    }
    if (view === "Kanban") {
      const cols = await boxes(page, ".kanban-col");
      const cards = await boxes(page, ".kanban-card");
      console.log(`  [medido] kanban colunas: ${cols.map((b) => `x=${r1(b.x)} w=${r1(b.w)}`).join(" | ")} cartões h=${cards.map((b) => r1(b.h)).join(",")}`);
      check("Kanban: colunas mesma largura", new Set(cols.map((b) => Math.round(b.w))).size === 1);
      const gaps = cols.slice(1).map((b, i) => r1(b.x - (cols[i].x + cols[i].w)));
      check("Kanban: gap entre colunas na grade 4/8 e uniforme",
        new Set(gaps).size === 1 && gaps.every((g) => Math.round(g) % 4 === 0), `gaps=${gaps}`);
      await stableOnHover(".kanban-card", "cartão kanban");
    }
    if (view === "Calendário") {
      const cells = await boxes(page, ".calendar-month__day");
      const byRow = {};
      for (const c of cells) (byRow[Math.round(c.y)] ??= []).push(Math.round(c.h));
      console.log(`  [medido] calendário células: ${cells.length} w=${[...new Set(cells.map((b) => Math.round(b.w)))]} alturas por semana=${JSON.stringify(byRow)}`);
      check("Calendário: células da mesma semana mesma altura e largura",
        Object.values(byRow).every((hs) => new Set(hs).size === 1) &&
        new Set(cells.map((b) => Math.round(b.w))).size === 1);
      const modes = await spacingOf(page, ".calendar-modes");
      check("Calendário: gap dos modos na grade 4/8", offGrid(modes).length === 0, offGrid(modes).join(" "));
    }
    if (view === "Painel") {
      const cards = await boxes(page, ".dashboard-card, .stat-card");
      console.log(`  [medido] painel cartões: ${cards.map((b) => `x=${r1(b.x)} y=${r1(b.y)} w=${r1(b.w)} h=${r1(b.h)}`).join(" | ")}`);
      // 86 = conteúdo na grade (84) + 2 de borda, como Hoje 54 e Tabela 45.
      check("Painel: cartões mesma largura/altura, altura inteira",
        new Set(cards.map((b) => Math.round(b.w))).size === 1 &&
        new Set(cards.map((b) => Math.round(b.h))).size === 1 &&
        cards.every((b) => Math.abs(b.h - Math.round(b.h)) < 0.05),
        `h=${cards.map((b) => r1(b.h))}`);
    }
  }
  console.log(`  [medido] content por visão: ${JSON.stringify(contentByView)}`);
  check("conteúdo: mesma borda e largura nas 5 visões",
    new Set(Object.values(contentByView).map((v) => JSON.stringify(v))).size === 1);

  // Clique na navegação: estado ativo não desloca itens.
  await page.locator(".sidenav").getByRole("button", { name: "Hoje" }).click();
  await page.waitForTimeout(300);
  const navBefore = await boxes(page, ".sidenav button");
  await page.locator(".sidenav").getByRole("button", { name: "Tabela" }).click();
  await page.waitForTimeout(450);
  const navAfter = await boxes(page, ".sidenav button");
  check("clique na navegação não desloca os itens",
    JSON.stringify(navBefore.map((b) => [r1(b.x), r1(b.y), r1(b.h)])) ===
    JSON.stringify(navAfter.map((b) => [r1(b.x), r1(b.y), r1(b.h)])));

  await ctx.close();

  // ---------- Mobile ----------
  const mctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, locale: "pt-BR",
    timezoneId: "America/Fortaleza", colorScheme: "light",
    isMobile: true, hasTouch: true,
  });
  const mp = await mctx.newPage();
  mp.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  mp.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  await seed(mp, true);

  const bottom = await boxes(mp, ".bottombar button");
  console.log(`  [medido] barra inferior: ${bottom.map((b) => `${b.t} x=${r1(b.x)} w=${r1(b.w)} h=${r1(b.h)}`).join(" | ")}`);
  check("barra inferior: itens mesma largura e altura",
    new Set(bottom.map((b) => Math.round(b.w))).size === 1 &&
    new Set(bottom.map((b) => Math.round(b.h))).size === 1);
  const bottomRows = await iconTextDelta(mp, ".bottombar button");
  console.log(`  [medido] barra inferior ícone/texto: ${bottomRows.map((r) => `${r.label} Δ=${r.iconDelta === null ? "-" : r1(r.iconDelta)}`).join(" | ")}`);
  const spContent = await spacingOf(mp, ".content");
  console.log(`  [medido] content mobile: ${JSON.stringify(spContent)}`);
  check("content mobile: padding na grade 4/8 (exceto respiro da barra)",
    offGrid({ paddingTop: spContent.paddingTop, paddingLeft: spContent.paddingLeft, paddingRight: spContent.paddingRight }).length === 0,
    offGrid(spContent).join(" "));
  const mRows = await boxes(mp, ".today-task");
  console.log(`  [medido] hoje mobile linhas h: ${mRows.map((b) => r1(b.h)).join(", ")} x: ${mRows.map((b) => r1(b.x)).join(", ")}`);
  check("Hoje mobile: linhas mesma altura e borda",
    new Set(mRows.map((b) => Math.round(b.h))).size <= 1 &&
    new Set(mRows.map((b) => Math.round(b.x))).size <= 1);

  check("zero erros de console/página", errors.length === 0, errors.join(" | "));
  await mctx.close();
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks OK`);
process.exit(failed ? 1 : 0);
