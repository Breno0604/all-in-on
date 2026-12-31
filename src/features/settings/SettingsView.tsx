import { useEffect, useRef, useState } from "react";
import { Button } from "../../shared/ui/Button";
import {
  exportCsv,
  exportFileName,
  exportJson,
  type ExportData,
} from "../export/model";
import {
  DEFAULT_USER_NAME,
  USER_NAME_MAX,
  isValidUserName,
  normalizeUserName,
} from "./model";
import "./SettingsView.css";

export type SettingsTheme = "light" | "dark";

export interface SettingsViewProps {
  theme: SettingsTheme;
  userName: string;
  exportData: ExportData;
  dataMode: "convex" | "local";
  onSave: (input: { name: string; theme: SettingsTheme }) => void;
  onReset: () => void;
  onLogout: () => void;
}

function downloadText(fileName: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const SHORTCUTS: { keys: string; action: string }[] = [
  { keys: "Alt + 1…6", action: "Trocar de tela" },
  { keys: "Ctrl + K", action: "Buscar tarefa" },
  { keys: "Ctrl + S", action: "Salvar nesta tela" },
  { keys: "Esc", action: "Fechar gaveta, folha ou detalhes" },
  { keys: "Ctrl + Enter", action: "Salvar nota nos detalhes da tarefa" },
];

export function SettingsView({
  theme,
  userName,
  exportData,
  dataMode,
  onSave,
  onReset,
  onLogout,
}: SettingsViewProps) {
  const [draftName, setDraftName] = useState(userName);
  const [draftTheme, setDraftTheme] = useState<SettingsTheme>(theme);
  const [feedback, setFeedback] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);

  // Se tema/nome mudarem por fora (botão do topo), o rascunho acompanha
  // apenas quando não há edição pendente do usuário.
  const dirty =
    normalizeUserName(draftName) !== userName || draftTheme !== theme;
  useEffect(() => {
    if (!dirty) {
      setDraftName(userName);
      setDraftTheme(theme);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userName, theme]);

  const nameValid = isValidUserName(draftName);
  const taskCount = exportData.tasks.length;
  const boardCount = exportData.boards.length;

  function save() {
    if (!nameValid) {
      setFeedback("Informe um nome para salvar.");
      nameRef.current?.focus();
      return;
    }
    onSave({ name: normalizeUserName(draftName), theme: draftTheme });
    setFeedback("Configurações salvas.");
  }

  function reset() {
    setDraftName(DEFAULT_USER_NAME);
    setDraftTheme("light");
    onReset();
    setFeedback("Padrões restaurados: nome Breno e tema claro.");
  }

  function exportFile(kind: "csv" | "json") {
    if (kind === "csv") {
      downloadText(
        exportFileName("csv", new Date()),
        exportCsv(exportData),
        "text/csv;charset=utf-8",
      );
      setFeedback("Planilha CSV gerada.");
    } else {
      downloadText(
        exportFileName("json", new Date()),
        exportJson(exportData, new Date()),
        "application/json",
      );
      setFeedback("Arquivo completo JSON gerado.");
    }
  }

  return (
    <form
      className="settings"
      aria-label="Configurações"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          save();
        }
      }}
    >
      <section className="settings-section" aria-labelledby="cfg-perfil">
        <h2 id="cfg-perfil">Perfil</h2>
        <div className="settings-field">
          <input
            ref={nameRef}
            id="cfg-nome"
            value={draftName}
            maxLength={USER_NAME_MAX}
            placeholder=" "
            autoComplete="name"
            aria-invalid={!nameValid || undefined}
            aria-describedby="cfg-nome-ajuda"
            onChange={(e) => {
              setDraftName(e.target.value);
              setFeedback("");
            }}
          />
          <label htmlFor="cfg-nome">Nome exibido</label>
        </div>
        <p className="settings-help" id="cfg-nome-ajuda">
          Aparece no painel esquerdo. Vale nesta sessão; o tema fica salvo
          neste aparelho.
        </p>
      </section>

      <section className="settings-section" aria-labelledby="cfg-aparencia">
        <h2 id="cfg-aparencia">Aparência</h2>
        <div className="settings-row">
          <span className="settings-row-text">
            <b>Tema</b>
            <small>Claro ou escuro, aplicado ao salvar.</small>
          </span>
          <div className="settings-segmented" role="group" aria-label="Tema">
            <button
              type="button"
              className={draftTheme === "light" ? "on" : ""}
              aria-pressed={draftTheme === "light"}
              onClick={() => setDraftTheme("light")}
            >
              Claro
            </button>
            <button
              type="button"
              className={draftTheme === "dark" ? "on" : ""}
              aria-pressed={draftTheme === "dark"}
              onClick={() => setDraftTheme("dark")}
            >
              Escuro
            </button>
          </div>
        </div>
      </section>

      <section className="settings-section" aria-labelledby="cfg-dados">
        <h2 id="cfg-dados">Dados e exportação</h2>
        <p className="settings-help settings-help--top">
          {taskCount} {taskCount === 1 ? "tarefa" : "tarefas"} em{" "}
          {boardCount} {boardCount === 1 ? "quadro" : "quadros"} ·{" "}
          {dataMode === "convex"
            ? "dados salvos na nuvem (Convex)"
            : "dados só na memória desta sessão"}
          .
        </p>
        <div className="settings-actions">
          <Button variant="secondary" onClick={() => exportFile("csv")}>
            Exportar planilha (CSV)
          </Button>
          <Button variant="secondary" onClick={() => exportFile("json")}>
            Exportar tudo (JSON)
          </Button>
        </div>
      </section>

      <section className="settings-section" aria-labelledby="cfg-atalhos">
        <h2 id="cfg-atalhos">Atalhos de teclado</h2>
        <ul className="settings-shortcuts">
          {SHORTCUTS.map((s) => (
            <li key={s.keys}>
              <kbd>{s.keys}</kbd>
              <span>{s.action}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="settings-section" aria-labelledby="cfg-sessao">
        <h2 id="cfg-sessao">Sessão</h2>
        <div className="settings-row">
          <span className="settings-row-text">
            <b>Conectado neste aparelho</b>
            <small>Sair limpa os dados da memória desta sessão.</small>
          </span>
          <Button variant="secondary" onClick={onLogout}>
            Sair
          </Button>
        </div>
      </section>

      <div className="settings-footer">
        <p className="settings-feedback" role="status" aria-live="polite">
          {feedback || (dirty ? "Alterações não salvas." : " ")}
        </p>
        <div className="settings-footer-actions">
          <Button variant="ghost" onClick={reset}>
            Resetar
          </Button>
          <Button type="submit" disabled={!dirty || !nameValid}>
            Salvar
          </Button>
        </div>
      </div>
    </form>
  );
}
