// Auditoria de cores/preenchimento: status, prioridade, quadros e botões,
// claro + dark, parado/hover/foco/pressionado/selecionado.
// Mede cor computada + contraste WCAG e captura prints.
// Uso: subir `npm run dev -- --port 5347 --strictPort` e rodar este script.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:5347";
const OUT = process.env.OUT_DIR ?? process.env.HOME + "/workspace/your_files/all-in-on-prints";
mkdirSync(OUT, { recursive: true });

const results = [];
const errors = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}
const parseRgb = (s) => {
  const m = /rgba?\(([^)]+)\)/.exec(s ?? "");
  if (!m) return null;
  const p = m[1].split(",").map((x) => parseFloat(x));
  return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 };
};
const lum = ({ r, g, b }) => {
  const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
function contrast(fg, bg) {
  const a = parseRgb(fg), b = parseRgb(bg);
  if (!a || !b) return 0;
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};

const browser = await chromium.launch({
  executablePath: process.env.HOME +
    "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell",
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 }, colorScheme: "light",
  locale: "pt-BR", timezoneId: "America/Fortaleza",
});
const page = await context.newPage();
page.setDefaultTimeout(8000);
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));

const iso = (off) => {
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date());
  const d = new Date(`${hoje}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + off);
  return d.toISOString().slice(0, 10);
};
// computed de um locator: fundo, texto, borda, outline, sombra
async function cs(loc, label) {
  const v = await loc.first().evaluate((el) => {
    const s = getComputedStyle(el);
    return { bg: s.backgroundColor, color: s.color, border: s.borderTopColor,
      borderLeft: s.borderLeftColor, outline: `${s.outlineWidth} ${s.outlineStyle} ${s.outlineColor}`,
      shadow: s.boxShadow, opacity: s.opacity };
  });
  console.log(`  [${label}] bg=${v.bg} color=${v.color} contraste=${contrast(v.color, v.bg).toFixed(2)}`);
  return v;
}
function expectFill(name, v, bgHex, minContrast = 4.5) {
  check(`${name}: preenchimento`, v.bg === hexToRgb(bgHex), `bg=${v.bg} esperado=${hexToRgb(bgHex)}`);
  check(`${name}: contraste texto`, contrast(v.color, v.bg) >= minContrast,
    `${contrast(v.color, v.bg).toFixed(2)}:1`);
}

const BOARDS = [["Trabalho", "Azul", "#0073ea"], ["Estudos", "Roxo", "#784bd1"],
  ["Pessoal", "Verde-azulado", "#00a8a8"], ["Casa", "Laranja", "#e85d26"], ["Ideias", "Rosa", "#d81b72"]];
// nome, status, prioridade (todas hoje, quadro Trabalho)
const TASKS = [["Tarefa a fazer alta", "A fazer", "Alta"], ["Tarefa fazendo media", "Fazendo", "Média"],
  ["Tarefa feita baixa", "Feito", "Baixa"], ["Tarefa arquivo sem", "Arquivo", null]];

async function createBoard(name, colorLabel) {
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill(name);
  await page.getByLabel(colorLabel, { exact: true }).check();
  await page.getByRole("button", { name: "Criar quadro" }).click();
  await page.locator(".boards-list").getByText(name, { exact: true }).waitFor();
}
async function createTask(name, board) {
  await page.getByRole("button", { name: "Nova tarefa" }).click();
  await page.locator(".sheet").getByLabel("Nome").fill(name);
  await page.locator(".sheet").getByLabel("Quadro").selectOption({ label: board });
  await page.locator(".sheet").getByLabel("Prazo").fill(iso(0));
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await page.locator(".sheet").waitFor({ state: "detached" });
}
async function goView(label) {
  await page.locator(".sidenav").getByRole("button", { name: label }).click();
  await page.waitForTimeout(450);
}
async function selectBoard(name) {
  await page.locator(".boards-row__main", { hasText: name }).click();
  await page.waitForTimeout(250);
}

try {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Hoje" }).waitFor();
  for (const [n, c] of BOARDS) await createBoard(n, c);
  for (const [n] of TASKS) await createTask(n, "Trabalho");
  for (const b of ["Estudos", "Pessoal", "Casa", "Ideias"]) await createTask(`Tarefa ${b}`, b);

  // Status/prioridade pelo inspetor (kanban do Trabalho)
  await selectBoard("Trabalho"); await goView("Kanban");
  for (const [name, status, prio] of TASKS) {
    await page.locator(".kanban-card-open", { hasText: name }).click();
    const insp = page.locator(".task-inspector"); await insp.waitFor();
    if (status !== "A fazer") await insp.getByLabel("Status").selectOption(status);
    if (prio) await insp.getByLabel("Prioridade").selectOption(prio);
    await page.waitForTimeout(150);
    // preenchimento do select de status dentro do inspetor
    const sv = await cs(insp.locator(".task-inspector-status"), `inspetor status ${status}`);
    expectFill(`inspetor status ${status}`, sv,
      { "A fazer": "#c4c4c4", Fazendo: "#fdab3d", Feito: "#00c875", Arquivo: "#676879" }[status]);
    if (prio) {
      const pv = await cs(insp.getByLabel("Prioridade"), `inspetor prioridade ${prio}`);
      check(`inspetor prioridade ${prio}: tem preenchimento próprio`,
        pv.bg !== "rgb(255, 255, 255)" && pv.bg !== "rgba(0, 0, 0, 0)", `bg=${pv.bg}`);
    }
    await insp.getByRole("button", { name: "Fechar detalhes" }).click();
    await insp.waitFor({ state: "detached" });
  }

  for (const theme of ["light", "dark"]) {
    if (theme === "dark") {
      await page.getByRole("button", { name: /tema|escuro|claro/i }).first().click();
      await page.waitForTimeout(400);
    }
    console.log(`\n=== tema ${theme} ===`);
    const rootTheme = await page.evaluate(() => document.documentElement.dataset.theme);
    check(`tema aplicado ${theme}`, rootTheme === theme, `data-theme=${rootTheme}`);

    // Sidebar: navegação selecionada, hover da não selecionada, quadros
    await goView("Hoje");
    const navOn = await cs(page.locator(".sidenav button.on"), `${theme} nav selecionada`);
    expectFill(`${theme} nav selecionada`, navOn, "#0073ea");
    const navOff = page.locator(".sidenav button:not(.on)").first();
    await navOff.hover(); await page.waitForTimeout(250);
    const navHover = await cs(navOff, `${theme} nav hover`);
    check(`${theme} nav hover: fundo aparece`, navHover.bg === "rgb(38, 38, 38)", navHover.bg);
    await navOn; // selecionada sob hover não perde o azul
    await page.locator(".sidenav button.on").hover(); await page.waitForTimeout(250);
    const navOnHover = await cs(page.locator(".sidenav button.on"), `${theme} nav selecionada+hover`);
    check(`${theme} nav selecionada+hover: mantém azul`, navOnHover.bg === hexToRgb("#0073ea"), navOnHover.bg);

    // Pontos dos quadros (5 cores) + linha selecionada parada e em hover
    for (const [name, , hex] of BOARDS) {
      const dot = page.locator(".boards-row", { hasText: name }).locator(".boards-row__dot, [class*=dot]").first();
      const dv = await cs(dot, `${theme} ponto ${name}`);
      check(`${theme} ponto quadro ${name}`, dv.bg === hexToRgb(hex), dv.bg);
    }
    await selectBoard("Trabalho");
    await page.mouse.move(900, 500); await page.waitForTimeout(300);
    const selRow = page.locator(".boards-row--selected");
    const sel = await cs(selRow, `${theme} quadro selecionado`);
    check(`${theme} quadro selecionado: fundo distinto da sidebar`,
      sel.bg !== "rgba(0, 0, 0, 0)" && contrast(sel.color, sel.bg) >= 4.5,
      `bg=${sel.bg} contraste=${contrast(sel.color, sel.bg).toFixed(2)}`);
    await selRow.hover(); await page.waitForTimeout(250);
    const selHover = await cs(selRow, `${theme} quadro selecionado+hover`);
    check(`${theme} quadro selecionado+hover: mantém seleção`, selHover.bg === sel.bg,
      `parado=${sel.bg} hover=${selHover.bg}`);

    // Hoje: slabs de status, pílulas de prioridade, faixa do quadro, bateria
    await goView("Hoje");
    const slabs = page.locator(".today .ui-status-slab");
    const slabTexts = await slabs.allTextContents();
    for (let i = 0; i < slabTexts.length; i++) {
      const v = await cs(slabs.nth(i), `${theme} hoje slab ${slabTexts[i]}`);
      const hex = { "A fazer": "#c4c4c4", Fazendo: "#fdab3d", Feito: "#00c875" }[slabTexts[i].trim()];
      if (hex) expectFill(`${theme} hoje status ${slabTexts[i].trim()}`, v, hex);
    }
    for (const cls of ["alta", "media"]) {
      const pill = page.locator(`.today-prio--${cls}`).first();
      if (await pill.count()) {
        const v = await cs(pill, `${theme} hoje prio ${cls}`);
        check(`${theme} hoje prioridade ${cls}: contraste`, contrast(v.color, v.bg) >= 4.5,
          `${contrast(v.color, v.bg).toFixed(2)}:1 bg=${v.bg}`);
      }
    }
    const stripe = await page.locator(".today-task").first().evaluate((el) => getComputedStyle(el).borderLeftColor);
    check(`${theme} hoje faixa do quadro presente`, stripe !== "rgba(0, 0, 0, 0)", stripe);

    // Tabela: status/prioridade células cheias, parado e com hover na linha
    await selectBoard("Trabalho"); await goView("Tabela");
    const statusHex = { "A fazer": "#c4c4c4", Fazendo: "#fdab3d", Feito: "#00c875" };
    for (const [label, hex] of Object.entries(statusHex)) {
      const selEl = page.locator(`.table-view__status`).filter({ has: page.locator(`option[value="${label}"]:checked`) }).first();
      const v = await cs(selEl, `${theme} tabela status ${label}`);
      expectFill(`${theme} tabela status ${label}`, v, hex);
      await selEl.hover(); await page.waitForTimeout(250);
      const hv = await cs(selEl, `${theme} tabela status ${label} hover linha`);
      check(`${theme} tabela status ${label} hover: cor não some`, hv.bg === v.bg, `parado=${v.bg} hover=${hv.bg}`);
    }
    const arch = page.locator(".table-view__status.is-archived").first();
    if (await arch.count()) {
      const v = await cs(arch, `${theme} tabela status Arquivo`);
      check(`${theme} tabela Arquivo: contraste`, contrast(v.color, v.bg) >= 4.5,
        `${contrast(v.color, v.bg).toFixed(2)}:1 bg=${v.bg} color=${v.color}`);
    }
    for (const [cls, hex] of [["is-high", "#b4233f"], ["is-medium", "#fdab3d"], ["is-low", "#00c875"]]) {
      const el = page.locator(`.table-view__priority.${cls}`).first();
      if (!(await el.count())) continue;
      const v = await cs(el, `${theme} tabela prioridade ${cls}`);
      expectFill(`${theme} tabela prioridade ${cls}`, v, hex);
      await el.hover(); await page.waitForTimeout(250);
      const hv = await cs(el, `${theme} tabela prioridade ${cls} hover`);
      check(`${theme} tabela prioridade ${cls} hover: cor não some`, hv.bg === v.bg, hv.bg);
    }
    await page.screenshot({ path: `${OUT}/cores-${theme}-tabela.png` });

    // Kanban: topo/dot das colunas, faixa do cartão, pílulas
    await goView("Kanban");
    const cols = page.locator(".kanban-col");
    const colHex = ["#c4c4c4", "#fdab3d", "#00c875", "#676879"];
    for (let i = 0; i < 4; i++) {
      const top = await cols.nth(i).evaluate((el) => getComputedStyle(el).borderTopColor);
      check(`${theme} kanban coluna ${i} topo`, top === hexToRgb(colHex[i]), top);
      const dotBg = await cols.nth(i).locator(".kanban-dot").evaluate((el) => getComputedStyle(el).backgroundColor);
      check(`${theme} kanban coluna ${i} ponto`, dotBg === hexToRgb(colHex[i]), dotBg);
    }
    for (const cls of ["alta", "media", "baixa"]) {
      const pill = page.locator(`.kanban-prio--${cls}`).first();
      if (!(await pill.count())) continue;
      const v = await cs(pill, `${theme} kanban prio ${cls}`);
      check(`${theme} kanban prioridade ${cls}: contraste`, contrast(v.color, v.bg) >= 4.5,
        `${contrast(v.color, v.bg).toFixed(2)}:1`);
    }

    // Calendário: modo selecionado, eventos por cor de quadro
    await goView("Calendário");
    await page.getByRole("button", { name: "Mês", exact: true }).click();
    await page.waitForTimeout(400);
    const mode = await cs(page.locator(".calendar-modes button.is-active"), `${theme} calendário modo ativo`);
    check(`${theme} calendário modo ativo: fundo+contraste`,
      mode.bg !== "rgba(0, 0, 0, 0)" && contrast(mode.color, mode.bg) >= 4.5,
      `bg=${mode.bg} contraste=${contrast(mode.color, mode.bg).toFixed(2)}`);
    await page.getByRole("button", { name: "Dia", exact: true }).click();
    await page.waitForTimeout(400);
    const events = page.locator(".calendar-event");
    const seen = new Set();
    for (let i = 0; i < await events.count(); i++) {
      const v = await events.nth(i).evaluate((el) => {
        const s = getComputedStyle(el); return { bg: s.backgroundColor, color: s.color, text: el.textContent };
      });
      if (seen.has(v.bg)) continue; seen.add(v.bg);
      console.log(`  [${theme} evento] bg=${v.bg} color=${v.color} contraste=${contrast(v.color, v.bg).toFixed(2)}`);
      check(`${theme} calendário evento ${v.bg}: contraste`, contrast(v.color, v.bg) >= 4.5,
        `${contrast(v.color, v.bg).toFixed(2)}:1`);
    }
    check(`${theme} calendário: cores de quadro presentes`, seen.size >= 3, `${seen.size} cores`);

    // Botões: primário parado/hover/pressionado, ícone, busca foco
    const primary = page.getByRole("button", { name: "Nova tarefa" });
    const p0 = await cs(primary, `${theme} botão primário`);
    expectFill(`${theme} botão primário`, p0, "#0073ea");
    await primary.hover(); await page.waitForTimeout(250);
    const pH = await cs(primary, `${theme} botão primário hover`);
    check(`${theme} primário hover escurece/clareia e mantém contraste`,
      pH.bg !== p0.bg && contrast(pH.color, pH.bg) >= 4.5, `${p0.bg} -> ${pH.bg} ${contrast(pH.color, pH.bg).toFixed(2)}:1`);
    const box = await primary.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down(); await page.waitForTimeout(200);
    const pA = await cs(primary, `${theme} botão primário pressionado`);
    check(`${theme} primário pressionado: fundo muda, contraste ok`,
      pA.bg !== pH.bg && contrast(pA.color, pA.bg) >= 4.5, `${pH.bg} -> ${pA.bg}`);
    await page.mouse.move(640, 500); await page.mouse.up();
    await page.locator(".sheet").waitFor({ state: "detached" }).catch(() => {});

    const icon = page.locator(".iconbtn:visible").first();
    const i0 = await cs(icon, `${theme} botão ícone`);
    await icon.hover(); await page.waitForTimeout(250);
    const iH = await cs(icon, `${theme} botão ícone hover`);
    check(`${theme} botão ícone hover: fundo responde`, iH.bg !== i0.bg, `${i0.bg} -> ${iH.bg}`);

    // Foco visível por teclado num item da navegação e na busca
    await page.locator(".sidenav button").first().focus();
    await page.keyboard.press("Tab"); await page.waitForTimeout(150);
    const foc = await page.evaluate(() => {
      const s = getComputedStyle(document.activeElement);
      return { outline: `${s.outlineWidth} ${s.outlineStyle} ${s.outlineColor}`, tag: document.activeElement.textContent };
    });
    check(`${theme} foco teclado visível`, foc.outline.startsWith("3px solid"), foc.outline);

    // Folha: botão primário desabilitado (sem nome) e secundário
    await page.getByRole("button", { name: "Nova tarefa" }).click();
    await page.locator(".sheet").waitFor();
    const create = page.getByRole("button", { name: "Criar tarefa" });
    const dis = await cs(create, `${theme} criar desabilitado`);
    check(`${theme} botão desabilitado: preenchimento esmaecido mas presente`,
      dis.bg === hexToRgb("#0073ea") && Number(dis.opacity) < 1, `bg=${dis.bg} opacity=${dis.opacity}`);
    await page.locator(".sheet").getByLabel("Nome").fill("Temp");
    await page.waitForTimeout(200);
    const en = await cs(create, `${theme} criar habilitado`);
    check(`${theme} botão habilitado volta ao azul cheio`, en.bg === hexToRgb("#0073ea") && Number(en.opacity) === 1, en.bg);
    await page.keyboard.press("Escape"); await page.waitForTimeout(350);

    // Inspetor: excluir (ghost perigo) hover + confirmação danger cheio
    await goView("Kanban");
    await page.locator(".kanban-card-open", { hasText: "Tarefa a fazer alta" }).click();
    const insp = page.locator(".task-inspector"); await insp.waitFor();
    const del = insp.getByRole("button", { name: /Excluir tarefa/ });
    const d0 = await cs(del, `${theme} excluir discreto`);
    check(`${theme} excluir discreto: texto perigo legível`, contrast(d0.color, d0.bg === "rgba(0, 0, 0, 0)" ?
      (theme === "dark" ? "rgb(28, 28, 28)" : "rgb(255, 255, 255)") : d0.bg) >= 4.5, d0.color);
    await del.hover(); await page.waitForTimeout(250);
    const dH = await cs(del, `${theme} excluir hover`);
    check(`${theme} excluir hover: fundo perigo suave`, dH.bg !== "rgba(0, 0, 0, 0)", dH.bg);
    await del.click(); await page.waitForTimeout(300);
    const confirmBtn = insp.locator(".task-inspector-confirm .ui-button--danger");
    const cf = await cs(confirmBtn, `${theme} confirmar exclusão danger`);
    check(`${theme} botão danger: contraste`, contrast(cf.color, cf.bg) >= 4.5,
      `${contrast(cf.color, cf.bg).toFixed(2)}:1 bg=${cf.bg}`);
    await confirmBtn.hover(); await page.waitForTimeout(250);
    const cfH = await cs(confirmBtn, `${theme} danger hover`);
    check(`${theme} danger hover: contraste`, contrast(cfH.color, cfH.bg) >= 4.5,
      `${contrast(cfH.color, cfH.bg).toFixed(2)}:1 bg=${cfH.bg}`);
    await insp.getByRole("button", { name: "Cancelar" }).click();
    await insp.getByRole("button", { name: "Fechar detalhes" }).click();
    await insp.waitFor({ state: "detached" }).catch(() => {});
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/cores-${theme}-kanban.png` });
  }

  // Swatches do novo quadro: selecionado tem anel, foco tem anel
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.waitForTimeout(300);
  await page.getByLabel("Rosa", { exact: true }).check();
  const sw = await page.evaluate(() => {
    const input = [...document.querySelectorAll(".boards-swatch input")].find((i) => i.checked);
    const dot = input?.nextElementSibling;
    const s = getComputedStyle(dot);
    return { bg: s.backgroundColor, shadow: s.boxShadow };
  });
  check("swatch selecionado: cor + anel", sw.bg === hexToRgb("#d81b72") && sw.shadow !== "none",
    `bg=${sw.bg} shadow=${sw.shadow}`);
  await page.screenshot({ path: `${OUT}/cores-dark-novo-quadro.png` });
  await page.keyboard.press("Escape");

  check("zero erros de console/página", errors.length === 0, errors.slice(0, 3).join(" | "));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks OK`);
if (failed.length) { console.log("FALHAS:", failed.map((f) => f.name).join("; ")); process.exit(1); }
console.log("CORES_OK");
