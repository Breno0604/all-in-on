import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireAuth } from "./lib/auth";
import { assertFiniteOrder, cleanColor, cleanName } from "./lib/validation";

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireAuth(ctx);
    return await ctx.db.query("boards").withIndex("by_order").collect();
  },
});

async function assertUniqueName(
  ctx: Parameters<Parameters<typeof mutation>[0]["handler"]>[0],
  name: string,
  exceptId?: string,
) {
  const boards = await ctx.db.query("boards").collect();
  const clash = boards.some(
    (b) => b._id !== exceptId && b.name.toLowerCase() === name.toLowerCase(),
  );
  if (clash) throw new Error("Já existe um quadro com esse nome");
}

export const create = mutation({
  args: { name: v.string(), color: v.string(), order: v.number() },
  handler: async (ctx, args) => {
    await requireAuth(ctx);
    const name = cleanName(args.name, 60, "Nome do quadro");
    await assertUniqueName(ctx, name);
    assertFiniteOrder(args.order);
    const now = Date.now();
    return await ctx.db.insert("boards", {
      name,
      color: cleanColor(args.color),
      order: args.order,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const update = mutation({
  args: {
    id: v.id("boards"),
    name: v.optional(v.string()),
    color: v.optional(v.string()),
    order: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAuth(ctx);
    const board = await ctx.db.get(args.id);
    if (!board) throw new Error("Quadro não encontrado");
    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (args.name !== undefined) {
      patch.name = cleanName(args.name, 60, "Nome do quadro");
      await assertUniqueName(ctx, patch.name as string, args.id);
    }
    if (args.color !== undefined) patch.color = cleanColor(args.color);
    if (args.order !== undefined) {
      assertFiniteOrder(args.order);
      patch.order = args.order;
    }
    await ctx.db.patch(args.id, patch);
  },
});

export const remove = mutation({
  args: { id: v.id("boards") },
  handler: async (ctx, args) => {
    await requireAuth(ctx);
    const board = await ctx.db.get(args.id);
    if (!board) throw new Error("Quadro não encontrado");
    const tasks = await ctx.db
      .query("tasks")
      .withIndex("by_board_status_order", (q) => q.eq("boardId", args.id))
      .collect();
    for (const task of tasks) {
      const values = await ctx.db
        .query("customValues")
        .withIndex("by_task", (q) => q.eq("taskId", task._id))
        .collect();
      for (const value of values) await ctx.db.delete(value._id);
      await ctx.db.delete(task._id);
    }
    const columns = await ctx.db
      .query("customColumns")
      .withIndex("by_board_order", (q) => q.eq("boardId", args.id))
      .collect();
    for (const column of columns) {
      const values = await ctx.db
        .query("customValues")
        .withIndex("by_column", (q) => q.eq("columnId", column._id))
        .collect();
      for (const value of values) await ctx.db.delete(value._id);
      await ctx.db.delete(column._id);
    }
    await ctx.db.delete(args.id);
  },
});
