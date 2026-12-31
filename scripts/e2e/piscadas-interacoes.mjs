import { chromium } from "playwright-core";

// Piscadas/deslocamentos bruscos nas interações do dia a dia:
// concluir tarefa, mover kanban, editar tabela, buscar digitando,
// navegar calendário e trocar de visão.
// Mede frame a frame (rAF): posição dos vizinhos, opacidade do conteúdo,
// sumiços de 1 frame e layout-shift (CLS) do navegador.
// Requer dev server: npm run dev -- --port 5331 --strictPort
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5331";

const iso = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const HOJE = iso(0);

const browser = await chromium.launch({
  executablePath:
    process.env.HOME +
    "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell",
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(8000);

const sheet = page.locator(".sheet");
async function createBoard(name) {
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill(name);
  await page.getByRole("button", { name: "Criar quadro" }).click();
  await page.locator(".boards-list").getByText(name, { exact: true }).waitFor();
}
async function createTask(name, due = HOJE) {
  await page.getByRole("button", { name: "Nova tarefa" }).click();
  await sheet.getByLabel("Nome").fill(name);
  await sheet.getByLabel("Prazo").fill(due);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await sheet.waitFor({ state: "detached" });
}

// Instrumentação: layout-shift + amostrador rAF dos [data-probe]
await page.goto(BASE, { waitUntil: "networkidle" });
await page.evaluate(() => {
  window.__shifts = [];
  new PerformanceObserver((list) => {
    for (const e of list.getEntries())
      window.__shifts.push({
        value: e.value,
        recent: e.hadRecentInput,
        sources: (e.sources ?? []).map((s) =>
          s.node ? `${s.node.nodeName}.${s.node.className}`.slice(0, 60) : "?",
        ),
      });
  }).observe({ type: "layout-shift", buffered: true });
  window.__frames = [];
  window.__sampling = false;
  window.__startSampling = () => {
    window.__frames = [];
    window.__shifts = [];
    window.__sampling = true;
    const tick = (t) => {
      if (!window.__sampling) return;
      const probes = {};
      for (const el of document.querySelectorAll("[data-probe]")) {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        probes[el.dataset.probe] = {
          top: Math.round(r.top * 10) / 10,
          left: Math.round(r.left * 10) / 10,
          h: Math.round(r.height * 10) / 10,
          op: Number(cs.opacity),
          vis: cs.visibility,
        };
      }
      const content = document.querySelector(".content");
      window.__frames.push({
        t: Math.round(t),
        probes,
        contentOp: content ? Number(getComputedStyle(content).opacity) : null,
        docH: document.documentElement.scrollHeight,
        scrollY: Math.round(window.scrollY),
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  window.__stopSampling = () => {
    window.__sampling = false;
    return { frames: window.__frames, shifts: window.__shifts };
  };
});

async function probe(selector, name, index = 0) {
  await page.evaluate(
    ([sel, n, i]) => {
      const el = document.querySelectorAll(sel)[i];
      if (el) el.dataset.probe = n;
    },
    [selector, name, index],
  );
}
async function clearProbes() {
  await page.evaluate(() =>
    document.querySelectorAll("[data-probe]").forEach((el) => delete el.dataset.probe),
  );
}

const report = [];
async function measure(name, action, settleMs = 900) {
  await page.evaluate(() => window.__startSampling());
  await page.waitForTimeout(120); // linha de base estável
  await action();
  await page.waitForTimeout(settleMs);
  const { frames, shifts } = await page.evaluate(() => window.__stopSampling());
  const names = new Set(frames.flatMap((f) => Object.keys(f.probes)));
  const probes = {};
  for (const n of names) {
    let maxJump = 0, maxJumpLeft = 0, missing = 0, minOp = 1, totalMove = 0;
    let prev = null, first = null, last = null;
    for (const f of frames) {
      const p = f.probes[n];
      if (!p) { missing++; prev = null; continue; }
      if (!first) first = p;
      last = p;
      minOp = Math.min(minOp, p.op);
      if (prev) {
        maxJump = Math.max(maxJump, Math.abs(p.top - prev.top));
        maxJumpLeft = Math.max(maxJumpLeft, Math.abs(p.left - prev.left));
      }
      prev = p;
    }
    if (first && last) totalMove = Math.round((last.top - first.top) * 10) / 10;
    const hs = frames.map((f) => f.probes[n]?.h).filter((h) => h !== undefined);
    probes[n] = {
      maxJump, maxJumpLeft, missing, minOp, totalMove,
      hRange: hs.length ? [Math.min(...hs), Math.max(...hs)] : null,
    };
  }
  const cls = shifts.filter((s) => !s.recent).reduce((a, s) => a + s.value, 0);
  const clsAll = shifts.reduce((a, s) => a + s.value, 0);
  const minContentOp = Math.min(...frames.map((f) => f.contentOp ?? 1));
  const docHs = [...new Set(frames.map((f) => f.docH))];
  const entry = {
    name,
    frames: frames.length,
    cls: Math.round(cls * 10000) / 10000,
    clsAll: Math.round(clsAll * 10000) / 10000,
    minContentOp,
    docH: docHs,
    shiftSources: [...new Set(shifts.flatMap((s) => s.sources ?? []))].slice(0, 6),
    probes,
  };
  report.push(entry);
  console.log(JSON.stringify(entry));
  await clearProbes();
  return entry;
}

// Semeia: 1 quadro, 8 tarefas de hoje
await createBoard("Trabalho");
for (const n of ["Alfa", "Bravo", "Charlie", "Delta", "Eco", "Foxtrot", "Golf", "Hotel"])
  await createTask(`Tarefa ${n}`);
await page.waitForTimeout(400);

// 1) Concluir a primeira tarefa em Hoje — vizinhos abaixo
await probe(".today-list > li", "vizinha1", 1);
await probe(".today-list > li", "vizinha2", 2);
await probe(".today-list > li", "vizinha3", 3);
await probe(".today-group-head", "cabecalho", 0);
await measure("concluir tarefa (Hoje)", async () => {
  await page.getByRole("button", { name: /Marcar .Tarefa Alfa. como concluída/ }).click();
});

// 2) Trocar de visão Hoje -> Tabela -> Kanban -> Calendário -> Painel -> Hoje
for (const view of ["Tabela", "Kanban", "Calendário", "Painel", "Hoje"]) {
  await measure(`trocar visão -> ${view}`, async () => {
    await page.getByRole("button", { name: view, exact: true }).first().click();
  }, 700);
}

// 3) Kanban: mover cartão pelo seletor (vizinhos da coluna de origem)
await page.getByRole("button", { name: "Kanban", exact: true }).first().click();
await page.waitForTimeout(500);
await probe(".kanban-cards > article", "cartao-vizinho1", 1);
await probe(".kanban-cards > article", "cartao-vizinho2", 2);
await measure("hover cartão kanban (revela seletor)", async () => {
  await page.locator(".kanban-cards > article").first().hover();
});
await probe(".kanban-cards > article", "cartao-vizinho1", 1);
await probe(".kanban-cards > article", "cartao-vizinho2", 2);
await measure("mover cartão kanban (seletor)", async () => {
  const first = page.locator(".kanban-cards > article").first();
  await first.hover();
  await first.locator("select").selectOption({ label: "Fazendo" });
});

// 4) Tabela: coluna personalizada + editar célula (linha abaixo)
await page.getByRole("button", { name: "Tabela", exact: true }).first().click();
await page.waitForTimeout(500);
await page.getByRole("button", { name: "Adicionar coluna" }).click();
await page.getByLabel("Nome da coluna").fill("Etapa");
await page.locator(".table-view__new-column select").selectOption({ label: "Texto" });
await page.getByRole("button", { name: "Criar coluna" }).click();
await page.waitForTimeout(400);
await probe("tbody tr", "linha-abaixo", 2);
await probe("tbody tr", "linha-editada", 1);
await measure("editar célula tabela", async () => {
  const tds = page.locator("tbody tr").nth(1).locator("td");
  const cell = tds.nth((await tds.count()) - 2); // última é espaçador aria-hidden
  await cell.locator("button").first().click();
  const input = page.locator("tbody tr").nth(1).locator("input").last();
  await input.fill("Andando agora");
  await input.press("Enter");
});

// 5) Busca digitando letra a letra
await page.getByRole("button", { name: "Hoje", exact: true }).first().click();
await page.waitForTimeout(500);
await probe(".today-group-head", "cabecalho-busca", 0);
await measure("buscar digitando", async () => {
  const search = page.getByPlaceholder("Buscar");
  await search.click();
  await search.pressSequentially("Tarefa Bravo", { delay: 70 });
}, 1200);
await page.getByPlaceholder("Buscar").fill("");
await page.waitForTimeout(400);

// 6) Calendário navegar meses (grade 5/6 semanas muda altura)
await page.getByRole("button", { name: "Calendário", exact: true }).first().click();
await page.waitForTimeout(500);
await probe(".calendar", "calendario", 0);
await probe(".calendar-nav", "nav-calendario", 0);
await page.evaluate(() => {
  document.querySelector('[aria-label="Próximo mês"]').dataset.probe = "btn-proximo";
  document.querySelector(".calendar-title, .calendar-nav h2, .calendar h2")?.setAttribute("data-probe", "titulo-mes");
});
await measure("calendário próximo mês x4", async () => {
  for (let i = 0; i < 4; i++) {
    await page.getByRole("button", { name: "Próximo mês" }).click();
    await page.waitForTimeout(260);
  }
}, 700);

console.log("ERROS:", JSON.stringify(errors));
await browser.close();
