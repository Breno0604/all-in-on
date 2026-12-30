# Critérios de aceite — all-in-on

Checklist verificável por tela. Uma tela só está pronta com todos os itens marcados,
nos temas claro e escuro, em 360, 390 e 430px, sem corte nem rolagem horizontal da página.

## Fundação (rodada 1)
- [x] `npm run typecheck` sem erros
- [x] `npm run build` de produção concluído
- [x] `npm test` verde
- [x] Nenhum segredo no frontend, em variáveis `VITE_`, no GitHub ou em logs
- [x] Contratos de dados congelados antes das telas

## Login
- [x] Usuário e senha validados somente no servidor
- [x] Login inválido recusado com erro genérico
- [ ] Acesso persiste no aparelho após o primeiro login
- [ ] Sem login, nenhuma rota de dados responde conteúdo (401)
- [x] Logout encerra a sessão

## Hoje
- [x] Mostra somente tarefas de hoje ou atrasadas, agrupadas por quadro
- [x] Atrasadas aparecem antes e com destaque
- [ ] Concluir atualiza status, contadores e Painel sem recarregar
- [ ] Busca filtra em até 1 segundo
- [ ] Tocar abre detalhes; fechar retorna à mesma posição
- [ ] Sem tarefas, estado vazio claro, sem números fantasmas

## Tabela
- [ ] Mostra as tarefas do quadro selecionado
- [x] Colunas fixas: nome, status e prazo
- [x] Coluna personalizada: adicionar, renomear e excluir (texto, número, data, escolha)
- [ ] Editar célula salva e mantém após recarregar
- [ ] Status preenche a célula, mesma cor nas demais telas
- [ ] Criar pela tabela aparece em Hoje, Kanban e Calendário quando aplicável
- [ ] No celular, primeira coluna fixa na rolagem horizontal
- [x] Nomes duplicados não fazem a edição atingir outra tarefa

## Kanban
- [x] Colunas A fazer, Fazendo, Feito e Arquivo, com contador correto
- [ ] Arrastar altera o status em todas as telas
- [x] No celular, alternativa ao arrastar para mover o cartão
- [ ] Tocar no cartão abre detalhes
- [x] Coluna vazia com estado vazio e ação de adicionar
- [x] Cartão criado numa coluna nasce com aquele status
- [x] Rolagem horizontal com encaixe por coluna no celular

## Calendário — Dia
- [x] Tarefas do dia em ordem de horário, hora aparece uma vez
- [ ] Tocar abre detalhes; dia vazio com estado claro
- [x] Botão Hoje retorna ao dia atual do aparelho

## Calendário — Semana
- [x] Segunda a domingo, datas certas na virada de mês
- [ ] Dia atual identificado sem depender só de cor
- [x] Tarefas ordenadas por horário em cada dia
- [x] Tocar num dia abre a visão Dia
- [ ] No celular, encaixe e abre posicionada no dia atual

## Calendário — Mês
- [x] Mês correto, incluindo fevereiro e virada de ano; navegar nunca pula mês
- [x] Dia atual destacado; dias de outros meses secundários
- [ ] Tarefas na cor do quadro; "+N" legível quando não couber
- [ ] Tocar num dia abre a visão Dia
- [ ] Em 360px, datas e indicadores legíveis

## Painel
- [x] Hoje, atrasadas e concluídas na semana calculados das tarefas reais
- [ ] Criar, concluir, reabrir ou excluir atualiza na hora
- [ ] Totais por quadro e status conferem com Tabela e Kanban
- [x] Bateria de status com proporções corretas
- [x] Sem tarefas, zeros e nenhum gráfico quebrado

## Exportação
- [x] Planilha legível gerada
- [x] Arquivo completo com quadros, tarefas, colunas e valores, restaurável

## Qualidade geral
- [ ] Contraste 4,5:1 em texto e 3:1 em bordas essenciais, ícones e foco
- [ ] Área de toque mínima de 44×44px
- [ ] Teclado completo, foco visível, Esc fecha painéis e foco retorna
- [ ] Painel fechado fora da tabulação
- [x] Dark neutro, sem azul nas superfícies; tema salvo no aparelho
- [x] Teste com 1.000 tarefas sem travamento perceptível
- [ ] Custo zero confirmado, sem plano pago nem cartão cadastrado


## Estado real — QA rodada 3 (2026-12-30)
- Verificado por comando: typecheck, build, lint (0 erros, 1 aviso) e 59 testes verdes,
  incluindo integração entre modelos em `src/shared/lib/fluxos.test.ts`
  (criar → Hoje/Kanban/Calendário/Painel/exportação; concluir/reabrir; mover/arquivar;
  coluna personalizada ida e volta; 1.000 tarefas abaixo de 1s nos modelos).
- Itens marcados acima foram conferidos por teste de modelo ou leitura de código,
  não em aparelho real. Responsividade 360/390/430px e contraste seguem sem
  conferência no aparelho do Breno.
- Não marcado de propósito: persistência após recarregar e rotas de dados 401
  dependem da ligação Convex/Cloudflare em produção (sem `_generated` ainda);
  custo zero só confirma com contas conectadas e sem cartão.
