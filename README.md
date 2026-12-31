# All-in-on

Aplicativo web pessoal de tarefas, mobile first, inspirado no Monday somente
nos recursos escolhidos. Foi feito para uma pessoa, nasce vazio e não tem
cadastro aberto, equipe, cobrança nem plano pago no desenho.

## Estado real em 30/12/2026

O código das telas, do login, dos dados e da ponte de autenticação está no
repositório. A publicação real ainda precisa ser conferida de ponta a ponta:
contas, variáveis, JWKS, Convex de produção e teste no aparelho. Portanto,
não trate uma instalação recém-publicada como pronta só porque o site abriu;
siga o roteiro de implantação e a conferência final antes de confiar dados
importantes a ela.

Há dois modos de dados:

- **Com `VITE_CONVEX_URL` no build:** quadros, tarefas, colunas e valores são
  lidos e gravados no Convex. É o modo de produção.
- **Sem `VITE_CONVEX_URL`:** o aplicativo roda com estado local em memória
  para desenvolvimento. Recarregar a página apaga quadros e tarefas desse
  modo. Ele não é armazenamento nem backup.

## Como usar

1. Entre com o usuário e a senha configurados no Cloudflare. Em produção, a
   sessão fica num cookie seguro do aparelho por até 30 dias.
2. Crie um quadro no painel esquerdo, por exemplo Trabalho, Estudos, Pessoal
   ou Casa. O aplicativo nasce sem quadros; nada é criado automaticamente.
3. Use **Nova tarefa** para criar uma tarefa no quadro escolhido. Depois,
   toque nela para ajustar status, prioridade, prazo, hora e notas.
4. Alterne entre as cinco visões:
   - **Hoje:** tarefas atrasadas e de hoje, agrupadas por quadro.
   - **Tabela:** tarefas do quadro selecionado, status em célula preenchida e
     colunas personalizadas de texto, número, data ou escolha.
   - **Kanban:** A fazer, Fazendo, Feito e Arquivo; arraste no computador ou
     use **Mover para** no celular.
   - **Calendário:** dia, semana e mês, sempre a partir do prazo das tarefas.
   - **Painel:** hoje, atrasadas, concluídas na semana, bateria de status e
     exportação.
5. Use a busca do topo para filtrar tarefas pelo nome nas visões.
6. Exporte pelo **Painel** quando quiser uma cópia:
   - **CSV** para abrir como planilha;
   - **JSON** para guardar a estrutura completa de quadros, tarefas, colunas
     e valores.

Excluir quadro apaga também as tarefas, colunas e valores dele. Excluir
tarefa ou coluna também não tem desfazer na interface. Confira o nome antes
de confirmar.

## Recursos da v1

- Quadros editáveis, com cor própria e contador.
- Tarefas com nome, status, prioridade opcional, prazo, hora e notas.
- Status fechados: **A fazer**, **Fazendo**, **Feito** e **Arquivo**.
- Colunas personalizadas por quadro: texto, número, data e escolha.
- Busca, tema claro e dark neutro salvo no aparelho.
- Exportação em CSV e JSON.
- Manifesto para instalação como aplicativo no Android quando publicado em
  HTTPS. A instalação final depende do Chrome e do aparelho.

Fora da v1: anexos e imagens, documentos e notas soltas, automações,
linha do tempo/Gantt, compartilhamento, vários usuários e funcionamento
offline. Sem internet, o aplicativo não promete abrir nem sincronizar dados.

## Arquitetura e segurança

- **Interface:** React, Vite e TypeScript.
- **Publicação:** Cloudflare Workers (Workers Builds) a partir do GitHub,
  branch `main`; o Worker entrega `dist/` e as rotas `/api/*`.
- **Dados:** Convex, com tabelas `boards`, `tasks`, `customColumns` e
  `customValues`, validação no servidor e exclusões em cascata.
- **Login:** as rotas do Worker (`worker/api/`) conferem usuário e hash da
  senha no servidor e emitem cookie `HttpOnly`, `Secure` e `SameSite=Strict`,
  válido por até 30 dias.
- **Acesso ao Convex:** depois do login, o Cloudflare emite um passe JWT
  ES256 de 5 minutos. O Convex confere assinatura, emissor, audiência e
  validade; as funções também exigem o único usuário esperado. Sem passe
  válido, elas recusam o acesso.
