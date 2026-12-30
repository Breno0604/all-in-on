import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const statusValidator = v.union(
  v.literal("A fazer"),
  v.literal("Fazendo"),
  v.literal("Feito"),
  v.literal("Arquivo"),
);

export const priorityValidator = v.union(
  v.literal("Alta"),
  v.literal("Média"),
  v.literal("Baixa"),
);

export const columnTypeValidator = v.union(
  v.literal("text"),
  v.literal("number"),
  v.literal("date"),
  v.literal("choice"),
);

export default defineSchema({
  boards: defineTable({
    name: v.string(),
    color: v.string(),
    order: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_order", ["order"]),

  tasks: defineTable({
    boardId: v.id("boards"),
    name: v.string(),
    status: statusValidator,
    priority: v.optional(priorityValidator),
    dueDate: v.optional(v.string()),
    dueTime: v.optional(v.string()),
    notes: v.optional(v.string()),
    order: v.number(),
    completedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_board_status_order", ["boardId", "status", "order"])
    .index("by_board_due", ["boardId", "dueDate"])
    .index("by_due_status", ["dueDate", "status"])
    .index("by_status_completed", ["status", "completedAt"]),

  customColumns: defineTable({
    boardId: v.id("boards"),
    name: v.string(),
    type: columnTypeValidator,
    options: v.optional(v.array(v.string())),
    order: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_board_order", ["boardId", "order"]),

  customValues: defineTable({
    taskId: v.id("tasks"),
    columnId: v.id("customColumns"),
    textValue: v.optional(v.string()),
    numberValue: v.optional(v.number()),
    dateValue: v.optional(v.string()),
    choiceValue: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_task", ["taskId"])
    .index("by_column", ["columnId"])
    .index("by_task_column", ["taskId", "columnId"]),
});
