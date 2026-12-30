# Critérios de aceite — all-in-on

Estado conferido em 30/12/2026, na rodada 4.

Como ler:

- `[x]` significa conferido por teste automatizado, leitura de código,
  auditoria ou medição em Chromium emulado, conforme a nota da seção.
- `[ ]` significa ainda não provado no ambiente que importa: aparelho real,
  contas conectadas ou endereço publicado.
- Um item implementado no código, mas sem prova em produção, continua
  desmarcado. Não transformar intenção em aceite.

## Fundação

- [x] `npm run typecheck` sem erros
- [x] `npm run build:checked` de produção concluído e dentro do orçamento
- [x] `npm test` verde — 59 testes em 8 arquivos na última conferência
- [x] `npm run lint` sem erros — resta 1 aviso de fast-refresh em
  `BoardsPanel.tsx`
- [x] Nenhum segredo encontrado no frontend, em variáveis `VITE_` ou nos
  arquivos do repositório conferidos
- [x] Contratos de dados definidos antes das telas
- [x] Transferência inicial medida abaixo dos tetos: JS, CSS, fontes e total

## Login e acesso aos dados

- [x] Usuário e senha validados somente no servidor
- [x] Login inválido recusado com erro genérico
- [x] Cookie de sessão `HttpOnly`, `Secure`, `SameSite=Strict`, até 30 dias
- [x] Passe curto do Convex desenhado e ligado no código: JWT ES256 de
  5 minutos, token só em memória, funções do Convex exigindo o usuário único
- [ ] Acesso persiste no aparelho após o primeiro login no endereço publicado
- [ ] Sem login, nenhuma rota de dados responde conteúdo no endereço publicado
- [ ] Passe vencido, emissor errado, audiência errada ou chave errada recusados
  pelo Convex de produção
- [x] Botão **Sair** ligado à rota de logout no código
- [ ] Logout conferido no endereço publicado: recarregar volta ao login e a
  renovação do passe para
- [ ] Preview usa segredos, chave, emissor e dados separados de produção

## Hoje

- [x] Mostra somente tarefas de hoje ou atrasadas, agrupadas por quadro
- [x] Atrasadas aparecem antes e com destaque
- [x] Concluir atualiza status, contadores e Painel sem recarregar, no modelo
  e no estado compartilhado das visões
- [x] Busca filtra pelo nome; modelo com 1.000 tarefas responde abaixo de
  1 segundo no teste
- [x] Tocar abre detalhes; fechar devolve o foco a quem abriu
- [x] Sem tarefas, estado vazio claro, sem números fantasmas
- [ ] Fluxo completo conferido no Android e no computador do Breno

## Tabela

- [x] Mostra as tarefas do quadro selecionado
- [x] Colunas fixas: nome, status e prazo
- [x] Coluna personalizada: adicionar, renomear e excluir
  (texto, número, data, escolha)
- [x] Editar célula valida o valor e atualiza a mesma fonte das outras visões
- [ ] Editar célula mantém o valor após recarregar no endereço publicado
- [x] Status preenche a célula, mesma cor nas demais telas
- [x] Criar pela tabela aparece em Hoje, Kanban e Calendário quando aplicável,
  conferido no teste de integração dos modelos
- [x] No celular, primeira coluna fixa e rolagem horizontal só dentro da tabela
- [x] Nomes duplicados não fazem a edição atingir outra tarefa

## Kanban

- [x] Colunas A fazer, Fazendo, Feito e Arquivo, com contador
- [x] Arrastar altera status e ordem na fonte compartilhada
- [x] No celular, **Mover para** substitui o arrastar
- [x] Tocar no cartão abre detalhes
- [x] Coluna vazia com estado vazio e ação de adicionar
- [x] Cartão criado numa coluna nasce com aquele status
- [x] Rolagem horizontal com encaixe por coluna no celular
- [ ] Arrastar conferido com mouse e toque em aparelho real

## Calendário — Dia

- [x] Tarefas do dia em ordem de horário, hora aparece uma vez
- [x] Tocar abre detalhes; dia vazio com estado claro
- [x] Botão Hoje retorna ao dia atual do aparelho

