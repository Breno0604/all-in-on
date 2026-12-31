import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "convex/react";
import { anyApi } from "convex/server";
import { isConvexEnabled } from "./convex";
// TEMPORÁRIO: dados fictícios de dezembro/2026, só no motor local.
// Remoção: ver instruções no topo de demoData.ts.
import { createDemoData } from "./demoData";
import {
  toggleDone,
  withStatus,
  type TaskLike,
  type TaskPriority,
  type TaskStatus,
} from "../../features/tasks/model";
import type {
  CustomColumn,
  CustomColumnInput,
  CustomValue,
} from "../../features/table/types";

/**
 * Camada de dados única do app.
 *
 * Com `VITE_CONVEX_URL` no build: queries/mutations do Convex via `anyApi`
 * (sem depender de `convex/_generated`, que só existe após `npx convex dev`
 * na conta do Breno). Sem a variável: estado local em memória, mesma
 * semântica — desenvolvimento e testes nunca quebram. Temporariamente o
 * motor local nasce com os dados fictícios de `demoData.ts` (dezembro/2026)
 * para refinar o visual; o Convex nunca recebe esses dados.
 *
 * As visões não sabem qual motor está ativo; só recebem dados e ações.
 */

export interface Board {
  id: string;
  name: string;
  color: string;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export interface Task extends TaskLike {
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface TaskPatch {
  name?: string;
  status?: TaskStatus;
  priority?: TaskPriority | null;
  dueDate?: string | null;
  dueTime?: string | null;
  notes?: string | null;
  order?: number;
  boardId?: string;
}

export type ValuesMap = Record<string, Record<string, CustomValue | null>>;

/** Valor personalizado na forma gravada, para exportação completa. */
export interface RawValue {
  _id: string;
  taskId: string;
  columnId: string;
  textValue?: string;
  numberValue?: number;
  dateValue?: string;
  choiceValue?: string;
  createdAt: number;
  updatedAt: number;
}

export interface AppData {
  mode: "convex" | "local";
  loading: boolean;
  error: string | null;
  boards: Board[];
  tasks: Task[];
  columns: CustomColumn[];
  values: ValuesMap;
  rawValues: RawValue[];
  createBoard: (input: { name: string; color: string }) => Promise<string>;
  updateBoard: (id: string, input: { name: string; color: string }) => void;
  deleteBoard: (id: string) => void;
  createTask: (input: {
    boardId: string;
    name: string;
    status: TaskStatus;
    dueDate?: string;
  }) => void;
  updateTask: (id: string, patch: TaskPatch) => void;
  toggleTaskDone: (task: Task) => void;
  moveTask: (taskId: string, status: TaskStatus, index: number) => void;
  deleteTask: (id: string) => void;
  createColumn: (input: CustomColumnInput) => void;
  deleteColumn: (id: string) => void;
  setCell: (taskId: string, column: CustomColumn, value: CustomValue | null) => void;
}

/* ---------- formas cruas vindas do Convex ---------- */

interface BoardDoc extends Omit<Board, "id"> { _id: string }
interface TaskDoc extends Omit<Task, "id"> { _id: string }
interface ColumnDoc extends Omit<CustomColumn, "id"> {
  _id: string;
  createdAt: number;
  updatedAt: number;
}

function valueFromDoc(doc: RawValue): CustomValue | null {
  if (doc.textValue !== undefined) return { kind: "text", value: doc.textValue };
  if (doc.numberValue !== undefined) return { kind: "number", value: doc.numberValue };
  if (doc.dateValue !== undefined) return { kind: "date", value: doc.dateValue };
  if (doc.choiceValue !== undefined) return { kind: "choice", value: doc.choiceValue };
  return null;
}

function valuesMapFrom(raw: RawValue[]): ValuesMap {
  const map: ValuesMap = {};
  for (const doc of raw) {
    const value = valueFromDoc(doc);
    if (value) (map[doc.taskId] ??= {})[doc.columnId] = value;
  }
  return map;
}

function fieldsFromValue(value: CustomValue | null) {
  if (!value) return {};
  return value.kind === "text"
    ? { textValue: value.value }
    : value.kind === "number"
      ? { numberValue: value.value }
      : value.kind === "date"
        ? { dateValue: value.value }
        : { choiceValue: value.value };
}

/** Ordem fracionária para inserir na posição `index` da coluna destino. */
function orderForMove(tasks: Task[], taskId: string, status: TaskStatus, index: number) {
  const moved = tasks.find((t) => t.id === taskId);
  if (!moved) return null;
  const column = tasks
    .filter((t) => t.id !== taskId && t.boardId === moved.boardId && t.status === status)
    .sort((a, b) => a.order - b.order);
  const before = column[index - 1]?.order ?? (column[0] ? column[0].order - 1 : 0);
  const after = column[index]?.order ?? before + 2;
  return (before + after) / 2;
}

/* ---------- motor Convex ---------- */

function useConvexAppData(): AppData {
  const [error, setError] = useState<string | null>(null);
  const boardDocs = useQuery(anyApi.boards.list, {}) as BoardDoc[] | undefined;
  const taskDocs = useQuery(anyApi.tasks.listAll, {}) as TaskDoc[] | undefined;
  const columnDocs = useQuery(anyApi.columns.listAll, {}) as ColumnDoc[] | undefined;
  const valueDocs = useQuery(anyApi.columns.valuesAll, {}) as RawValue[] | undefined;

  const createBoardM = useMutation(anyApi.boards.create);
  const updateBoardM = useMutation(anyApi.boards.update);
  const removeBoardM = useMutation(anyApi.boards.remove);
  const createTaskM = useMutation(anyApi.tasks.create);
  const updateTaskM = useMutation(anyApi.tasks.update);
  const removeTaskM = useMutation(anyApi.tasks.remove);
  const createColumnM = useMutation(anyApi.columns.create);
  const removeColumnM = useMutation(anyApi.columns.remove);
  const setValueM = useMutation(anyApi.columns.setValue);

  const boards = useMemo<Board[]>(
    () => (boardDocs ?? []).map(({ _id, ...rest }) => ({ id: _id, ...rest })),
    [boardDocs],
  );
  const tasks = useMemo<Task[]>(
    () => (taskDocs ?? []).map(({ _id, ...rest }) => ({ id: _id, ...rest })),
    [taskDocs],
  );
  const columns = useMemo<CustomColumn[]>(
    () =>
      (columnDocs ?? []).map(({ _id, createdAt: _c, updatedAt: _u, ...rest }) => ({
        id: _id,
        ...rest,
      })),
    [columnDocs],
  );
  const rawValues = useMemo(() => valueDocs ?? [], [valueDocs]);
  const values = useMemo(() => valuesMapFrom(rawValues), [rawValues]);

  const run = useCallback((work: Promise<unknown>) => {
    work.then(
      () => setError(null),
      (e: unknown) =>
        setError(e instanceof Error ? e.message : "Não foi possível salvar. Tente de novo."),
    );
  }, []);

  return {
    mode: "convex",
    loading:
      boardDocs === undefined ||
      taskDocs === undefined ||
      columnDocs === undefined ||
      valueDocs === undefined,
    error,
    boards,
    tasks,
    columns,
    values,
    rawValues,
    createBoard: async (input) => {
      const id = (await createBoardM({ ...input, order: boards.length })) as string;
      return id;
    },
    updateBoard: (id, input) => run(updateBoardM({ id, ...input })),
    deleteBoard: (id) => run(removeBoardM({ id })),
    createTask: (input) =>
      run(createTaskM({ ...input, order: tasks.length })),
    updateTask: (id, patch) => run(updateTaskM({ id, ...patch })),
    toggleTaskDone: (task) =>
      run(updateTaskM({ id: task.id, status: toggleDone(task, Date.now()).status })),
    moveTask: (taskId, status, index) => {
      const order = orderForMove(tasks, taskId, status, index);
      if (order !== null) run(updateTaskM({ id: taskId, status, order }));
    },
    deleteTask: (id) => run(removeTaskM({ id })),
    createColumn: (input) => run(createColumnM({ ...input })),
    deleteColumn: (id) => run(removeColumnM({ id })),
    setCell: (taskId, column, value) =>
      run(setValueM({ taskId, columnId: column.id, ...fieldsFromValue(value) })),
  };
}

/* ---------- motor local (fallback sem Convex) ---------- */

function useLocalAppData(): AppData {
  // TEMPORÁRIO (demoData.ts): nasce com dezembro/2026 fictício.
  // Para remover, voltar para useState<Board[]>([]) / useState<Task[]>([]).
  const [boards, setBoards] = useState<Board[]>(() => createDemoData().boards);
  const [tasks, setTasks] = useState<Task[]>(() => createDemoData().tasks);
  const [columns, setColumns] = useState<CustomColumn[]>([]);
  const [values, setValues] = useState<ValuesMap>({});

  const rawValues = useMemo<RawValue[]>(
    () =>
      Object.entries(values).flatMap(([taskId, byColumn]) =>
        Object.entries(byColumn)
          .filter(([, v]) => v !== null)
          .map(([columnId, v]) => ({
            _id: `${taskId}:${columnId}`,
            taskId,
            columnId,
            ...fieldsFromValue(v),
            createdAt: 0,
            updatedAt: 0,
          })),
      ),
    [values],
  );

  const patchLocal = useCallback((id: string, patch: TaskPatch) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        let next = patch.status ? withStatus(t, patch.status, Date.now()) : t;
        next = {
          ...next,
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.boardId !== undefined ? { boardId: patch.boardId } : {}),
          ...(patch.order !== undefined ? { order: patch.order } : {}),
          priority: patch.priority === null ? undefined : (patch.priority ?? next.priority),
          dueDate: patch.dueDate === null ? undefined : (patch.dueDate ?? next.dueDate),
          dueTime: patch.dueTime === null ? undefined : (patch.dueTime ?? next.dueTime),
          notes: patch.notes === null ? undefined : (patch.notes ?? next.notes),
          updatedAt: Date.now(),
        };
        return next;
      }),
    );
  }, []);

  return {
    mode: "local",
    loading: false,
    error: null,
    boards,
    tasks,
    columns,
    values,
    rawValues,
    createBoard: async (input) => {
      const now = Date.now();
      const board: Board = {
        id: crypto.randomUUID(),
        ...input,
        order: boards.length,
        createdAt: now,
        updatedAt: now,
      };
      setBoards([...boards, board]);
      return board.id;
    },
    updateBoard: (id, input) =>
      setBoards(boards.map((b) => (b.id === id ? { ...b, ...input, updatedAt: Date.now() } : b))),
    deleteBoard: (id) => {
      setBoards(boards.filter((b) => b.id !== id));
      setTasks(tasks.filter((t) => t.boardId !== id));
      setColumns(columns.filter((c) => c.boardId !== id));
    },
    createTask: (input) => {
      const now = Date.now();
      setTasks([
        ...tasks,
        {
          id: crypto.randomUUID(),
          ...input,
          order: tasks.length,
          completedAt: input.status === "Feito" ? now : undefined,
          createdAt: now,
          updatedAt: now,
        },
      ]);
    },
    updateTask: patchLocal,
    toggleTaskDone: (task) =>
      setTasks((prev) =>
        prev.map((t) =>
          t.id === task.id ? { ...toggleDone(t, Date.now()), updatedAt: Date.now() } : t,
        ),
      ),
    moveTask: (taskId, status, index) => {
      const order = orderForMove(tasks, taskId, status, index);
      if (order !== null) patchLocal(taskId, { status, order });
    },
    deleteTask: (id) => setTasks(tasks.filter((t) => t.id !== id)),
    createColumn: (input) => setColumns([...columns, { ...input, id: crypto.randomUUID() }]),
    deleteColumn: (id) => setColumns(columns.filter((c) => c.id !== id)),
    setCell: (taskId, column, value) =>
      setValues({ ...values, [taskId]: { ...values[taskId], [column.id]: value } }),
  };
}

const AppDataContext = createContext<AppData | null>(null);

function ConvexDataProvider({ children }: { children: ReactNode }) {
  const data = useConvexAppData();
  return <AppDataContext.Provider value={data}>{children}</AppDataContext.Provider>;
}

function LocalDataProvider({ children }: { children: ReactNode }) {
  const data = useLocalAppData();
  return <AppDataContext.Provider value={data}>{children}</AppDataContext.Provider>;
}

/** Escolhe o motor uma vez: Convex com URL no build, local sem ela. */
export function AppDataProvider({ children }: { children: ReactNode }) {
  return isConvexEnabled ? (
    <ConvexDataProvider>{children}</ConvexDataProvider>
  ) : (
    <LocalDataProvider>{children}</LocalDataProvider>
  );
}

export function useAppData(): AppData {
  const data = useContext(AppDataContext);
  if (!data) throw new Error("useAppData fora de AppDataProvider");
  return data;
}
