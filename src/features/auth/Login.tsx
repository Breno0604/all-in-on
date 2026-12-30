import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "../../shared/ui/Button";
import "./Login.css";

export interface LoginProps {
  /** Chamado após o servidor aceitar as credenciais e emitir o cookie. */
  onSuccess?: (username: string) => void;
}

type LoginResponse = { ok?: unknown; username?: unknown };

const GENERIC_ERROR = "Usuário ou senha incorretos.";
const RETRY_ERROR = "Não foi possível entrar. Tente novamente em instantes.";

export function Login({ onSuccess }: LoginProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);

  const usernameId = useId();
  const passwordId = useId();
  const errorId = useId();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      let data: LoginResponse | null = null;
      try {
        data = (await response.json()) as LoginResponse;
      } catch {
        data = null;
      }

      if (!response.ok || data?.ok !== true) {
        // Erro sempre genérico: nunca revela se foi usuário ou senha.
        setError(response.status === 401 ? GENERIC_ERROR : RETRY_ERROR);
        setPassword("");
        passwordRef.current?.focus();
        return;
      }

      setPassword("");
      onSuccess?.(typeof data.username === "string" ? data.username : username.trim());
    } catch {
      setError(RETRY_ERROR);
      setPassword("");
      passwordRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login">
      <section className="login__card" aria-labelledby="login-title">
        <p className="login__brand" aria-hidden="true">
          A
        </p>
        <h1 id="login-title" className="login__title">
          All-in-on
        </h1>
        <p className="login__subtitle">Entre para ver suas tarefas.</p>

        <form className="login__form" onSubmit={handleSubmit} noValidate>
          {error ? (
            <p id={errorId} className="login__error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="login__field">
            <label htmlFor={usernameId}>Usuário</label>
            <input
              id={usernameId}
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              value={username}
              disabled={submitting}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              onChange={(event) => setUsername(event.target.value)}
            />
          </div>

          <div className="login__field">
            <label htmlFor={passwordId}>Senha</label>
            <div className="login__password">
              <input
                ref={passwordRef}
                id={passwordId}
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                disabled={submitting}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                onChange={(event) => setPassword(event.target.value)}
              />
              <button
                type="button"
                className="login__toggle"
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                aria-controls={passwordId}
                disabled={submitting}
                onClick={() => setShowPassword((current) => !current)}
              >
                {showPassword ? "Ocultar" : "Mostrar"}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="large"
            loading={submitting}
            disabled={username.trim().length === 0 || password.length === 0}
            className="login__submit"
          >
            {submitting ? "Entrando…" : "Entrar"}
          </Button>
        </form>
      </section>
    </main>
  );
}
