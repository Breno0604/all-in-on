// Regressão: formulário de novo quadro não pode estourar a sidebar
// (campo de nome e cor rosa cortados). Uso: vite dev na 5331 e
// `node scripts/e2e/print-novo-quadro.mjs`.
import { chromium } from "playwright-core";

const DEV = process.env.DEV_URL ?? "http://127.0.0.1:5331";
const OUT =
  process.env.OUT ??
  process.env.HOME + "/workspace/your_files/all-in-on-prints/modal-novo-quadro.png";

const browser = await chromium.launch({
  executablePath:
    process.env.HOME +
    "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell",
});
const page = await browser.newPage({
  viewport: { width: 1280, height: 800 },
  locale: "pt-BR",
  timezoneId: "America/Fortaleza",
  colorScheme: "light",
});
page.setDefaultTimeout(8000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

await page.goto(DEV, { waitUntil: "networkidle" });
await page.getByRole("heading", { name: "Hoje" }).waitFor();
await page.getByRole("button", { name: "+ Novo quadro" }).click();
await page.getByLabel("Nome do quadro").fill("Trabalho");
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);

const m = await page.evaluate(() => {
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, width: r.width };
  };
  const sidebar = document.querySelector(".sidebar");
  const form = document.querySelector(".boards-form");
  const input = document.querySelector(".boards-form__input");
  const dots = [...document.querySelectorAll(".boards-swatch__dot")];
  return {
    sidebar: box(sidebar),
    sidebarScrollW: sidebar.scrollWidth,
    sidebarClientW: sidebar.clientWidth,
    form: box(form),
    input: box(input),
    dots: dots.map(box),
    docOverflow:
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  };
});

const eps = 1;
const inside = (b) =>
  b.left >= m.sidebar.left - eps && b.right <= m.sidebar.right + eps;
const checks = {
  formularioDentroSidebar: inside(m.form),
  campoNomeDentroSidebar: inside(m.input),
  cincoCoresVisiveis: m.dots.length === 5 && m.dots.every(inside),
  corRosaDentroSidebar: inside(m.dots[4]),
  semRolagemHorizontalSidebar: m.sidebarScrollW <= m.sidebarClientW + eps,
  semOverflowDocumento: m.docOverflow <= eps,
  semErrosPagina: errors.length === 0,
};
console.log(JSON.stringify({ medidas: m, checks, errors }, null, 2));

await page.screenshot({ path: OUT });
console.log("print", OUT);
await browser.close();

if (!Object.values(checks).every(Boolean)) process.exit(1);
console.log("NOVO_QUADRO_OK");
