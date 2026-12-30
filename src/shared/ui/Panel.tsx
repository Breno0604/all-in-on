import type { HTMLAttributes, ReactNode } from "react";
import "../styles/tokens.css";

export type PanelVariant = "default" | "muted" | "elevated";

export interface PanelProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  variant?: PanelVariant;
  flushBody?: boolean;
  children: ReactNode;
}

export function Panel({
  title,
  description,
  actions,
  variant = "default",
  flushBody = false,
  className,
  children,
  ...props
}: PanelProps) {
  const classes = [
    "ui-panel",
    variant !== "default" ? `ui-panel--${variant}` : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");
  const hasHeader =
    title !== undefined || description !== undefined || actions !== undefined;

  return (
    <section {...props} className={classes}>
      {hasHeader ? (
        <header className="ui-panel__header">
          <div className="ui-panel__heading">
            {title !== undefined ? (
              <h2 className="ui-panel__title">{title}</h2>
            ) : null}
            {description !== undefined ? (
              <p className="ui-panel__description">{description}</p>
            ) : null}
          </div>
          {actions !== undefined ? (
            <div className="ui-panel__actions">{actions}</div>
          ) : null}
        </header>
      ) : null}
      <div
        className={
          flushBody ? "ui-panel__body ui-panel__body--flush" : "ui-panel__body"
        }
      >
        {children}
      </div>
    </section>
  );
}
