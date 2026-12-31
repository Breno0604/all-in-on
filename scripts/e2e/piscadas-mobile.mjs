// Piscadas mobile 390px: CLS, quadros em branco, saltos de barra/topo e
// abertura/fechamento de gaveta, folha e inspetor. Contra `vite dev`.
import { chromium } from "playwright-core";
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5331";
const results = [];
const check = (n, ok, d = "") => { results.push(Boolean(ok)); console.log(`${ok ? "OK  " : "FAIL"} ${n}${d ? " — " + d : ""}`); };
const iso = (o) => { const d = new Date(); d.setDate(d.getDate() + o);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const browser = await chromium.launch({ executablePath: process.env.HOME +
  "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell" });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  locale: "pt-BR", timezoneId: "America/Fortaleza" });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(e.message));

// Gravador: CLS + amostra por quadro (rAF) das caixas que não podem saltar.
await page.addInitScript(() => {
  window.__cls = 0; window.__clsRaw = 0; window.__frames = []; window.__rec = false;
  new PerformanceObserver((l) => { for (const e of l.getEntries()) {
    window.__clsRaw += e.value; if (!e.hadRecentInput) window.__cls += e.value; } })
    .observe({ type: "layout-shift", buffered: true });
  const rect = (s) => { const el = document.querySelector(s); if (!el) return null;
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    return { x: r.x, y: r.y, w: r.width, h: r.height, op: Number(cs.opacity),
      vis: cs.visibility, tf: cs.transform }; };
  const tick = (t) => { if (window.__rec) { const c = document.querySelector(".content");
      window.__frames.push({ t, bb: rect(".bottombar"), tb: rect(".topbar"),
        sb: rect(".sidebar"), sh: rect(".sheet"), ins: rect(".task-inspector"),
        scr: rect(".scrim"), cOp: c ? Number(getComputedStyle(c).opacity) : -1,
        cLen: c ? c.innerText.trim().length : 0,
        docW: document.documentElement.scrollWidth, sy: scrollY }); }
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
const measure = async (label, action, wait = 700) => {
  await page.evaluate(() => { window.__cls = 0; window.__clsRaw = 0; window.__frames = []; window.__rec = true; });
  await action(); await page.waitForTimeout(wait);
  const d = await page.evaluate(() => { window.__rec = false;
    return { cls: window.__cls, clsRaw: window.__clsRaw, frames: window.__frames }; });
  const f = d.frames;
  const jump = (k) => { let m = 0; for (let i = 1; i < f.length; i++)
    if (f[i][k] && f[i - 1][k]) m = Math.max(m, Math.abs(f[i][k].x - f[i - 1][k].x), Math.abs(f[i][k].y - f[i - 1][k].y)); return m; };
  const blank = f.filter((x) => x.cOp >= 0 && x.cOp < 0.5).length;
  const empty = f.filter((x) => x.cLen === 0).length;
  let gap = 0; for (let i = 1; i < f.length; i++) gap = Math.max(gap, f[i].t - f[i - 1].t);
  const docWs = [...new Set(f.map((x) => x.docW))];
  console.log(`  [${label}] quadros=${f.length} CLS=${d.cls.toFixed(4)} bruto=${d.clsRaw.toFixed(4)} ` +
    `branco=${blank} vazio=${empty} saltoBase=${jump("bb").toFixed(1)} saltoTopo=${jump("tb").toFixed(1)} ` +
    `maiorQuadro=${gap.toFixed(0)}ms larguras=${docWs.join("/")}`);
  return { ...d, blank, empty, gap, jumpBb: jump("bb"), jumpTb: jump("tb"), docWs };
};
const steady = (label, m) => {
  check(`${label}: CLS < 0,01`, m.cls < 0.01, `CLS=${m.cls.toFixed(4)}`);
  check(`${label}: sem quadro em branco/vazio`, m.blank === 0 && m.empty === 0, `branco=${m.blank} vazio=${m.empty}`);
  check(`${label}: barra inferior e topo parados`, m.jumpBb <= 1 && m.jumpTb <= 1,
    `base=${m.jumpBb.toFixed(1)} topo=${m.jumpTb.toFixed(1)}`);
  check(`${label}: largura do documento estável`, m.docWs.length === 1, m.docWs.join("/"));
};
// Painel que some de repente: último quadro presente ainda longe da borda/opaco.
const abruptClose = (frames, k, edge) => { const present = frames.filter((x) => x[k]);
  if (!present.length) return "nunca apareceu";
  const last = present[present.length - 1][k];
  const dist = edge === "left" ? last.x + last.w : edge === "right" ? 390 - last.x : 844 - (last.y + last.h);
  return dist > 60 && last.op > 0.5 ? `sumiu a ${Math.round(dist)}px da borda, opacidade ${last.op}` : null; };

try {
  const load = await measure("carga inicial", async () => {
    await page.goto(BASE, { waitUntil: "networkidle" }); }, 900);
  check("carga: CLS < 0,05", load.cls < 0.05, `CLS=${load.cls.toFixed(4)} bruto=${load.clsRaw.toFixed(4)}`);

  // Semeia quadro + tarefas (fora da medição)
  await page.getByRole("button", { name: "Abrir menu" }).click(); await page.waitForTimeout(400);
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill("Trabalho");
  await page.getByRole("button", { name: "Criar quadro" }).click(); await page.waitForTimeout(300);
  await page.keyboard.press("Escape"); await page.waitForTimeout(400);
  for (const [nome, prazo] of [["Revisar ordens de serviço", iso(0)], ["Tarefa atrasada", iso(-1)], ["Planejar semana", iso(2)]]) {
    await page.getByRole("button", { name: "Nova tarefa" }).click(); await page.waitForTimeout(350);
    await page.locator(".sheet label").filter({ hasText: "Nome" }).locator("input").fill(nome);
    await page.locator(".sheet label").filter({ hasText: "Prazo" }).locator("input").fill(prazo);
    await page.getByRole("button", { name: "Criar tarefa" }).click(); await page.waitForTimeout(350);
  }

  // Barra inferior: 2 ciclos pelas 5 visões (1º carrega chunks, 2º em cache)
  for (const ciclo of [1, 2]) for (const v of ["Tabela", "Kanban", "Calendário", "Painel", "Hoje"]) {
    const m = await measure(`ciclo${ciclo} -> ${v}`, async () =>
      page.locator(".bottombar").getByRole("button", { name: v }).click());
    steady(`ciclo${ciclo} ${v}`, m);
  }

  // Gaveta abre/fecha
  let m = await measure("gaveta abre", async () => page.getByRole("button", { name: "Abrir menu" }).click());
  check("gaveta abre: scrim sem salto de largura", m.docWs.length === 1, m.docWs.join("/"));
  const sbOpen = m.frames.filter((x) => x.sb); const sbJump = Math.max(...sbOpen.slice(1).map((x, i) => Math.abs(x.sb.x - sbOpen[i].sb.x) * 16.7 / Math.max(1, x.t - sbOpen[i].t)));
  check("gaveta abre: movimento contínuo (passo <= 60px/quadro)", sbJump <= 60, `passo=${sbJump.toFixed(1)}`);
  m = await measure("gaveta fecha (Esc)", async () => page.keyboard.press("Escape"));
  check("gaveta fecha: sem sumir de repente", !abruptClose(m.frames, "sb", "left"), abruptClose(m.frames, "sb", "left") ?? "");

  // Folha abre/fecha pelo fundo e criando
  m = await measure("folha abre", async () => page.getByRole("button", { name: "Nova tarefa" }).click());
  check("folha abre: barra/topo parados", m.jumpBb <= 1 && m.jumpTb <= 1);
  m = await measure("folha fecha (fundo)", async () =>
    page.locator(".modal .scrim").click({ position: { x: 10, y: 10 } }));
  check("folha fecha: sem sumir de repente", !abruptClose(m.frames, "sh", "bottom"), abruptClose(m.frames, "sh", "bottom") ?? "");

    // Inspetor abre/fecha
  m = await measure("inspetor abre", async () =>
    page.getByRole("button", { name: /Abrir detalhes de Tarefa atrasada/ }).first().click());
  check("inspetor abre: barra/topo parados", m.jumpBb <= 1 && m.jumpTb <= 1,
    `base=${m.jumpBb.toFixed(1)} topo=${m.jumpTb.toFixed(1)} larguras=${m.docWs.join("/")}`);
  m = await measure("inspetor fecha (Esc)", async () => page.keyboard.press("Escape"));
  const insLast = m.frames.filter((x) => x.ins).pop()?.ins;
  check("inspetor fecha: sem sumir de repente", !insLast || insLast.x > 24 || insLast.op <= 0.75,
    insLast ? `último x=${Math.round(insLast.x)} op=${insLast.op}` : "");

  // Tema claro<->dark e busca (conteúdo muda, casca não pode saltar)
  m = await measure("tema dark", async () => page.getByRole("button", { name: "Modo escuro" }).click());
  check("tema: barra/topo parados", m.jumpBb <= 1 && m.jumpTb <= 1);
  await page.getByRole("button", { name: "Modo escuro" }).click(); await page.waitForTimeout(400);
  m = await measure("busca filtra", async () => page.getByPlaceholder("Buscar").fill("revisar"));
  check("busca: CLS < 0,01 e casca parada", m.cls < 0.01 && m.jumpBb <= 1, `CLS=${m.cls.toFixed(4)}`);
  await page.getByPlaceholder("Buscar").fill(""); await page.waitForTimeout(300);

  // Rolagem: barra inferior fixa não pode tremer
  m = await measure("rolagem", async () => page.evaluate(() => scrollTo(0, 600)), 500);
  check("rolagem: barra inferior parada", m.jumpBb <= 1, `salto=${m.jumpBb.toFixed(1)}`);
  check("zero erros de console/página", errors.length === 0, errors.join(" | "));
} finally { await browser.close(); }
const ok = results.filter(Boolean).length;
console.log(`\nPISCADAS_MOBILE ${ok}/${results.length}`);
process.exit(ok === results.length ? 0 : 1);
