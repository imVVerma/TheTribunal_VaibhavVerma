import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "./api/client";
import { AuthPanel } from "./components/AuthPanel";
import { CaseBuilderView } from "./components/CaseBuilderView";
import { CaseLibraryView } from "./components/CaseLibraryView";
import { SessionDetailView } from "./components/SessionDetailView";
import { SessionsListView } from "./components/SessionsListView";
import type {
  ChargeSheet,
  ModelCatalogueOut,
  SessionDetailOut,
  SessionSummary,
  UserPublic,
} from "./types/tribunal";

type NavView = "cases" | "create" | "sessions" | "account";

export function App() {
  const [view, setView] = useState<NavView>("cases");
  const [user, setUser] = useState<UserPublic | null>(null);

  const [cases, setCases] = useState<ChargeSheet[]>([]);
  const [casesLoading, setCasesLoading] = useState(true);
  const [casesError, setCasesError] = useState<string | null>(null);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [editingCase, setEditingCase] = useState<ChargeSheet | null>(null);

  const [catalogue, setCatalogue] = useState<ModelCatalogueOut | null>(null);

  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState<SessionDetailOut | null>(null);

  const refreshCases = useCallback(async () => {
    setCasesLoading(true);
    setCasesError(null);
    try {
      const list = await api.listCases();
      setCases(list);
    } catch {
      setCasesError("Backend API is unreachable. Start FastAPI on port 8000 to load cases.");
    } finally {
      setCasesLoading(false);
    }
  }, []);

  const refreshSessions = useCallback(async () => {
    setSessionsLoading(true);
    setSessionsError(null);
    try {
      const list = await api.listSessions();
      setSessions(list);
    } catch (err) {
      setSessionsError(err instanceof ApiError ? err.message : "Failed to load sessions.");
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    api
      .getMe()
      .then((me) => setUser(me))
      .catch(() => setUser(null));
    api
      .getModels()
      .then(setCatalogue)
      .catch(() => setCatalogue(null));
    void refreshCases();
  }, [refreshCases]);

  useEffect(() => {
    if (user) {
      void refreshCases();
      void refreshSessions();
    } else {
      setSessions([]);
      setActiveSession(null);
      setEditingCase(null);
    }
  }, [user, refreshCases, refreshSessions]);

  async function handleSelectSession(sessionId: string) {
    try {
      const detail = await api.getSession(sessionId);
      setActiveSession(detail);
      setView("sessions");
    } catch (err) {
      setSessionsError(err instanceof ApiError ? err.message : "Failed to open session.");
    }
  }

  return (
    <div className="page-shell">
      <header className="site-header">
        <div>
          <h1 className="site-title">The Tribunal</h1>
          <p className="site-subtitle">
            Structured multi-agent deliberation with separate judge rulings and final human judgment.
          </p>
        </div>

        <nav aria-label="Primary navigation">
          <ul className="nav-list">
            <li>
              <button
                type="button"
                className="nav-pill"
                aria-current={view === "cases" ? "page" : undefined}
                onClick={() => {
                  setEditingCase(null);
                  setView("cases");
                }}
              >
                Cases
              </button>
            </li>
            <li>
              <button
                type="button"
                className="nav-pill"
                aria-current={view === "create" ? "page" : undefined}
                onClick={() => {
                  setEditingCase(null);
                  setView("create");
                }}
              >
                Create a case
              </button>
            </li>
            <li>
              <button
                type="button"
                className="nav-pill"
                aria-current={view === "sessions" ? "page" : undefined}
                onClick={() => {
                  setActiveSession(null);
                  setView("sessions");
                }}
              >
                My sessions
              </button>
            </li>
            <li>
              <button
                type="button"
                className="nav-pill"
                aria-current={view === "account" ? "page" : undefined}
                onClick={() => setView("account")}
              >
                {user ? `Account (${user.display_name})` : "Account"}
              </button>
            </li>
          </ul>
        </nav>
      </header>

      <main>
        {view === "cases" && (
          <CaseLibraryView
            cases={cases}
            loading={casesLoading}
            loadError={casesError}
            user={user}
            catalogue={catalogue}
            selectedCaseId={selectedCaseId}
            onSelectCaseId={setSelectedCaseId}
            onEditCase={(caseItem) => {
              setEditingCase(caseItem);
              setView("create");
            }}
            onCasesChanged={refreshCases}
            onRequireAuth={() => setView("account")}
            onSessionStarted={(session) => {
              setActiveSession(session);
              setView("sessions");
              void refreshSessions();
            }}
          />
        )}

        {view === "create" && (
          <CaseBuilderView
            user={user}
            editingCase={editingCase}
            onCancelEdit={() => {
              const targetId = editingCase?.case_id ?? null;
              setEditingCase(null);
              if (targetId) {
                setSelectedCaseId(targetId);
              }
              setView("cases");
            }}
            onRequireAuth={() => setView("account")}
            onCaseSavedAndConfirmed={async (saved) => {
              await refreshCases();
              setEditingCase(null);
              setSelectedCaseId(saved.case_id);
              setView("cases");
            }}
          />
        )}

        {view === "sessions" &&
          (activeSession ? (
            <SessionDetailView
              session={activeSession}
              onSessionUpdated={(updated) => {
                setActiveSession(updated);
                void refreshSessions();
              }}
              onBackToSessions={() => setActiveSession(null)}
            />
          ) : (
            <SessionsListView
              user={user}
              sessions={sessions}
              loading={sessionsLoading}
              error={sessionsError}
              onRequireAuth={() => setView("account")}
              onSelectSession={(id) => void handleSelectSession(id)}
            />
          ))}

        {view === "account" && (
          <AuthPanel
            user={user}
            onAuthChange={(nextUser) => {
              setUser(nextUser);
              if (nextUser) {
                setView("cases");
              }
            }}
          />
        )}
      </main>
    </div>
  );
}

export default App;
