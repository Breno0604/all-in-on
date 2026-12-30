import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "./Button";

interface ViewErrorBoundaryProps {
  children: ReactNode;
  label: string;
}

interface ViewErrorBoundaryState {
  failed: boolean;
}

/** Evita que uma falha ao baixar um chunk derrube o aplicativo inteiro. */
export class ViewErrorBoundary extends Component<
  ViewErrorBoundaryProps,
  ViewErrorBoundaryState
> {
  state: ViewErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ViewErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`Falha ao carregar ${this.props.label}`, error, info);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="empty" role="alert">
        <p>Não foi possível carregar {this.props.label}. Confira a conexão.</p>
        <Button onClick={() => window.location.reload()}>Tentar novamente</Button>
      </section>
    );
  }
}
