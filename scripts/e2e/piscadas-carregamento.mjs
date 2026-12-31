// Piscadas no carregamento inicial: tema (FOUC), fontes, skeleton e
// chunks preguiçosos. Roda contra o build de produção (vite preview),
// com rotas atrasadas de propósito para enxergar os estados transitórios.
// Uso: npm run build && npx vite preview --port 5331
//      BASE_URL=http://127.0.0.1:5331 node scripts/e2e/piscadas-carregamento.mjs
import { chromium } from "playwright-core";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5331";
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({
  executablePath:
    process.env.HOME +
    "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell",
});

// Amostrador de quadros: registra, a cada frame, tema aplicado, fundo
// computado do <html> e texto visível. É assim que a piscada aparece:
// fundo claro num quadro e escuro no seguinte (ou o contrário).
const sampler = (saved) => {
  if (saved) localStorage.setItem("allinon-theme", saved);
  window.__frames = [];
  window.__cls = 0;
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (!e.hadRecentInput) window.__cls += e.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  } catch { /* navegador sem layout-shift */ }
  const tick = () => {
    const cs = getComputedStyle(document.documentElement);
    window.__frames.push({
      t: Math.round(performance.now()),
      theme: document.documentElement.dataset.theme ?? null,
      bg: cs.backgroundColor,
      text: (document.body?.innerText ?? "").slice(0, 40).replace(/\s+/g, " "),
    });
    if (performance.now() < 4000) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

async function themeCase({ name, saved, scheme, expectTheme, expectBg }) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    colorScheme: scheme,
  });
  const page = await ctx.newPage();
  await page.addInitScript(sampler, saved);
  // Atrasa JS/CSS principais: o primeiro quadro pintado é o que o
  // usuário vê numa rede lenta; ele já tem de nascer no tema certo.
  await page.route("**/assets/index-*.{js,css}", async (route) => {
    await sleep(600);
    await route.continue();
  });
  await page.route("**/api/session", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' }));
  await page.goto(BASE, { waitUntil: "commit" });
  await page.waitForTimeout(350);
  const early = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme ?? null,
    bg: getComputedStyle(document.documentElement).backgroundColor,
  }));
  check(`${name}: tema certo antes do JS principal`,
    early.theme === expectTheme && early.bg === expectBg,
    `tema=${early.theme} fundo=${early.bg} esperado=${expectTheme}/${expectBg}`);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(400);
  const frames = await page.evaluate(() => window.__frames);
  const bgs = [...new Set(frames.map((f) => f.bg))];
  check(`${name}: fundo nunca troca de cor (sem piscada)`,
    bgs.length === 1 && bgs[0] === expectBg, `fundos vistos=${bgs.join(" | ")}`);
  const themes = [...new Set(frames.map((f) => f.theme))];
  check(`${name}: data-theme estável desde o 1º quadro`,
    themes.length === 1 && themes[0] === expectTheme, `temas=${themes.join(" | ")}`);
  await ctx.close();
}

