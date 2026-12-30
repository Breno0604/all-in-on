import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireAuth } from "./lib/auth";
import {
  assertDate,
  assertFiniteOrder,
  cleanName,
  cleanOptions,
} from "./lib/validation";
import { columnTypeValidator } from "./schema";

export const listByBoard = query({
  args: { boardId: v.id("boards") },
  handler: async (ctx, args) => {
    await requireAuth(ctx);
    return await ctx.db
      .query("customColumns")
      .withIndex("by_board_order", (q) => q.eq("boardId", args.boardId))
      .collect();
  },
});

export const listAll = query({
  args: {},
  handler: async (ctx) => {
    await requireAuth(ctx);
    return await ctx.db.query("customColumns").collect();
  },
});

export const valuesAll = query({
  args: {},
  handler: async (ctx) => {
    await requireAuth(ctx);
    return await ctx.db.query("customValues").collect();
  },
});

export const valuesByBoard = query({
  args: { boardId: v.id("boards") },
  handler: async (ctx, args) => {
    await requireAuth(ctx);
    const columns = await ctx.db
      .query("customColumns")
      .withIndex("by_board_order", (q) => q.eq("boardId", args.boardId))
      .collect();
    const all = [];
    for (const column of columns) {
      const values = await ctx.db
        .query("customValues")
        .withIndex("by_column", (q) => q.eq("columnId", column._id))
        .collect();
      all.push(...values);
    }
    return all;
  },
});

export const create = mutation({
  args: {
    boardId: v.id("boards"),
    name: v.string(),
    type: columnTypeValidator,
    options: v.optional(v.array(v.string())),
    order: v.number(),
  },
  handler: async (ctx, args) => {
    await requireAuth(ctx);
    if (!(await ctx.db.get(args.boardId)))
      throw new Error("Quadro não encontrado");
    const name = cleanName(args.name, 40, "Nome da coluna");
    const siblings = await ctx.db
      .query("customColumns")
      .withIndex("by_board_order", (q) => q.eq("boardId", args.boardId))
      .collect();
    if (siblings.some((c) => c.name.toLowerCase() === name.toLowerCase()))
      throw new Error("Já existe uma coluna com esse nome neste quadro");
    assertFiniteOrder(args.order);
    const now = Date.now();
    return await ctx.db.insert("customColumns", {
      boardId: args.boardId,
      name,
      type: args.type,
      options: cleanOptions(args.type, args.options),
      order: args.order,
      createdAt: now,
      updatedAt: now,
    });
  },
});

/** Renomear, reordenar e editar opções. Tipo é imutável por premissa. */
export const update = mutation({
  args: {
    id: v.id("customColumns"),
    name: v.optional(v.string()),
    options: v.optional(v.array(v.string())),
    order: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAuth(ctx);
    const column = await ctx.db.get(args.id);
    if (!column) throw new Error("Coluna não encontrada");
    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (args.name !== undefined) {
      const name = cleanName(args.name, 40, "Nome da coluna");
      const siblings = await ctx.db
        .query("customColumns")
        .withIndex("by_board_order", (q) => q.eq("boardId", column.boardId))
        .collect();
      if (
        siblings.some(
          (c) => c._id !== args.id && c.name.toLowerCase() === name.toLowerCase(),
        )
      )
        throw new Error("Já existe uma coluna com esse nome neste quadro");
      patch.name = name;
    }
    if (args.options !== undefined) {
      const options = cleanOptions(column.type, args.options);
      // Opção em uso não some sem limpar os valores afetados.
      const values = await ctx.db
        .query("customValues")
        .withIndex("by_column", (q) => q.eq("columnId", args.id))
        .collect();
      for (const value of values) {
        if (value.choiceValue && !options?.includes(value.choiceValue))
          await ctx.db.delete(value._id);
      }
      patch.options = options;
    }
    if (args.order !== undefined) {
      assertFiniteOrder(args.order);
      patch.order = args.order;
    }
    await ctx.db.patch(args.id, patch);
  },
});

export const remove = mutation({
  args: { id: v.id("customColumns") },
  handler: async (ctx, args) => {
    await requireAuth(ctx);
    if (!(await ctx.db.get(args.id))) throw new Error("Coluna não encontrada");
    const values = await ctx.db
      .query("customValues")
      .withIndex("by_column", (q) => q.eq("columnId", args.id))
      .collect();
    for (const value of values) await ctx.db.delete(value._id);
    await ctx.db.delete(args.id);
  },
});

/** Um valor por tarefa+coluna; limpar apaga o registro. */
export const setValue = mutation({
  args: {
    taskId: v.id("tasks"),
    columnId: v.id("customColumns"),
    textValue: v.optional(v.string()),
    numberValue: v.optional(v.number()),
    dateValue: v.optional(v.string()),
    choiceValue: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAuth(ctx);
    const task = await ctx.db.get(args.taskId);
    const column = await ctx.db.get(args.columnId);
    if (!task) throw new Error("Tarefa não encontrada");
    if (!column) throw new Error("Coluna não encontrada");
    if (task.boardId !== column.boardId)
      throw new Error("Tarefa e coluna são de quadros diferentes");
    const provided = [
      args.textValue,
      args.numberValue,
      args.dateValue,
      args.choiceValue,
    ].filter((x) => x !== undefined);
    const existing = await ctx.db
      .query("customValues")
      .withIndex("by_task_column", (q) =>
        q.eq("taskId", args.taskId).eq("columnId", args.columnId),
      )
      .unique();
    if (provided.length === 0) {
      if (existing) await ctx.db.delete(existing._id);
      return;
    }
    if (provided.length > 1)
      throw new Error("Informe exatamente um valor");
    const fields = {
      textValue: undefined as string | undefined,
      numberValue: undefined as number | undefined,
      dateValue: undefined as string | undefined,
      choiceValue: undefined as string | undefined,
    };
    if (column.type === "text") {
      if (args.textValue === undefined || args.textValue.length > 500)
        throw new Error("Valor de texto até 500 caracteres");
      fields.textValue = args.textValue;
    } else if (column.type === "number") {
      if (args.numberValue === undefined || !Number.isFinite(args.numberValue))
        throw new Error("Valor numérico inválido");
      fields.numberValue = args.numberValue;
    } else if (column.type === "date") {
      if (args.dateValue === undefined) throw new Error("Informe a data");
      assertDate(args.dateValue);
      fields.dateValue = args.dateValue;
    } else {
      if (
        args.choiceValue === undefined ||
        !column.options?.includes(args.choiceValue)
      )
        throw new Error("Escolha fora das opções da coluna");
      fields.choiceValue = args.choiceValue;
    }
    const now = Date.now();
    if (existing)
      await ctx.db.patch(existing._id, { ...fields, updatedAt: now });
    else
      await ctx.db.insert("customValues", {
        taskId: args.taskId,
        columnId: args.columnId,
        ...fields,
        createdAt: now,
        updatedAt: now,
      });
  },
});
