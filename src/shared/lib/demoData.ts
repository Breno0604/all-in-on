import type { TaskPriority, TaskStatus } from "../../features/tasks/model";
import type { Board, Task } from "./useAppData";

/**
 * DADOS FICTÍCIOS TEMPORÁRIOS — dezembro/2026 inteiro, para refinar o visual
 * com o app cheio (pedido do Breno em 31/12/2026; ampliado no mesmo dia para
 * 800 tarefas, 10x o conjunto inicial de 80, todas datadas em dezembro).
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

/**
 * Nomes realistas da rotina, sem pessoas reais e sem repetir: cada quadro
 * combina 8 ações com 25 assuntos da sua área (8 × 25 = 200 nomes únicos
 * por quadro, 800 no conjunto). Alguns ganham um complemento longo de
 * propósito, para testar corte/quebra de texto nos cartões.
 */
const NAME_PARTS: Record<BoardId, { actions: readonly string[]; subjects: readonly string[] }> = {
  "demo-board-trabalho": {
    actions: [
      "Conferir",
      "Revisar",
      "Organizar",
      "Priorizar",
      "Atualizar",
      "Registrar",
      "Acompanhar",
      "Separar",
    ],
    subjects: [
      "retornos de ordens de serviço",
      "ordens de desligamento pendentes",
      "trocas de medidor registradas",
      "ligações novas aguardando vistoria",
      "ordens devolvidas sem foto do medidor",
      "telemetria dos medidores de média tensão",
      "roteiro de visitas por município",
      "divergências entre retorno e sistema",
      "relatório semanal de serviços executados",
      "apontamentos de campo em duplicidade",
      "prazos das ordens mais antigas em aberto",
      "material das equipes antes da saída",
      "programação das equipes para a semana seguinte",
      "base de serviços exportada com os filtros do dia",
      "chamados pendentes de instalação",
      "revisitas de pontos com acesso impedido",
      "ordens separadas por tipo de serviço",
      "pendências de ligação nova por bairro",
      "retornos recebidos das equipes pelo WhatsApp",
      "planilha de acompanhamento das equipes",
      "ordens vencidas aguardando retorno",
      "registros de medição de clientes de média tensão",
      "escala de atendimento do fim de semana",
      "resumo mensal para a coordenação",
      "prioridades do dia seguinte das equipes",
    ],
  },
  "demo-board-estudos": {
    actions: [
      "Estudar",
      "Revisar",
      "Praticar",
      "Resumir",
      "Mapear",
      "Anotar",
      "Reforçar",
      "Consolidar",
    ],
    subjects: [
      "componentes e props no React",
      "estado e efeitos no React",
      "consultas e mutações no Convex",
      "publicação no Cloudflare Workers",
      "testes unitários com Vitest",
      "formulários e validação no front-end",
      "acessibilidade de foco e contraste",
      "banco de dados e índices",
      "vocabulário de inglês do trabalho",
      "pronúncia das expressões do capítulo",
      "leitura de documentação em inglês",
      "frases de inglês sobre a rotina",
      "lição do curso de robótica",
      "anotações da aula de TypeScript",
      "erros anotados nos projetos anteriores",
      "lógica de programação com exercícios curtos",
      "estrutura de pastas do projeto all-in-on",
      "tipos e interfaces no TypeScript",
      "rotas e navegação em aplicações web",
      "cache e desempenho no celular",
      "segurança de login e sessões",
      "história em inglês da semana",
      "expressões comuns do inglês falado",
      "planejamento da semana de estudos",
      "revisão geral antes de fechar o ano",
    ],
  },
  "demo-board-pessoal": {
    actions: [
      "Planejar",
      "Revisar",
      "Organizar",
      "Conferir",
      "Retomar",
      "Ajustar",
      "Registrar",
      "Reservar tempo para",
    ],
    subjects: [
      "treino de força em casa",
      "caminhada no fim da tarde",
      "horário de dormir da semana",
      "respiração guiada de dez minutos",
      "gastos e sobra do mês",
      "revisão programada do carro",
      "documentos da pasta pessoal",
      "ligação para a família no fim de semana",
      "refeições e lista de compras da semana",
      "vencimento do financiamento do carro",
      "alongamento depois do trabalho",
      "fotos e espaço livre do celular",
      "metas do ano que ficaram para trás",
      "podcasts salvos para a caminhada",
      "treino de pernas e costas",
      "plano de celular e fim da promoção",
      "descanso sem tela à noite",
      "assinaturas que quase não uso",
      "mochila e roupa do dia seguinte",
      "balanço do ano e planos do próximo",
      "consulta e exames de rotina",
      "leitura antes de dormir",
      "tempo livre sem compromisso no sábado",
      "senhas guardadas no cofre seguro",
      "caminhada leve depois do almoço",
    ],
  },
  "demo-board-casa": {
    actions: [
      "Organizar",
      "Conferir",
      "Revisar",
      "Separar",
      "Arrumar",
      "Verificar",
      "Planejar",
      "Priorizar",
    ],
    subjects: [
      "cozinha e despensa da casa",
      "área de serviço e itens para doar",
      "conta de energia e comprovante",
      "filtro do purificador de água",
      "torneira do banheiro com vazamento",
      "condomínio antes do vencimento",
      "produtos de limpeza que estão acabando",
      "ar-condicionado do quarto",
      "pneus e óleo do carro",
      "guarda-roupa e roupas sem uso",
      "lista de compras pelo encarte de ofertas",
      "sala e quartos antes do fim de semana",
      "validade dos alimentos da geladeira",
      "lâmpada queimada da varanda",
      "cabos e carregadores guardados",
      "roupa de cama e toalhas",
      "itens que faltam para a ceia",
      "geladeira antes das compras do mês",
      "casa para receber visita no feriado",
      "banheiro e box depois do banho",
      "varanda e plantas da janela",
      "despensa e potes de mantimentos",
      "lixo reciclável acumulado na área",
      "roupas lavadas para passar e guardar",
      "cantinho de trabalho em casa",
    ],
  },
};

