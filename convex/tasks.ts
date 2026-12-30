import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireAuth } from "./lib/auth";
import {
  assertDate,
  assertFiniteOrder,
  assertTime,
  cleanName,
} from "./lib/validation";
import { priorityValidator, statusValidator } from "./schema";

export const listByBoard = query({
  args: { boardId: v.id("boards") },
  handler: async (ctx, args) => {
    await requireAuth(ctx);
    return await ctx.db
      .query("tasks")
      .withIndex("by_board_status_order", (q) => q.eq("boardId", args.boardId))
      .collect();
  },
});

/** Todas as tarefas: Hoje, busca, calendário e painel leem o mesmo conjunto. */
export const listAll = query({
  args: {},
  handler: async (ctx) => {
    await requireAuth(ctx);
    return await ctx.db.query("tasks").collect();
  },
});

/** Hoje e atrasadas: prazo até `today`, fora de Feito/Arquivo. */
export const todayAndOverdue = query({
  args: { today: v.string() },
  handler: async (ctx, args) => {
    await requireAuth(ctx);
    assertDate(args.today, "Hoje");
    const due = await ctx.db
      .query("tasks")
      .withIndex("by_due_status", (q) => q.lte("dueDate", args.today))
      .collect();
    return due
      .filter((t) => t.status !== "Feito" && t.status !== "Arquivo")
      .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));
  },
});

export const calendarRange = query({
  args: { from: v.string(), to: v.string() },
  handler: async (ctx, args) => {
    await requireAuth(ctx);
    assertDate(args.from, "Início");
    assertDate(args.to, "Fim");
    if (args.from > args.to) throw new Error("Intervalo invertido");
    return await ctx.db
      .query("tasks")
      .withIndex("by_due_status", (q) =>
        q.gte("dueDate", args.from).lte("dueDate", args.to),
      )
      .collect();
  },
});

function validateDue(dueDate?: string, dueTime?: string) {
  if (dueDate !== undefined) assertDate(dueDate, "Prazo");
  if (dueTime !== undefined) {
    if (dueDate === undefined)
      throw new Error("Horário só existe com prazo");
    assertTime(dueTime);
  }
}

export const create = mutation({
  args: {
    boardId: v.id("boards"),
    name: v.string(),
    status: statusValidator,
    priority: v.optional(priorityValidator),
    dueDate: v.optional(v.string()),
    dueTime: v.optional(v.string()),
    notes: v.optional(v.string()),
    order: v.number(),
  },
  handler: async (ctx, args) => {
    await requireAuth(ctx);
    if (!(await ctx.db.get(args.boardId)))
      throw new Error("Quadro não encontrado");
    validateDue(args.dueDate, args.dueTime);
    assertFiniteOrder(args.order);
    if (args.notes !== undefined && args.notes.length > 5000)
      throw new Error("Notas até 5.000 caracteres");
    const now = Date.now();
    return await ctx.db.insert("tasks", {
      boardId: args.boardId,
      name: cleanName(args.name, 160, "Nome da tarefa"),
      status: args.status,
      priority: args.priority,
      dueDate: args.dueDate,
      dueTime: args.dueTime,
      notes: args.notes,
      order: args.order,
      completedAt: args.status === "Feito" ? now : undefined,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const update = mutation({
  args: {
    id: v.id("tasks"),
    name: v.optional(v.string()),
    status: v.optional(statusValidator),
    priority: v.optional(v.union(priorityValidator, v.null())),
    dueDate: v.optional(v.union(v.string(), v.null())),
    dueTime: v.optional(v.union(v.string(), v.null())),
    notes: v.optional(v.union(v.string(), v.null())),
    order: v.optional(v.number()),
    boardId: v.optional(v.id("boards")),
  },
  handler: async (ctx, args) => {
    await requireAuth(ctx);
    const task = await ctx.db.get(args.id);
    if (!task) throw new Error("Tarefa não encontrada");
    if (args.boardId !== undefined && !(await ctx.db.get(args.boardId)))
      throw new Error("Quadro não encontrado");
    const dueDate =
      args.dueDate === undefined ? task.dueDate : (args.dueDate ?? undefined);
    const dueTime =
      args.dueTime === undefined
        ? dueDate === undefined
          ? undefined
          : task.dueTime
        : (args.dueTime ?? undefined);
    validateDue(dueDate, dueTime);
    if (args.notes != null && args.notes.length > 5000)
      throw new Error("Notas até 5.000 caracteres");
    if (args.order !== undefined) assertFiniteOrder(args.order);
    const status = args.status ?? task.status;
    const now = Date.now();
    await ctx.db.patch(args.id, {
      ...(args.name !== undefined
        ? { name: cleanName(args.name, 160, "Nome da tarefa") }
        : {}),
      ...(args.boardId !== undefined ? { boardId: args.boardId } : {}),
      status,
      priority:
        args.priority === undefined
          ? task.priority
          : (args.priority ?? undefined),
      dueDate,
      dueTime,
      notes: args.notes === undefined ? task.notes : (args.notes ?? undefined),
      ...(args.order !== undefined ? { order: args.order } : {}),
      completedAt:
        status === "Feito" ? (task.completedAt ?? now) : undefined,
      updatedAt: now,
    });
  },
});

export const remove = mutation({
  args: { id: v.id("tasks") },
  handler: async (ctx, args) => {
    await requireAuth(ctx);
    if (!(await ctx.db.get(args.id))) throw new Error("Tarefa não encontrada");
    const values = await ctx.db
      .query("customValues")
      .withIndex("by_task", (q) => q.eq("taskId", args.id))
      .collect();
    for (const value of values) await ctx.db.delete(value._id);
    await ctx.db.delete(args.id);
  },
});
