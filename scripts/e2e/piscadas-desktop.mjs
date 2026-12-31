// Piscadas e saltos no desktop: troca as 5 visões repetido medindo
// CLS (PerformanceObserver), frames via requestAnimationFrame (opacidade,
// transform e geometria de elementos estáveis), screenshots durante a
// troca (luminância média), hover no kanban, tema e modais.
// Uso: npm run dev -- --port 5341 --bypass-lock --strictPort  (terminal 1)
//      node scripts/e2e/piscadas-desktop.mjs    (terminal 2)
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:5341";
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}
const r1 = (n) => Math.round(n * 10) / 10;

const browser = await chromium.launch({
  executablePath:
    process.env.HOME +
    "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell",
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));

// CLS + long tasks desde o primeiro frame.
await page.addInitScript(() => {
  window.__shifts = [];
  window.__long = [];
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries())
        window.__shifts.push({ t: e.startTime, v: e.value, input: e.hadRecentInput });
    }).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries())
        window.__long.push({ t: e.startTime, d: e.duration });
    }).observe({ type: "longtask", buffered: true });
  } catch { /* navegador sem suporte: geometria abaixo cobre */ }
});

// Amostra frames por `ms`: opacidade/transform do conteúdo e retângulos
// dos elementos que nunca deveriam se mexer numa troca de visão.
function sampleFrames(ms) {
  return page.evaluate((dur) => new Promise((resolve) => {
    const frames = [];
    const t0 = performance.now();
    const rect = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return [b.x, b.y, b.width, b.height];
    };
    const step = () => {
      const content = document.querySelector(".content");
      const cs = content ? getComputedStyle(content) : null;
      const m = cs && cs.transform !== "none"
        ? cs.transform.match(/matrix\(([^)]+)\)/) : null;
      frames.push({
        t: performance.now() - t0,
        opacity: cs ? Number(cs.opacity) : 1,
        ty: m ? Number(m[1].split(",")[5]) : 0,
        sidebar: rect(".sidebar"), topbar: rect(".topbar"),
        title: rect(".titlebox h1"), search: rect(".search"),
        content: rect(".content"),
        scrollW: window.innerWidth - document.documentElement.clientWidth,
        scrollY: window.scrollY,
        loading: !!document.querySelector(".view-loading"),
        empty: content ? content.innerText.trim().length === 0 : true,
      });
      if (performance.now() - t0 < dur) requestAnimationFrame(step);
      else resolve(frames);
    };
    requestAnimationFrame(step);
  }), ms);
}

function analyse(frames) {
  const blink = frames.filter((f) => f.opacity < 0.99).length;
  const maxTy = Math.max(0, ...frames.map((f) => Math.abs(f.ty)));
  let stableJump = 0, contentJump = 0;
  for (let i = 1; i < frames.length; i++) {
    for (const k of ["sidebar", "topbar", "title", "search"]) {
      const a = frames[i - 1][k], b = frames[i][k];
      // Posição (x/y) de todos; largura só de quem não muda de texto
      // (o título muda de largura ao trocar "Hoje" por "Tabela": não é salto).
      if (a && b) stableJump = Math.max(stableJump,
        Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]),
        k === "title" ? 0 : Math.abs(b[2] - a[2]));
    }
    const a = frames[i - 1].content, b = frames[i].content;
    if (a && b) contentJump = Math.max(contentJump,
      Math.abs(b[0] - a[0]), Math.abs(b[2] - a[2]));
  }
  const scrollWs = [...new Set(frames.map((f) => f.scrollW))];
  const blank = frames.filter((f) => f.empty || f.loading).length;
  return { n: frames.length, blink, maxTy, stableJump, contentJump, scrollWs, blank };
}

async function switchView(label, ms = 600) {
  const sampling = sampleFrames(ms);
  await page.locator(".sidenav").getByRole("button", { name: label, exact: true }).click();
  const frames = await sampling;
  await page.waitForTimeout(120);
  return analyse(frames);
}