try {
  // O script de tema no index.html precisa do hash liberado no CSP,
  // senão em produção o navegador bloqueia e a piscada volta.
  const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
  const headers = readFileSync(new URL("../../public/_headers", import.meta.url), "utf8");
  const inline = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? "";
  const hash = "sha256-" + createHash("sha256").update(inline).digest("base64");
  check("hash do script de tema liberado no CSP", headers.includes(`'${hash}'`), hash);

  await themeCase({ name: "salvo dark, sistema claro", saved: "dark", scheme: "light",
    expectTheme: "dark", expectBg: "rgb(18, 18, 18)" });
  await themeCase({ name: "salvo claro, sistema dark", saved: "light", scheme: "dark",
    expectTheme: "light", expectBg: "rgb(246, 247, 251)" });
  await themeCase({ name: "sem salvo, sistema dark", saved: null, scheme: "dark",
    expectTheme: "dark", expectBg: "rgb(18, 18, 18)" });
  await themeCase({ name: "sem salvo, sistema claro", saved: null, scheme: "light",
    expectTheme: "light", expectBg: "rgb(246, 247, 251)" });

  // Fontes: segura os woff2, mede a largura de textos-chave com a fonte
  // reserva e depois da troca. Salto grande = texto "pulando" na tela.
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await page.addInitScript(sampler, "light");
    let releaseFonts;
    const fontsHeld = new Promise((r) => { releaseFonts = r; });
    await page.route("**/*.woff2", async (route) => {
      await fontsHeld;
      await route.continue();
    });
    await page.route("**/api/session", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' }));
    await page.goto(BASE, { waitUntil: "networkidle" }).catch(() => {});
    await page.getByRole("heading", { name: "Hoje" }).waitFor();
    const measure = () => page.evaluate(() => {
      const grab = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        // Largura do texto, não da caixa (o h1 é bloco e a caixa segue a data).
        const range = document.createRange();
        range.selectNodeContents(el);
        const r = range.getBoundingClientRect();
        return { w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10,
          x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10 };
      };
      return {
        title: grab(".titlebox h1"),
        brand: grab(".brand b"),
        nav: grab(".sidenav button"),
        content: grab(".content"),
        fonts: document.fonts.status,
      };
    });
    const before = await measure();
    releaseFonts();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    const after = await measure();
    const cls = await page.evaluate(() => window.__cls);
    console.log("  fontes antes:", JSON.stringify(before));
    console.log("  fontes depois:", JSON.stringify(after), "CLS:", cls.toFixed(4));
    const jump = Math.max(
      Math.abs((after.title?.w ?? 0) - (before.title?.w ?? 0)),
      Math.abs((after.brand?.w ?? 0) - (before.brand?.w ?? 0)),
      Math.abs((after.content?.y ?? 0) - (before.content?.y ?? 0)),
    );
    check("troca de fonte sem salto visível (≤2px)", jump <= 2, `salto=${jump}px`);
    check("CLS do carregamento inicial ≤ 0.01", cls <= 0.01, `CLS=${cls.toFixed(4)}`);
    await ctx.close();
  }

  // Skeleton/gate: sessão rápida não pode mostrar "Carregando…" piscando;
  // sessão lenta mostra um estado estável, sem trocar de fundo.
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.addInitScript(sampler, "dark");
    await page.route("**/api/session", async (route) => {
      await sleep(120);
      await route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' });
    });
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    const frames = await page.evaluate(() => window.__frames);
    const gateFrames = frames.filter((f) => f.text.includes("Carregando"));
    check("sessão rápida: sem texto Carregando piscando", gateFrames.length === 0,
      `quadros com Carregando=${gateFrames.length}`);
    await ctx.close();
  }

  // Chunk preguiçoso: clicar numa visão ainda não baixada não pode
  // esvaziar a tela nem mostrar o fallback por um instante (piscada).
  // Com rede lenta, o indicador só aparece depois de 300ms e a altura
  // do conteúdo não colapsa.
  for (const delay of [120, 2500]) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await page.route("**/api/session", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' }));
    let releaseChunk;
    const chunkHeld = new Promise((r) => { releaseChunk = r; });
    await page.route("**/assets/TableView-*.{js,css}", async (route) => {
      if (delay > 300) await chunkHeld;
      else await sleep(delay);
      await route.continue();
    });
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Hoje" }).waitFor();
    // Quadro para a tabela ter conteúdo.
    await page.getByRole("button", { name: "+ Novo quadro" }).click();
    await page.getByLabel("Nome do quadro").fill("Trabalho");
    await page.getByRole("button", { name: "Criar quadro" }).click();
    await page.waitForTimeout(200);
    const before = await page.evaluate(() =>
      document.querySelector(".content")?.getBoundingClientRect().height ?? 0);
    await page.locator(".sidenav").getByRole("button", { name: "Tabela" }).click();
    const samples = [];
    for (let i = 0; i < 14; i++) {
      samples.push(await page.evaluate(() => {
        const c = document.querySelector(".content");
        const fb = document.querySelector(".view-loading");
        return {
          h: Math.round(c?.getBoundingClientRect().height ?? 0),
          fallbackVisible: fb ? Number(getComputedStyle(fb).opacity) > 0.05 : false,
          hasTable: Boolean(document.querySelector(".table-view")),
        };
      }));
      await page.waitForTimeout(100);
    }
    if (delay > 300) {
      releaseChunk();
      await page.locator(".table-view").waitFor({ timeout: 5000 }).catch(() => {});
      samples.push(await page.evaluate(() => ({
        h: Math.round(document.querySelector(".content")?.getBoundingClientRect().height ?? 0),
        fallbackVisible: false,
        hasTable: Boolean(document.querySelector(".table-view")),
      })));
    }
    console.log(`  chunk ${delay}ms amostras:`, JSON.stringify(samples));
    const sawFallback = samples.some((s) => s.fallbackVisible);
    if (delay <= 300) {
      check(`chunk rápido (${delay}ms): fallback nunca aparece`, !sawFallback);
    } else {
      // startTransition mantém a visão anterior estável até o chunk
      // chegar: nem tela vazia, nem esqueleto piscando.
      check(`chunk lento (${delay}ms): visão anterior estável, sem fallback`, !sawFallback);
    }
    const minH = Math.min(...samples.map((s) => s.h));
    check(`chunk ${delay}ms: conteúdo não colapsa`, minH >= Math.min(before, 120),
      `altura antes=${Math.round(before)} mínima=${minH}`);
    check(`chunk ${delay}ms: tabela chega`, samples.some((s) => s.hasTable));
    await ctx.close();
  }
} catch (e) {
  check("fluxo sem exceção", false, e.message.split("\n")[0]);
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks OK`);
process.exit(failed.length ? 1 : 0);
