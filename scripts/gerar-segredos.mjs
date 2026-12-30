#!/usr/bin/env node
/**
 * Gera localmente tudo que o all-in-on precisa para publicar:
 *   AUTH_USERNAME, AUTH_PASSWORD_HASH, SESSION_SECRET,
 *   CONVEX_JWT_PRIVATE_KEY, CONVEX_JWT_KID e o JWKS público.
 *
 * Regras de segurança deste script:
 * - A senha é digitada escondida, nunca vira argumento nem entra no
 *   histórico do terminal, e só o hash PBKDF2 é impresso.
 * - Nenhum segredo é gravado em arquivo. Os valores aparecem só nesta
 *   tela, para colar no Cloudflare. Feche o terminal depois de colar.
 * - O único arquivo gravado é o JWKS público
 *   (public/.well-known/jwks.json), que por desenho pode ir ao GitHub.
 *   Ele nunca contém o campo "d" (a parte privada da chave).
 *
 * Uso:
 *   npm run segredos              produção
 *   npm run segredos -- --preview conjunto separado para Preview
 *   npm run segredos -- --force   permite substituir um JWKS existente
 *                                 (rotação de chave; invalida passes antigos)
 */
import { generateKeyPairSync, pbkdf2Sync, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const preview = process.argv.includes("--preview");
const force = process.argv.includes("--force");
const ambiente = preview ? "Preview" : "Production";
const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const caminhoJwks = join(raiz, "public", ".well-known", "jwks.json");

let linhasCanalizadas = null;
async function lerLinhasCanalizadas() {
  if (linhasCanalizadas) return linhasCanalizadas;
  let tudo = "";
  process.stdin.setEncoding("utf8");
  for await (const trecho of process.stdin) tudo += trecho;
  linhasCanalizadas = tudo.split("\n").map((linha) => linha.replace(/\r$/, ""));
  return linhasCanalizadas;
}

async function perguntar(rotulo, { escondido = false } = {}) {
  process.stdout.write(rotulo);
  if (!process.stdin.isTTY) {
    // Entrada canalizada (teste): consome as linhas em ordem.
    const linhas = await lerLinhasCanalizadas();
    return linhas.shift() ?? "";
  }
  return new Promise((resolve) => {
    let valor = "";
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding("utf8");
    const aoReceber = (tecla) => {
      if (tecla === "\r" || tecla === "\n") {
        process.stdin.setRawMode(false);
        process.stdin.off("data", aoReceber);
        process.stdin.pause();
        process.stdout.write("\n");
        resolve(valor);
      } else if (tecla === "\u0003") {
        process.stdout.write("\nCancelado.\n");
        process.exit(130);
      } else if (tecla === "\u007f" || tecla === "\b") {
        valor = valor.slice(0, -1);
        if (!escondido) process.stdout.write("\b \b");
      } else if (tecla >= " ") {
        valor += tecla;
        if (!escondido) process.stdout.write(tecla);
      }
    };
    process.stdin.on("data", aoReceber);
  });
}

function falhar(mensagem) {
  console.error(`\nErro: ${mensagem}`);
  process.exit(1);
}

console.log(`Gerando segredos de ${ambiente} do all-in-on. Nada será gravado em arquivo,`);
console.log("exceto o JWKS público. Não mande nenhum valor por conversa.\n");

if (!preview && existsSync(caminhoJwks) && !force) {
  falhar(
    "public/.well-known/jwks.json já existe. Gerar outra chave invalida os passes " +
      "assinados com a atual. Se é rotação de propósito, rode de novo com --force.",
  );
}

const usuario = (await perguntar("Nome de usuário do aplicativo: ")).trim();
if (!usuario || usuario.length > 100) falhar("usuário vazio ou longo demais (máx. 100).");

const senha = await perguntar("Senha nova (não aparece na tela): ", { escondido: true });
if (senha.length < 12) {
  falhar("senha curta demais. Use pelo menos 12 caracteres, exclusiva deste aplicativo.");
}
const confirmacao = await perguntar("Repita a senha: ", { escondido: true });
if (senha !== confirmacao) falhar("as senhas não conferem. Rode de novo.");

// Hash da senha no formato que functions/api/session.ts espera.
const salt = randomBytes(16);
const hash = pbkdf2Sync(senha, salt, 210_000, 32, "sha256");
const b64url = (bytes) => bytes.toString("base64url");
const authPasswordHash = `pbkdf2-sha256$210000$${b64url(salt)}$${b64url(hash)}`;
const sessionSecret = b64url(randomBytes(48));

// Par de chaves P-256 para o passe curto do Convex (ES256).
const agora = new Date();
const carimbo = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}`;
const kid = `all-in-on${preview ? "-preview" : ""}-${carimbo}-${randomBytes(3).toString("hex")}`;
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const privadaPkcs8 = b64url(privateKey.export({ type: "pkcs8", format: "der" }));
const jwkPublica = publicKey.export({ format: "jwk" });
const jwks = {
  keys: [
    {
      kty: jwkPublica.kty,
      crv: jwkPublica.crv,
      x: jwkPublica.x,
      y: jwkPublica.y,
      kid,
      use: "sig",
      alg: "ES256",
    },
  ],
};
if ("d" in jwks.keys[0]) falhar("JWKS conteria a parte privada. Abortando sem gravar.");

if (preview) {
  // Preview nunca sobrescreve o JWKS de produção da pasta public/:
  // o JWKS de preview só pode existir no código da branch de preview.
  console.log(`\nJWKS público de preview (kid ${kid}). Não grave isto na main.`);
  console.log("Ele só entra em public/.well-known/jwks.json de uma branch de preview:\n");
  console.log(JSON.stringify(jwks, null, 2));
  console.log("");
} else {
  mkdirSync(dirname(caminhoJwks), { recursive: true });
  writeFileSync(caminhoJwks, `${JSON.stringify(jwks, null, 2)}\n`);
  console.log(`\nJWKS público gravado em public/.well-known/jwks.json (kid ${kid}).`);
  console.log("Esse arquivo vai para o GitHub junto com o código. É público por desenho.\n");
}
console.log(`Cole cada valor abaixo no Cloudflare Pages, ambiente ${ambiente},`);
console.log("em Settings > Variables and Secrets. Depois feche este terminal.\n");
console.log(`AUTH_USERNAME        (Secret)   ${usuario}`);
console.log(`AUTH_PASSWORD_HASH   (Secret)   ${authPasswordHash}`);
console.log(`SESSION_SECRET       (Secret)   ${sessionSecret}`);
console.log(`CONVEX_JWT_KID       (Variable) ${kid}`);
console.log(`CONVEX_JWT_PRIVATE_KEY (Secret) ${privadaPkcs8}`);
console.log("\nCONVEX_JWT_ISSUER e CONVEX_JWT_AUDIENCE estão no roteiro");
console.log("(docs/implantacao.md): emissor é o endereço exato do site e");
console.log("audiência é all-in-on-convex.");