try {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Hoje" }).waitFor();

  // Semeia pela interface: 1 quadro, 12 tarefas de hoje (força rolagem).
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill("Trabalho Piscadas");
  await page.getByRole("button", { name: "Criar quadro" }).click();
  for (let i = 1; i <= 12; i++) {
    await page.getByRole("button", { name: "Nova tarefa" }).click();
    await page.locator(".sheet input").first().fill(`Tarefa piscada ${i}`);
    await page.getByRole("button", { name: "Criar tarefa" }).click();
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(400);
  await page.evaluate(() => { window.__shifts.length = 0; window.__long.length = 0; });

  const VIEWS = ["Tabela", "Kanban", "Calendário", "Painel", "Hoje"];
  const all = [];
  // Ciclo 1 = primeira abertura de cada visão (chunk preguiçoso);
  // ciclos 2-4 = uso repetido, ida e volta.
  for (let cycle = 1; cycle <= 4; cycle++) {
    const order = cycle % 2 ? VIEWS : [...VIEWS].reverse();
    for (const v of order) {
      const a = await switchView(v);
      all.push({ cycle, v, ...a });
      console.log(`ciclo ${cycle} -> ${v}: frames=${a.n} piscada(opacidade<1)=${a.blink}` +
        ` tyMax=${r1(a.maxTy)}px saltoEstavel=${r1(a.stableJump)}px` +
        ` saltoConteudo=${r1(a.contentJump)}px barra=${a.scrollWs.join("/")}px vazios=${a.blank}`);
    }
  }
  const repeat = all.filter((a) => a.cycle > 1);
  check("sem piscada de opacidade nas trocas repetidas",
    repeat.every((a) => a.blink === 0),
    `máx ${Math.max(...repeat.map((a) => a.blink))} frames com opacidade<1`);
  check("sem deslocamento vertical do conteúdo nas trocas",
    repeat.every((a) => a.maxTy <= 0.5),
    `tyMax ${r1(Math.max(...repeat.map((a) => a.maxTy)))}px`);
  check("elementos estáveis (lateral/topo/título/busca) parados",
    all.every((a) => a.stableJump <= 1),
    `salto máx ${r1(Math.max(...all.map((a) => a.stableJump)))}px`);
  check("conteúdo não salta de largura/posição entre visões",
    repeat.every((a) => a.contentJump <= 1),
    `salto máx ${r1(Math.max(...repeat.map((a) => a.contentJump)))}px`);
  check("largura da barra de rolagem constante (sem empurrar a página)",
    all.every((a) => a.scrollWs.length === 1) &&
      new Set(all.flatMap((a) => a.scrollWs)).size === 1,
    `valores ${[...new Set(all.flatMap((a) => a.scrollWs))].join("/")}px`);
  check("nenhum frame vazio/carregando nas trocas repetidas",
    repeat.every((a) => a.blank === 0),
    `máx ${Math.max(...repeat.map((a) => a.blank))} frames`);
  const first = all.filter((a) => a.cycle === 1);
  console.log(`primeira abertura: vazios/carregando por visão = ` +
    first.map((a) => `${a.v}:${a.blank}`).join(" "));
  check("primeira abertura de cada visão sem frame vazio",
    first.every((a) => a.blank === 0),
    `máx ${Math.max(...first.map((a) => a.blank))} frames`);

  // Screenshots durante uma troca: luminância média não pode oscilar
  // (piscada = clareia/escurece e volta).
  const shots = [];
  const clickP = page.locator(".sidenav")
    .getByRole("button", { name: "Tabela", exact: true }).click();
  for (const wait of [0, 50, 50, 100, 200]) {
    await page.waitForTimeout(wait);
    shots.push((await page.screenshot()).toString("base64"));
  }
  await clickP;
  const lums = await page.evaluate(async (b64s) => {
    const out = [];
    for (const b64 of b64s) {
      const img = new Image();
      img.src = "data:image/png;base64," + b64;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = 320; c.height = 200;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, 320, 200);
      const d = ctx.getImageData(0, 0, 320, 200).data;
      let s = 0;
      for (let i = 0; i < d.length; i += 16)
        s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      out.push(s / (d.length / 16));
    }
    return out;
  }, shots);
  const lumSwing = Math.max(...lums) - Math.min(...lums);
  console.log(`luminância nos frames da troca Hoje->Tabela: ${lums.map(r1).join(" -> ")}`);
  check("sem oscilação de luminância na troca (screenshot)", lumSwing < 12,
    `amplitude ${r1(lumSwing)}`);

  // Hover no cartão do kanban não pode empurrar os cartões de baixo.
  await page.locator(".sidenav").getByRole("button", { name: "Kanban", exact: true }).click();
  await page.waitForTimeout(400);
  const cards = page.locator(".kanban-card");
  const before = await cards.nth(1).boundingBox();
  await cards.nth(0).hover();
  await page.waitForTimeout(350);
  const after = await cards.nth(1).boundingBox();
  const siblingShift = Math.abs(after.y - before.y);
  check("hover no kanban não empurra o cartão de baixo", siblingShift <= 1,
    `deslocou ${r1(siblingShift)}px`);

  // Tema claro<->dark: fundo muda uma vez, sem frames intermediários
  // repetidos nem salto de geometria.
  const themeSampling = page.evaluate(() => new Promise((resolve) => {
    const frames = []; const t0 = performance.now();
    const step = () => {
      const bg = getComputedStyle(document.querySelector(".shell")).backgroundColor;
      const c = document.querySelector(".content").getBoundingClientRect();
      frames.push({ bg, x: c.x, w: c.width });
      if (performance.now() - t0 < 500) requestAnimationFrame(step);
      else resolve(frames);
    };
    requestAnimationFrame(step);
  }));
  await page.getByRole("button", { name: "Modo escuro" }).click();
  const themeFrames = await themeSampling;
  const bgStates = [...new Set(themeFrames.map((f) => f.bg))];
  const themeJump = Math.max(...themeFrames.map((f) => Math.abs(f.x - themeFrames[0].x)));
  check("troca de tema sem piscada nem salto", bgStates.length <= 2 && themeJump <= 1,
    `estados de fundo=${bgStates.length} salto=${r1(themeJump)}px`);
  await page.getByRole("button", { name: "Modo escuro" }).click();
  await page.waitForTimeout(300);

  // Modais: abrir/fechar folha e inspetor não mexe no fundo.
  await page.locator(".sidenav").getByRole("button", { name: "Hoje", exact: true }).click();
  await page.waitForTimeout(400);
  const sheetSampling = sampleFrames(600);
  await page.getByRole("button", { name: "Nova tarefa" }).click();
  const sheetA = analyse(await sheetSampling);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  check("abrir folha não mexe no fundo", sheetA.stableJump <= 1 && sheetA.scrollWs.length === 1,
    `saltoEstavel=${r1(sheetA.stableJump)}px barra=${sheetA.scrollWs.join("/")}px`);

  const inspSampling = sampleFrames(600);
  await page.locator(".today").getByText("Tarefa piscada 1").first().click();
  const inspA = analyse(await inspSampling);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  check("abrir inspetor não mexe no fundo", inspA.stableJump <= 1 && inspA.scrollWs.length === 1,
    `saltoEstavel=${r1(inspA.stableJump)}px barra=${inspA.scrollWs.join("/")}px`);

  const { shifts, longs } = await page.evaluate(() => ({
    shifts: window.__shifts, longs: window.__long,
  }));
  const clsEligible = shifts.filter((s) => !s.input).reduce((a, s) => a + s.v, 0);
  const clsRaw = shifts.reduce((a, s) => a + s.v, 0);
  console.log(`layout-shift: ${shifts.length} entradas, CLS elegível=${clsEligible.toFixed(4)}` +
    ` bruto=${clsRaw.toFixed(4)} (clique exclui 500ms do CLS oficial)`);
  console.log(`long tasks >50ms: ${longs.length}` +
    (longs.length ? ` máx ${r1(Math.max(...longs.map((l) => l.d)))}ms` : ""));
  check("CLS elegível abaixo de 0.01", clsEligible < 0.01, clsEligible.toFixed(4));
  check("sem erros de console/página", errors.length === 0, errors.slice(0, 3).join(" | "));
} catch (e) {
  check("fluxo sem exceção", false, e.message.split("\n")[0]);
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks OK`);
process.exit(failed.length ? 1 : 0);
