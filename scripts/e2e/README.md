# E2E headless (rodada 4)

Fluxos reais no Chromium headless contra o servidor de desenvolvimento
(o bypass de login só existe em `vite dev`):

- `fluxos-desktop.mjs` — criar quadro, criar tarefa, concluir em Hoje,
  kanban (cartão em Feito, mover para Fazendo, contador), calendário
  mês/dia/semana, painel com exportação CSV e JSON conferidos no arquivo,
  tabela, zero erros de console.
- `fluxos-mobile.mjs` (390px) — quadro pela gaveta, cartão nasce no status
  da coluna, inspetor (nota persiste, Esc fecha), busca, coluna
  personalizada, zero overflow horizontal.

## Como rodar

```bash
npm run dev -- --port 5299 --strictPort   # terminal 1
npm i -D playwright-core                  # uma vez, se ainda não tiver
node scripts/e2e/fluxos-desktop.mjs       # terminal 2
node scripts/e2e/fluxos-mobile.mjs
```

Usa o Chromium headless shell em
`~/.cache/ms-playwright/chromium_headless_shell-1260/`. Outra URL:
`BASE_URL=http://127.0.0.1:5173 node scripts/e2e/fluxos-desktop.mjs`.

Atenção: os dados vivem em memória; editar arquivos do app durante a
execução dispara reload do Vite e zera o estado no meio do teste.
