// Prints reais dos modais/painéis do all-in-on (Playwright, Chromium headless).
// Uso: subir `vite --port 5321` (dev, bypass de login) e
// `vite preview --port 5322` (build de produção, tela de login), depois
// `node scripts/e2e/prints-modais.mjs`. Saída em ~/workspace/your_files/all-in-on-prints/.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

const DEV = process.env.DEV_URL ?? "http://127.0.0.1:5321";
const PREVIEW = process.env.PREVIEW_URL ?? "http://127.0.0.1:5322";
const OUT = process.env.HOME + "/workspace/your_files/all-in-on-prints";
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath:
    process.env.HOME +
    "/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell",
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  locale: "pt-BR",
  timezoneId: "America/Fortaleza",
  colorScheme: "light",
});
const page = await context.newPage();
page.setDefaultTimeout(8000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

async function shot(name) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500); // animação de entrada do painel
  await page.screenshot({ path: `${OUT}/${name}` });
  console.log("print", name);
}
async function createBoard(name) {
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill(name);
  await page.getByRole("button", { name: "Criar quadro" }).click();
  await page.locator(".boards-list").getByText(name, { exact: true }).waitFor();
}
async function createTask(name, board, due) {
  await page.getByRole("button", { name: "Nova tarefa" }).click();
  const sheet = page.locator(".sheet");
  await sheet.getByLabel("Nome").fill(name);
  await sheet.getByLabel("Quadro").selectOption({ label: board });
  await sheet.getByLabel("Prazo").fill(due);
  await page.getByRole("button", { name: "Criar tarefa" }).click();
  await sheet.waitFor({ state: "detached" });
}

try {
  await page.goto(DEV, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Hoje" }).waitFor();

  // 1. Novo quadro (formulário inline na lateral, preenchido)
  await page.getByRole("button", { name: "+ Novo quadro" }).click();
  await page.getByLabel("Nome do quadro").fill("Trabalho");
  await shot("modal-novo-quadro.png");
  await page.getByRole("button", { name: "Criar quadro" }).click();
  await page.locator(".boards-list").getByText("Trabalho", { exact: true }).waitFor();
  await createBoard("Estudos");
  await createBoard("Casa");

  // Dados de exemplo realistas
  await createTask("Revisar ordens de serviço", "Trabalho", "2026-12-30");
  await createTask("Enviar relatório da semana", "Trabalho", "2026-12-29");
  await createTask("Estudar inglês — capítulo 7", "Estudos", "2026-12-30");
  await createTask("Treino de força", "Casa", "2026-12-31");
  await createTask("Pagar boleto do carro", "Casa", "2027-01-04");

  // 2. Nova tarefa (folha inferior, preenchida)
  await page.getByRole("button", { name: "Nova tarefa" }).click();
  const sheet = page.locator(".sheet");
  await sheet.getByLabel("Nome").fill("Preparar programação de amanhã");
  await sheet.getByLabel("Quadro").selectOption({ label: "Trabalho" });
  await sheet.getByLabel("Prazo").fill("2026-12-31");
  await shot("modal-nova-tarefa.png");
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });

  // 3. Inspetor de tarefa (painel direito, campos preenchidos)
  await page
    .getByRole("button", { name: "Abrir detalhes de Revisar ordens de serviço" })
    .first()
    .click();
  const inspector = page.locator(".task-inspector");
  await inspector.waitFor();
  await inspector.getByLabel("Status").selectOption("Fazendo");
  await inspector.getByLabel("Prioridade").selectOption("Alta");
  await inspector.getByLabel("Hora").fill("09:30");
  await inspector
    .getByLabel("Notas")
    .fill("Conferir as ordens de Maracanaú e Caucaia antes da reunião.\nLevar a lista impressa.");
  await inspector.getByLabel("Status").focus(); // blur salva a nota
  await shot("modal-inspetor.png");
  await inspector.getByRole("button", { name: "Fechar detalhes" }).click();
  await inspector.waitFor({ state: "detached" });

  // 4. Nova coluna (formulário na Tabela, tipo Escolha com opções)
  await page.locator(".sidenav").getByRole("button", { name: "Tabela" }).click();
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Adicionar coluna" }).click();
  await page.getByLabel("Nome da coluna").fill("Etapa");
  await page.locator(".table-view__new-column select").selectOption({ label: "Escolha" });
  await page.getByLabel(/Opções/).fill("Novo, Andando, Pronto");
  await shot("modal-nova-coluna.png");
  await page.keyboard.press("Escape");

  // 5. Gaveta mobile (mesmos dados, viewport de celular)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".bottombar").getByRole("button", { name: "Hoje" }).click();
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Abrir menu" }).click();
  await shot("modal-gaveta-mobile.png");

  // 6. Login (build de produção via vite preview, sem sessão)
  await page.setViewportSize({ width: 1280, height: 800 });
  // vite preview não tem as Functions: sem interceptar, /api/session cai no
  // fallback SPA (200) e o app entra direto. 401 é a resposta real sem sessão.
  await page.route("**/api/session", (route) =>
    route.fulfill({ status: 401, contentType: "application/json", body: '{"ok":false}' }),
  );
  await page.goto(PREVIEW, { waitUntil: "networkidle" });
  await page.getByLabel("Usuário", { exact: true }).waitFor();
  await page.getByLabel("Usuário", { exact: true }).fill("breno");
  await page.getByLabel("Senha", { exact: true }).fill("senha-de-exemplo");
  await shot("modal-login.png");

  if (errors.length) console.log("erros de página:", errors.join(" | "));
  console.log("OK 6 prints em", OUT);
} finally {
  await browser.close();
}