## Calendário — Semana

- [x] Segunda a domingo, datas certas na virada de mês
- [x] Dia atual identificado também por texto, sem depender só de cor
- [x] Tarefas ordenadas por horário em cada dia
- [x] Tocar num dia abre a visão Dia
- [x] No celular, rolagem horizontal com encaixe por coluna
- [ ] Abertura posicionada no dia atual conferida no aparelho real

## Calendário — Mês

- [x] Mês correto, incluindo fevereiro e virada de ano; navegar nunca pula mês
- [x] Dia atual destacado; dias de outros meses secundários
- [x] Tarefas na cor do quadro; `+N` legível quando não couber
- [x] Tocar num dia abre a visão Dia
- [x] Em 360px, datas e indicadores legíveis na medição emulada; no celular,
  eventos viram barras coloridas

## Painel

- [x] Hoje, atrasadas e concluídas na semana calculados das tarefas reais
- [x] Criar, concluir, reabrir, mover, arquivar ou excluir atualiza a mesma
  fonte usada pelo Painel
- [x] Totais por quadro e status usam os mesmos dados de Tabela e Kanban
- [x] Bateria de status com proporções e legenda de contagens
- [x] Sem tarefas, zeros e nenhum gráfico quebrado

## Exportação

- [x] Planilha CSV legível, com separador e codificação pensados para Excel
  em pt-BR e proteção contra fórmula em célula
- [x] Arquivo JSON completo com quadros, tarefas, colunas e valores
- [ ] Restauração do JSON pela interface — fora da v1; o arquivo preserva a
  estrutura, mas ainda não há botão de importar

## Qualidade geral

- [x] Contraste conferido por cálculo na auditoria: texto e bordas essenciais
  corrigidos para os mínimos definidos
- [ ] Área de toque mínima de 44×44px em tudo — exceção conhecida: eventos do
  mês no calendário têm área menor por densidade; tocar no dia abre a visão
  Dia com alvos maiores
- [x] Teclado, foco visível, Esc fecha painéis e foco retorna, conferidos por
  código e auditoria
- [x] Painel e gaveta fechados fora da tabulação
- [x] Dark neutro, sem azul nas superfícies; tema salvo no aparelho
- [x] Responsividade medida em Chromium emulado em 360, 390 e 430px:
  45 estados, sem rolagem horizontal da página nem texto cortado ao final
- [x] Teste com 1.000 tarefas sem travamento perceptível nos modelos
- [ ] Instalação como aplicativo conferida no Chrome Android, em HTTPS
- [ ] Custo zero confirmado nas contas, sem plano pago nem cartão cadastrado

## Persistência e implantação

- [x] Camada de dados liga as visões ao Convex quando `VITE_CONVEX_URL` existe
- [x] Sem `VITE_CONVEX_URL`, o modo local nasce vazio e não quebra o build
- [x] Roteiro de implantação e geração local de segredos documentados
- [ ] `convex/_generated` criado a partir do projeto Convex real
- [ ] Backend de produção publicado com `npx convex deploy`
- [ ] JWKS público gerado, publicado e sem campo privado `d`
- [ ] Variáveis de Production e Preview cadastradas separadamente no Cloudflare
- [ ] Criar quadro e tarefa, recarregar e confirmar persistência no Convex
- [ ] Conferir no GitHub publicado que nenhum segredo entrou

## Estado real — rodada 4 (2026-12-30)

- Última conferência executada nesta frente: typecheck verde, 59 testes
  verdes, lint com 0 erros e 1 aviso, `build:checked` verde e orçamento de
  transferência aprovado.
- A rodada 3 já havia medido responsividade em Chromium emulado e corrigido
  acessibilidade, contraste, foco e alvos de toque, com a exceção do evento
  mensal registrada acima.
- O código agora contém camada de dados Convex, emissor do passe curto,
  configuração de autenticação do Convex e cliente autenticado. Isso ainda
  não prova produção: faltam projeto real ligado, variáveis, JWKS publicado,
  deploy e teste no aparelho.
- Enquanto os itens de persistência e implantação estiverem desmarcados, o
  aplicativo não deve ser tratado como único lugar de dados importantes.
