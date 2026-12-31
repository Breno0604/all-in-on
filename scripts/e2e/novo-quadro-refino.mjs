// Refino criar novo quadro: prints desktop/mobile + feedback validação/sucesso.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

const DEV = process.env.DEV_URL ?? "http://127.0.0.1:5347";
const OUT = process.env.HOME + "/workspace/your_files/all-in-on-novo-quadro";
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath:
    process.env.HOME +
    "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell",
});
const errors = [];
const checks = {};
const assert = (name, cond) => { checks[name] = Boolean(cond); };

async function newPage(viewport) {
  const page = await browser.newPage({
    viewport, locale: "pt-BR", timezoneId: "America/Fortaleza", colorScheme: "light",
  });
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(DEV, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Hoje", exact: true }).waitFor();
  return page;
}

// Desktop
const page = await newPage({ width: 1440, height: 900 });
await page.getByRole("button", { name: "+ Novo quadro" }).click();
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(250);
await page.screenshot({ path: `${OUT}/desktop-vazio.png` });

await page.getByLabel("Nome do quadro").fill("Trabalho");
await page.getByLabel("Rosa", { exact: true }).check();
await page.waitForTimeout(200);
await page.screenshot({ path: `${OUT}/desktop-preenchido.png` });
const rosaChecked = await page.getByLabel("Rosa", { exact: true }).isChecked();
assert("corRosaSelecionada", rosaChecked);

await page.getByRole("button", { name: "Criar quadro" }).click();
await page.getByRole("status").filter({ hasText: "criado" }).waitFor();
assert("sucessoCriacao", true);
await page.waitForTimeout(200);
await page.screenshot({ path: `${OUT}/desktop-sucesso.png` });

// Duplicado ao vivo, sem precisar enviar
await page.getByRole("button", { name: "+ Novo quadro" }).click();
await page.getByLabel("Nome do quadro").fill("trabalho");
await page.getByRole("alert").filter({ hasText: "Já existe" }).waitFor();
assert("duplicadoAoVivo", true);
await page.waitForTimeout(200);
await page.screenshot({ path: `${OUT}/desktop-duplicado.png` });
await page.keyboard.press("Escape");
await page.waitForTimeout(200);
assert("escFecha", (await page.getByLabel("Nome do quadro").count()) === 0);

const m = await page.evaluate(() => ({
  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
}));
assert("semOverflowDesktop", m.overflow <= 1);
await page.close();

// Mobile (gaveta)
const mob = await newPage({ width: 390, height: 844 });
await mob.getByRole("button", { name: "Abrir menu" }).click();
await mob.waitForTimeout(350);
await mob.getByRole("button", { name: "+ Novo quadro" }).click();
await mob.getByLabel("Nome do quadro").fill("Estudos");
await mob.getByLabel("Verde-azulado", { exact: true }).check();
await mob.waitForTimeout(250);
await mob.screenshot({ path: `${OUT}/mobile-gaveta.png` });
const mm = await mob.evaluate(() => {
  const form = document.querySelector(".boards-form");
  const r = form.getBoundingClientRect();
  const sw = document.querySelector(".boards-swatch__dot").getBoundingClientRect();
  const submit = document.querySelector(".boards-form__submit").getBoundingClientRect();
  return {
    formLeft: r.left, formRight: r.right, vw: innerWidth,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    swatchH: sw.height, submitH: submit.height,
  };
});
assert("mobileFormDentroTela", mm.formLeft >= 0 && mm.formRight <= mm.vw + 1);
assert("mobileSemOverflow", mm.overflow <= 1);
assert("mobileToque44", mm.swatchH >= 44 && mm.submitH >= 44);
await mob.getByRole("button", { name: "Criar quadro" }).click();
await mob.getByRole("status").filter({ hasText: "criado" }).waitFor();
assert("mobileCriou", true);
await mob.waitForTimeout(200);
await mob.screenshot({ path: `${OUT}/mobile-sucesso.png` });
await mob.close();

console.log(JSON.stringify({ checks, mobile: mm, errors }, null, 2));
await browser.close();
if (!Object.values(checks).every(Boolean) || errors.length) process.exit(1);
console.log("NOVO_QUADRO_REFINO_OK");
