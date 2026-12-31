import type { TaskPriority, TaskStatus } from "../../features/tasks/model";
import type { Board, Task } from "./useAppData";

/**
 * DADOS FICTÍCIOS TEMPORÁRIOS — dezembro/2026 inteiro, para refinar o visual
 * com o app cheio (pedido do Breno em 31/12/2026).
 *
 * COMO REMOVER DEPOIS (quando o visual fechar / o Convex ligar):
 *   1. Apagar este arquivo e `demoData.test.ts`.
 *   2. Em `useAppData.tsx`, remover o import de `createDemoData` e voltar
 *      os estados iniciais de `useLocalAppData` para `useState<Board[]>([])`
 *      e `useState<Task[]>([])`.
 *
 * Usado SOMENTE pelo motor local (sem Convex). Nunca entra no Convex nem
 * nos dados reais. Determinístico: ids estáveis, sem aleatoriedade.
 */

const BOARD_DEFS = [
  { id: "demo-board-trabalho", name: "Trabalho", color: "#0073ea" },
  { id: "demo-board-estudos", name: "Estudos", color: "#784bd1" },
  { id: "demo-board-pessoal", name: "Pessoal", color: "#00a8a8" },
  // Rosa da paleta existente: laranja colidia com a cor de "Fazendo".
  { id: "demo-board-casa", name: "Casa", color: "#d81b72" },
] as const;

type BoardId = (typeof BOARD_DEFS)[number]["id"];

/** Nomes realistas da rotina, sem pessoas reais. Alguns longos de propósito,
 *  para testar corte/quebra de texto nos cartões. */
const NAMES: Record<BoardId, readonly string[]> = {
  "demo-board-trabalho": [
    "Conferir retornos de ordens de serviço da manhã",
    "Programar equipes de campo para a semana seguinte",
    "Exportar base de serviços e conferir os filtros aplicados antes de distribuir",
    "Revisar ordens de desligamento pendentes",
    "Conferir trocas de medidor registradas no dia",
    "Montar planilha de acompanhamento das equipes",
    "Verificar ligações novas aguardando vistoria",
    "Cobrar retorno das ordens vencidas",
    "Conferir telemetria dos medidores de média tensão",
    "Organizar roteiro de visitas por município",
    "Revisar divergências entre retorno e sistema",
    "Fechar relatório semanal de serviços executados",
    "Conferir ordens devolvidas sem foto do medidor",
    "Agendar revisita dos pontos com acesso impedido",
    "Atualizar quadro de programação com as prioridades do dia seguinte",
    "Conferir material das equipes antes da saída",
    "Separar ordens por tipo: desligamento, ligação e troca",
    "Revisar prazos das ordens mais antigas em aberto",
    "Conferir apontamentos de campo lançados em duplicidade",
    "Preparar resumo do mês para a coordenação",
  ],
  "demo-board-estudos": [
    "Estudar componentes e props no React",
    "Praticar inglês: ouvir o capítulo da história da semana",
    "Revisar anotações da aula de TypeScript",
    "Fazer exercícios de lógica de programação",
    "Estudar consultas e mutações no Convex",
    "Revisar vocabulário de inglês do trabalho",
    "Assistir aula sobre formulários e validação",
    "Praticar leitura de documentação em inglês por vinte minutos",
    "Estudar publicação no Cloudflare Workers",
    "Revisar erros anotados nos projetos anteriores",
    "Fazer lição do curso de robótica",
    "Estudar estado e efeitos no React",
    "Praticar frases de inglês sobre a rotina do dia",
    "Revisar conceitos de banco de dados e índices",
    "Estudar acessibilidade: foco, contraste e toque mínimo",
    "Organizar caderno de estudos da semana",
    "Revisar o que foi estudado e explicar com as próprias palavras",
    "Estudar testes unitários com Vitest",
    "Praticar pronúncia das expressões do capítulo de inglês",
    "Planejar a próxima semana de estudos",
  ],
  "demo-board-pessoal": [
    "Treino de força em casa",
    "Caminhada no fim da tarde",
    "Dormir antes das 23h30 para recuperar o sono da semana",
    "Respiração guiada por dez minutos",
    "Revisar gastos do mês e conferir o que sobrou",
    "Agendar revisão do carro",
    "Separar documentos para organizar a pasta pessoal",
    "Ligar para a família no fim de semana",
    "Planejar as refeições da semana com lista de compras enxuta",
    "Conferir vencimento do financiamento do carro",
    "Alongamento depois do trabalho",
    "Organizar fotos do celular e liberar espaço",
    "Revisar metas do ano e ajustar o que ficou para trás",
    "Caminhada leve ouvindo podcast",
    "Treino de força: pernas e costas",
    "Conferir plano de celular antes da renovação da promoção",
    "Descansar sem tela na última hora do dia",
    "Revisar assinatura de streaming que quase não uso",
    "Preparar a mochila e a roupa do dia seguinte",
    "Fechar o ano: o que funcionou e o que mudar",
  ],
  "demo-board-casa": [
    "Comprar itens básicos no atacarejo",
    "Limpar a cozinha e organizar a despensa",
    "Conferir conta de energia e guardar o comprovante",
    "Trocar o filtro do purificador de água",
    "Organizar a área de serviço e separar o que vai doar",
    "Verificar vazamento na torneira do banheiro",
    "Pagar o condomínio antes do vencimento",
    "Comprar produtos de limpeza que estão acabando",
    "Limpar o ar-condicionado do quarto",
    "Conferir pressão dos pneus e nível do óleo do carro",
    "Arrumar o guarda-roupa e separar roupas sem uso",
    "Fazer lista de compras da semana pelo encarte de ofertas",
    "Varrer e passar pano na sala e nos quartos",
    "Conferir validade dos alimentos da geladeira",
    "Trocar lâmpada queimada da varanda",
    "Organizar cabos e carregadores numa caixa só",
    "Lavar roupa de cama e toalhas",
    "Conferir o que falta para a ceia de fim de ano",
    "Limpar a geladeira antes das compras do mês",
    "Deixar a casa pronta para receber visita no feriado",
  ],
};

