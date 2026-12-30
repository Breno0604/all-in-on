# Critérios de aceite — all-in-on

Checklist verificável por tela. Uma tela só está pronta com todos os itens marcados,
nos temas claro e escuro, em 360, 390 e 430px, sem corte nem rolagem horizontal da página.

## Fundação (rodada 1)
- [ ] `npm run typecheck` sem erros
- [ ] `npm run build` de produção concluído
- [ ] `npm test` verde
- [ ] Nenhum segredo no frontend, em variáveis `VITE_`, no GitHub ou em logs
- [ ] Contratos de dados congelados antes das telas

## Login
- [ ] Usuário e senha validados somente no servidor
- [ ] Login inválido recusado com erro genérico
- [ ] Acesso persiste no aparelho após o primeiro login
- [ ] Sem login, nenhuma rota de dados responde conteúdo (401)
- [ ] Logout encerra a sessão

## Hoje
- [ ] Mostra somente tarefas de hoje ou atrasadas, agrupadas por quadro
- [ ] Atrasadas aparecem antes e com destaque
- [ ] Concluir atualiza status, contadores e Painel sem recarregar
- [ ] Busca filtra em até 1 segundo
- [ ] Tocar abre detalhes; fechar retorna à mesma posição
- [ ] Sem tarefas, estado vazio claro, sem números fantasmas

## Tabela
- [ ] Mostra as tarefas do quadro selecionado
- [ ] Colunas fixas: nome, status e prazo
- [ ] Coluna personalizada: adicionar, renomear e excluir (texto, número, data, escolha)
- [ ] Editar célula salva e mantém após recarregar
- [ ] Status preenche a célula, mesma cor nas demais telas
- [ ] Criar pela tabela aparece em Hoje, Kanban e Calendário quando aplicável
- [ ] No celular, primeira coluna fixa na rolagem horizontal
- [ ] Nomes duplicados não fazem a edição atingir outra tarefa

## Kanban
- [ ] Colunas A fazer, Fazendo, Feito e Arquivo, com contador correto
- [ ] Arrastar altera o status em todas as telas
- [ ] No celular, alternativa ao arrastar para mover o cartão
- [ ] Tocar no cartão abre detalhes
- [ ] Coluna vazia com estado vazio e ação de adicionar
- [ ] Cartão criado numa coluna nasce com aquele status
- [ ] Rolagem horizontal com encaixe por coluna no celular

## Calendário — Dia
- [ ] Tarefas do dia em ordem de horário, hora aparece uma vez
- [ ] Tocar abre detalhes; dia vazio com estado claro
- [ ] Botão Hoje retorna ao dia atual do aparelho

## Calendário — Semana
- [ ] Segunda a domingo, datas certas na virada de mês
- [ ] Dia atual identificado sem depender só de cor
- [ ] Tarefas ordenadas por horário em cada dia
- [ ] Tocar num dia abre a visão Dia
- [ ] No celular, encaixe e abre posicionada no dia atual

## Calendário — Mês
- [ ] Mês correto, incluindo fevereiro e virada de ano; navegar nunca pula mês
- [ ] Dia atual destacado; dias de outros meses secundários
- [ ] Tarefas na cor do quadro; "+N" legível quando não couber
- [ ] Tocar num dia abre a visão Dia
- [ ] Em 360px, datas e indicadores legíveis

## Painel
- [ ] Hoje, atrasadas e concluídas na semana calculados das tarefas reais
- [ ] Criar, concluir, reabrir ou excluir atualiza na hora
- [ ] Totais por quadro e status conferem com Tabela e Kanban
- [ ] Bateria de status com proporções corretas
- [ ] Sem tarefas, zeros e nenhum gráfico quebrado

## Exportação
- [ ] Planilha legível gerada
- [ ] Arquivo completo com quadros, tarefas, colunas e valores, restaurável

## Qualidade geral
- [ ] Contraste 4,5:1 em texto e 3:1 em bordas essenciais, ícones e foco
- [ ] Área de toque mínima de 44×44px
- [ ] Teclado completo, foco visível, Esc fecha painéis e foco retorna
- [ ] Painel fechado fora da tabulação
- [ ] Dark neutro, sem azul nas superfícies; tema salvo no aparelho
- [ ] Teste com 1.000 tarefas sem travamento perceptível
- [ ] Custo zero confirmado, sem plano pago nem cartão cadastrado
