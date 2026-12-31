import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const OUT = process.env.HOME + "/workspace/your_files/all-in-on-configuracoes";
mkdirSync(OUT, { recursive: true });
const URL = "http://127.0.0.1:5427";
const browser = await chromium.launch({
  executablePath:
    process.env.HOME +
    "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell",
});
const errors = [];
async function seed(page) {
  await page.goto(URL, { waitUntil: "networkidle" });
  const mobile = await page.evaluate(() => innerWidth <= 900);
  if (mobile) {
    await page.getByRole("button", { name: "Abrir menu" }).click();
    await page.waitForTimeout(400);
  }
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill("Trabalho");
  await page.getByRole("button", { name: "Criar quadro" }).click();
  await page.waitForTimeout(300);
  if (mobile) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
  }
  await page.getByRole("button", { name: "Nova tarefa", exact: true }).click();
  const sheet = page.locator(".sheet");
  await sheet.getByLabel("Nome").fill("Exportar Base Serviços");
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await sheet.waitFor({ state: "detached" });
}

// Desktop
{
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "pt-BR",
    timezoneId: "America/Fortaleza",
    colorScheme: "light",
  });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  await seed(page);
  await page.locator(".sidenav").getByRole("button", { name: "Configurações" }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/desktop-configuracoes.png` });
  // Salvar nome + tema escuro
  await page.getByLabel("Nome exibido").fill("Breno Barroso");
  await page.getByRole("button", { name: "Escuro", exact: true }).click();
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await page.waitForTimeout(400);
  console.log("desktop salvo:", await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    stored: localStorage.getItem("allinon-theme"),
    sidebarName: document.querySelector(".user b")?.textContent,
    feedback: document.querySelector(".settings-feedback")?.textContent,
  })));
  await page.screenshot({ path: `${OUT}/desktop-configuracoes-escuro.png` });
  // Exportar JSON dispara download
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exportar tudo (JSON)" }).click(),
  ]);
  console.log("download:", download.suggestedFilename());
  // Resetar volta padrão
  await page.getByRole("button", { name: "Resetar" }).click();
  await page.waitForTimeout(300);
  console.log("desktop reset:", await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    sidebarName: document.querySelector(".user b")?.textContent,
    input: document.querySelector("#cfg-nome")?.value,
  })));
  // Atalhos: Alt+1 Hoje, Alt+6 Configurações, Ctrl+K busca
  await page.keyboard.press("Alt+1");
  await page.waitForTimeout(400);
  console.log("alt+1 titulo:", await page.locator(".titlebox h1").textContent());
  await page.keyboard.press("Alt+6");
  await page.waitForTimeout(400);
  console.log("alt+6 titulo:", await page.locator(".titlebox h1").textContent());
  await page.keyboard.press("Control+k");
  console.log("ctrl+k foco busca:", await page.evaluate(
    () => document.activeElement?.getAttribute("placeholder")));
  console.log("desktop overflow:", await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth, iw: innerWidth,
  })));
  await ctx.close();
}

// Mobile
{
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: "pt-BR",
    timezoneId: "America/Fortaleza",
    colorScheme: "light",
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  await seed(page);
  console.log("bottombar itens:", await page.locator(".bottombar button").allTextContents());
  await page.locator(".bottombar").getByRole("button", { name: "Ajustes" }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/mobile-configuracoes.png` });
  console.log("mobile medidas:", await page.evaluate(() => {
    const s = document.querySelector(".settings").getBoundingClientRect();
    const f = document.querySelector(".settings-footer").getBoundingClientRect();
    const b = document.querySelector(".bottombar").getBoundingClientRect();
    return {
      sw: document.documentElement.scrollWidth, iw: innerWidth,
      settings: [Math.round(s.left), Math.round(innerWidth - s.right)],
      footerBottom: Math.round(f.bottom), bottombarTop: Math.round(b.top),
      footerAboveBar: f.bottom <= b.top,
    };
  }));
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/mobile-configuracoes-fim.png` });
  await ctx.close();
}
console.log("errors", errors);
await browser.close();
