# All-in-on

Aplicativo web pessoal de tarefas, estilo Monday só com os recursos escolhidos.
Mobile first, para uso de uma pessoa só.

## Arquitetura

- React + Vite + TypeScript, publicado no Cloudflare Pages via GitHub.
- Dados no Convex; arquivos no Cloudflare R2 numa fase posterior.
- Login simples conferido no servidor (função do Cloudflare), com passe
  persistente por dispositivo. Segredo só em variável do servidor, nunca
  em variável `VITE_`, no código ou no GitHub.

## Premissas aprovadas (resumo)

- Só o dono usa; custo mensal zero, só planos gratuitos, sem cartão por garantia.
- Sem internet, sem aplicativo. Nasce vazio, sem quadros nem tarefas de exemplo.
- Exportação em planilha e em arquivo completo, para o dado nunca ficar preso.
- V1: tarefas de hoje (atrasadas em destaque), quadros por área editáveis,
  tabela com nome/status/prazo e colunas personalizadas (texto, número, data,
  escolha), kanban A fazer/Fazendo/Feito/Arquivo, calendário dia/semana/mês
  e painel com hoje, atrasadas e concluídas na semana.
- Visual minimalista profissional, inspiração Monday sem cópia: status
  preenchido, faixa do quadro, bateria de status, dark neutro sem azul.
- Contratos: IDs gerados pelo Convex, operação sempre por ID, status fechados,
  validação no servidor, exclusão sem deixar referência órfã.
- Modularidade: interface desenha, hook conversa com dados, modelo decide,
  Convex persiste. Arquivo até 250 linhas, teto de 400.
- Qualidade: TypeScript estrito, lint sem avisos, testes nas regras e nos
  fluxos críticos, revisão separada do autor, `main` sempre funcionando.
- Performance: mobile first a partir de 360px, toque mínimo de 44px,
  sem rolagem horizontal da página.
- Construção em 4 rodadas com 10 agentes e gate de qualidade entre rodadas;
  aplicativo inteiro pronto para aprovação no fim.

## Estrutura

```text
src/
  app/          inicialização, shell, navegação e composição das telas
  features/     auth, boards, tasks, table, kanban, calendar, dashboard, export
  shared/
    ui/         componentes genéricos (botões, campos, painéis)
    lib/        datas, formatação e utilidades puras
    styles/     tokens, temas e estilos globais
    types/      tipos compartilhados
convex/         schema, consultas e mutações validadas
functions/      login e validação do passe no Cloudflare
```

## Comandos

```bash
npm run dev      # desenvolvimento
npm run build    # verificação de tipos + build de produção
npm run lint     # lint
```
