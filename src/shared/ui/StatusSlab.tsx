import type { HTMLAttributes } from "react";
import "../styles/tokens.css";

export type TaskStatus =
  "A fazer" | "Fazendo" | "Feito" | "Arquivo" | "Travado";

const statusClass: Record<TaskStatus, string> = {
  "A fazer": "ui-status-slab--todo",
  Fazendo: "ui-status-slab--doing",
  Feito: "ui-status-slab--done",
  Arquivo: "ui-status-slab--archived",
  Travado: "ui-status-slab--stuck",
};

export interface StatusSlabProps extends HTMLAttributes<HTMLSpanElement> {
  status: TaskStatus;
}

export function StatusSlab({ status, className, ...props }: StatusSlabProps) {
  const classes = ["ui-status-slab", statusClass[status], className ?? ""]
    .filter(Boolean)
    .join(" ");

  return (
    <span {...props} className={classes}>
      {status}
    </span>
  );
}