const TIMES = ["07:30", "08:00", "09:15", "10:30", "13:00", "14:30", "16:00", "18:30", "19:45", "20:30"] as const;
const PRIORITIES: readonly TaskPriority[] = ["Alta", "Média", "Média", "Baixa", "Alta", "Média", "Baixa"];

/** Dias com 3 tarefas datadas; nos demais, 2. Total datado: 68. */
const THREE_TASK_DAYS = new Set([3, 10, 17, 24, 29, 31]);

/** Sem prazo por quadro, para completar as colunas abertas sem lotar o Hoje
 *  de atrasadas: 3 por quadro (12 no total). */
const UNDATED_PER_BOARD = 3;

const PRIORITY_RANK: Record<TaskPriority, number> = { Alta: 0, "Média": 1, Baixa: 2 };

export function createDemoData(): { boards: Board[]; tasks: Task[] } {
  const base = Date.UTC(2026, 10, 30, 12, 0, 0); // 30/11/2026, só p/ carimbos
  const boards: Board[] = BOARD_DEFS.map((b, i) => ({
    ...b,
    order: i,
    createdAt: base,
    updatedAt: base,
  }));

  // 1) Esqueleto datado: 1–31/12/2026, 2–3 por dia, quadro por índice global
  //    (17 datadas por quadro). Dia 31: exatamente 3.
  interface Entry {
    day: number;
    boardIndex: number;
    boardOrdinal: number;
    status: TaskStatus;
  }
  const entries: Entry[] = [];
  const cursor = [0, 0, 0, 0];
  for (let day = 1; day <= 31; day += 1) {
    const perDay = THREE_TASK_DAYS.has(day) ? 3 : 2;
    for (let slot = 0; slot < perDay; slot += 1) {
      const boardIndex = entries.length % BOARD_DEFS.length;
      entries.push({ day, boardIndex, boardOrdinal: cursor[boardIndex]++, status: "Feito" });
    }
  }

  // 2) Arquivo: 3 por quadro, sempre no passado (posições 2, 6 e 10).
  for (const e of entries) {
    if (e.boardOrdinal === 2 || e.boardOrdinal === 6 || e.boardOrdinal === 10) {
      e.status = "Arquivo";
    }
  }

  // 3) Abertas datadas: só 4 no total — 2 no dia 31 (quadros diferentes) e
  //    2 atrasadas deliberadas de 28–30/12, uma para cada quadro restante.
  //    Assim o Hoje não lota de atrasadas; o resto das colunas abertas vem
  //    das sem prazo. Status complementa a divisão das sem prazo (passo 4),
  //    fechando cada quadro com A fazer=2 e Fazendo=2.
  const openStatusFor = (boardIndex: number): TaskStatus =>
    boardIndex % 2 === 0 ? "Fazendo" : "A fazer";
  const day31 = entries.filter((e) => e.day === 31);
  const covered = new Set<number>();
  for (const e of day31.slice(0, 2)) {
    e.status = openStatusFor(e.boardIndex);
    covered.add(e.boardIndex);
  }
  for (let b = 0; b < BOARD_DEFS.length; b += 1) {
    if (covered.has(b)) continue;
    const e = entries.find((x) => x.boardIndex === b && x.day >= 28 && x.day <= 30);
    if (e) e.status = openStatusFor(b);
  }
  // 1–27/12 fica só Feito/Arquivo; 28–31 fecha com 6 Feito e 4 abertas.

  // 4) Monta as tarefas datadas (array cronológico) e depois as sem prazo.
  const tasks: Task[] = [];
  let seq = 0;
  const push = (
    boardIndex: number,
    name: string,
    status: TaskStatus,
    dueDate: string | undefined,
    day: number | undefined,
  ) => {
    const index = seq;
    seq += 1;
    const stamp = base + index * 60_000;
    // Conclusão em horário local variado (09h–19h59, Fortaleza = UTC-3).
    const doneHourLocal = 9 + ((index * 5) % 11);
    const doneMinute = (index * 13) % 60;
    tasks.push({
      id: `demo-task-${String(index + 1).padStart(3, "0")}`,
      boardId: BOARD_DEFS[boardIndex].id,
      name,
      status,
      // Prioridade em ~80% das tarefas.
      priority: index % 5 === 4 ? undefined : PRIORITIES[index % PRIORITIES.length],
      dueDate,
      dueTime: dueDate && index % 7 !== 3 ? TIMES[index % TIMES.length] : undefined,
      notes: index % 6 === 2 ? "Dado fictício para testar o visual." : undefined,
      order: 0, // preenchido no passo 5
      completedAt:
        status === "Feito" && day !== undefined
          ? Date.UTC(2026, 11, day, doneHourLocal + 3, doneMinute)
          : undefined,
      createdAt: stamp,
      updatedAt: stamp,
    });
  };

  for (const e of entries) {
    const board = BOARD_DEFS[e.boardIndex];
    push(
      e.boardIndex,
      NAMES[board.id][e.boardOrdinal],
      e.status,
      `2026-12-${String(e.day).padStart(2, "0")}`,
      e.day,
    );
  }

  // Sem prazo: nomes restantes do quadro (sem repetir), abertas divididas
  // A/A/F nos quadros pares e A/F/F nos ímpares.
  for (let b = 0; b < BOARD_DEFS.length; b += 1) {
    const board = BOARD_DEFS[b];
    const statuses: TaskStatus[] =
      b % 2 === 0 ? ["A fazer", "A fazer", "Fazendo"] : ["A fazer", "Fazendo", "Fazendo"];
    for (let i = 0; i < UNDATED_PER_BOARD; i += 1) {
      push(b, NAMES[board.id][cursor[b] + i], statuses[i], undefined, undefined);
    }
  }

  // 5) order por quadro+status: abertas por urgência (prazo mais antigo
  //    primeiro, sem prazo por último; desempate por prioridade e horário),
  //    Feito/Arquivo do mais recente para o mais antigo.
  for (const board of boards) {
    for (const status of ["A fazer", "Fazendo", "Feito", "Arquivo"] as const) {
      const group = tasks.filter((t) => t.boardId === board.id && t.status === status);
      group.sort((a, b) => {
        if (status === "A fazer" || status === "Fazendo") {
          const dateCmp = (a.dueDate ?? "9999-12-31").localeCompare(b.dueDate ?? "9999-12-31");
          if (dateCmp !== 0) return dateCmp;
          const prioCmp =
            (a.priority ? PRIORITY_RANK[a.priority] : 3) -
            (b.priority ? PRIORITY_RANK[b.priority] : 3);
          if (prioCmp !== 0) return prioCmp;
          return (a.dueTime ?? "99:99").localeCompare(b.dueTime ?? "99:99");
        }
        return (b.dueDate ?? "").localeCompare(a.dueDate ?? "");
      });
      group.forEach((t, i) => {
        t.order = i;
      });
    }
  }

  return { boards, tasks };
}