const TIMES = ["07:30", "08:00", "09:15", "10:30", "13:00", "14:30", "16:00", "18:30", "19:45", "20:30"] as const;
const PRIORITIES: readonly TaskPriority[] = ["Alta", "Média", "Média", "Baixa", "Alta", "Média", "Baixa"];

/** 800 tarefas em 31 dias: 25 dias com 26 e 6 dias com 25 (25×26 + 6×25). */
const LIGHT_DAYS = new Set([5, 10, 15, 20, 25, 30]);

const TASKS_PER_BOARD = 200;
/** Abertas por quadro (A fazer 20 + Fazendo 20), concentradas no fim do mês. */
const OPEN_PER_BOARD = 40;

const PRIORITY_RANK: Record<TaskPriority, number> = { Alta: 0, "Média": 1, Baixa: 2 };

/** Nome único do quadro: permuta determinística das 200 combinações
 *  ação×assunto (passo 37, coprimo com 200) para não agrupar nomes parecidos
 *  em dias vizinhos. */
function demoName(boardId: BoardId, boardOrdinal: number): string {
  const { actions, subjects } = NAME_PARTS[boardId];
  const combo = (boardOrdinal * 37) % TASKS_PER_BOARD;
  const action = actions[Math.floor(combo / subjects.length)];
  const subject = subjects[combo % subjects.length];
  const base = `${action} ${subject}`;
  // Alguns nomes longos de propósito (5 por quadro).
  return combo % 41 === 0 ? `${base}, com calma e conferindo item por item` : base;
}