- **Segredos:** senha, hash, segredo de sessão e chave privada do JWT nunca
  entram no código, no GitHub ou em variável `VITE_`. Somente a chave pública
  JWKS é pública por desenho.
- **Arquivos:** Cloudflare R2 ficou reservado para uma fase posterior; a v1
  não guarda anexos.

Detalhes: [ponte de autenticação](docs/autenticacao-convex.md) e
[critérios de aceite](docs/criterios-aceite.md).

## Implantação

O passo a passo exato está em [docs/implantacao.md](docs/implantacao.md).
Resumo da ordem:

1. Criar/ligar o projeto Convex e publicar o backend de produção com
   `npx convex deploy`.
2. Gerar localmente usuário, hash da senha, segredo de sessão, chave do passe
   e JWKS público com `npm run segredos`. Não envie nenhum valor secreto por
   conversa e não reutilize senha já exposta.
3. Criar o Cloudflare Workers conectado somente a `Breno0604/all-in-on`, branch
   `main`, comando de build `npm run build` e comando de deploy
   `npx wrangler deploy`.
4. Cadastrar em Settings > Variables and Secrets as variáveis do servidor e,
   em Settings > Build > Build variables and secrets, `VITE_CONVEX_URL`.
   Se usar previews, cada preview precisa de dados e segredos próprios, nunca
   os de produção.
5. Configurar o mesmo emissor `CONVEX_JWT_ISSUER` no Cloudflare e no
   deployment do Convex, publicar novamente e conferir login, persistência
   após recarregar, saída da sessão e registros no Convex.

Mudança no site publica pelo GitHub/Cloudflare. Mudança em `convex/` exige
também `npx convex deploy`; o Cloudflare não publica o backend sozinho neste
desenho. Se alguma tela pedir cartão ou plano pago, pare: o desenho aprovado
é custo mensal zero, sem cartão por garantia.

## Limites conhecidos

- **Um usuário só.** Não há convite, permissão por pessoa nem recuperação de
  senha pela interface. Trocar a senha significa gerar novo hash e atualizar
  o Cloudflare.
- **Sair encerra a sessão deste aparelho.** Um passe do Convex já emitido pode
  continuar válido por até 5 minutos; trocar `SESSION_SECRET` derruba todas
  as sessões existentes.
- **Sem offline.** O manifesto ajuda a instalar, mas não transforma o app em
  aplicativo offline nem cria fila de sincronização.
- **Sem importação pela interface.** O JSON completo preserva a estrutura,
  mas restaurar ainda não é um botão da v1.
- **Sem anexos.** Notas são texto de até 5.000 caracteres.
- **Limites de campo:** quadro até 60 caracteres; tarefa até 160; coluna até
  40; texto de célula até 500; coluna de escolha com 1 a 30 opções, cada uma
  até 60 caracteres.
- **Tipo de coluna não muda depois de criada.** Para trocar o tipo, crie outra
  coluna e exclua a antiga com cuidado.
- **Planos gratuitos têm tetos.** O uso pessoal foi desenhado para ficar bem
  abaixo deles, mas custo zero só está confirmado depois de conferir as
  contas publicadas, sem cartão e sem plano pago.
- **Validação final pendente no aparelho e em produção.** Testes, build,
  auditoria de código e medições em navegador emulado não substituem o teste
  no Android, no computador e no endereço publicado.

## Desenvolvimento

Requer Node.js e npm.

```bash
npm install
npm run dev
```

Comandos de conferência:

```bash
npm run typecheck
npm test
npm run lint
npm run build:checked
```

`npm run dev` usa o modo local e não executa o Worker. Para testar login e
passe como em produção, siga a seção local de
[docs/implantacao.md](docs/implantacao.md), com `.env.local` e `.dev.vars`
fora do Git.

## Estrutura

```text
src/
  features/     auth, boards, tasks, table, kanban, calendar, dashboard, export
  shared/       componentes, dados, utilidades, estilos e tipos
convex/         schema, consultas, mutações e autenticação do backend
worker/         Worker do Cloudflare: rotas /api/* (api/) e assets de dist/
docs/           implantação, autenticação e critérios de aceite
scripts/        conferência de tamanho e geração local de segredos
public/         manifesto, ícone, cabeçalhos e JWKS público quando gerado
```

<!-- publicacao visual referencia 2026-12-31 -->