export function createDemoData(): { boards: Board[]; tasks: Task[] } {
  const base = Date.UTC(2026, 10, 30, 12, 0, 0); // 30/11/2026, só p/ carimbos
  const boards: Board[] = BOARD_DEFS.map((b, i) => ({
    ...b,
    order: i,
    createdAt: base,
    updatedAt: base,
  }));

  // 1) Esqueleto datado: 1–31/12/2026, 25–26 por dia, quadro por índice
  //    global (200 por quadro). Array geral cronológico.
  interface Entry {
    day: number;
    boardIndex: number;
    boardOrdinal: number;
    status: TaskStatus;
  }
  const entries: Entry[] = [];
  const cursor = [0, 0, 0, 0];
  for (let day = 1; day <= 31; day += 1) {
    const perDay = LIGHT_DAYS.has(day) ? 25 : 26;
    for (let slot = 0; slot < perDay; slot += 1) {
      const boardIndex = entries.length % BOARD_DEFS.length;
      entries.push({ day, boardIndex, boardOrdinal: cursor[boardIndex]++, status: "Feito" });
    }
  }

  // 2) Status por quadro, mesma proporção do conjunto inicial:
  //    Feito 130, Arquivo 30, A fazer 20, Fazendo 20.
  //    As 40 abertas de cada quadro são as suas últimas 40 tarefas do mês
  //    (concentração máxima no fim de dezembro, alternando A fazer/Fazendo);
  //    Arquivo espalhado entre as 160 primeiras; o resto é Feito.
  for (const e of entries) {
    if (e.boardOrdinal >= TASKS_PER_BOARD - OPEN_PER_BOARD) {
      e.status = e.boardOrdinal % 2 === 0 ? "A fazer" : "Fazendo";
    } else if (e.boardOrdinal % 16 === 3 || e.boardOrdinal % 16 === 8 || e.boardOrdinal % 16 === 13) {
      e.status = "Arquivo";
    }
  }

  // 3) Monta as tarefas.
  const tasks: Task[] = entries.map((e, index) => {
    const board = BOARD_DEFS[e.boardIndex];
    const stamp = base + index * 60_000;
    // Conclusão em horário local variado (08h–19h59, Fortaleza = UTC-3).
    const doneHourLocal = 8 + ((index * 7) % 12);
    const doneMinute = (index * 17) % 60;
    return {
      id: `demo-task-${String(index + 1).padStart(4, "0")}`,
      boardId: board.id,
      name: demoName(board.id, e.boardOrdinal),
      status: e.status,
      // Prioridade em 80% das tarefas.
      priority: index % 5 === 4 ? undefined : PRIORITIES[index % PRIORITIES.length],
      dueDate: `2026-12-${String(e.day).padStart(2, "0")}`,
      // Horário em 85% das tarefas (~15% sem horário).
      dueTime: index % 20 === 3 || index % 20 === 10 || index % 20 === 17
        ? undefined
        : TIMES[index % TIMES.length],
      notes: index % 6 === 2 ? "Dado fictício para testar o visual." : undefined,
      order: 0, // preenchido no passo 4
      completedAt:
        e.status === "Feito"
          ? Date.UTC(2026, 11, e.day, doneHourLocal + 3, doneMinute)
          : undefined,
      createdAt: stamp,
      updatedAt: stamp,
    };
  });

  // 4) order por quadro+status: abertas por urgência (prazo mais antigo
  //    primeiro; desempate por prioridade e horário), Feito/Arquivo do
  //    mais recente para o mais antigo.
  for (const board of boards) {
    for (const status of ["A fazer", "Fazendo", "Feito", "Arquivo"] as const) {
      const group = tasks.filter((t) => t.boardId === board.id && t.status === status);
      group.sort((a, b) => {
        if (status === "A fazer" || status === "Fazendo") {
          const dateCmp = (a.dueDate ?? "").localeCompare(b.dueDate ?? "");
          if (dateCmp !== 0) return dateCmp;
          const prioCmp =
            (a.priority ? PRIORITY_RANK[a.priority] : 3) -
            (b.priority ? PRIORITY_RANK[b.priority] : 3);
          if (prioCmp !== 0) return prioCmp;
          return (a.dueTime ?? "99:99").localeCompare(b.dueTime ?? "99:99");
        }
        const dateCmp = (b.dueDate ?? "").localeCompare(a.dueDate ?? "");
        if (dateCmp !== 0) return dateCmp;
        return a.id.localeCompare(b.id);
      });
      group.forEach((t, i) => {
        t.order = i;
      });
    }
  }

  return { boards, tasks };
}
