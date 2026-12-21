import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api/client";
import { AuthPanel } from "./components/AuthPanel";
import { CaseBuilderView } from "./components/CaseBuilderView";
import { CaseLibraryView } from "./components/CaseLibraryView";
import { LandingView } from "./components/LandingView";
import { SessionDetailView } from "./components/SessionDetailView";
import { SessionsListView } from "./components/SessionsListView";
import type {
  ChargeSheet,
  ModelCatalogueOut,
  SessionDetailOut,
  SessionSummary,
  UserPublic,
} from "./types/tribunal";

type NavView = "home" | "cases" | "create" | "sessions" | "auth";

export function App() {
  const [view, setView] = useState<NavView>("home");
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [user, setUser] = useState<UserPublic | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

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
      .then((me) => {
        setUser(me);
        setView((current) => (current === "home" ? "cases" : current));
      })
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

  function openAuth(mode: "login" | "register") {
    setAuthMode(mode);
    setView("auth");
  }

  useEffect(() => {
    if (!accountMenuOpen) return;
    function handlePointerDown(event: MouseEvent) {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setAccountMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [accountMenuOpen]);

  async function handleLogout() {
    setLoggingOut(true);
    setAccountMenuOpen(false);
    try {
      await api.logout();
      setUser(null);
      setSelectedCaseId(null);
      setEditingCase(null);
      setActiveSession(null);
      await refreshCases();
      setView("home");
    } finally {
      setLoggingOut(false);
    }
  }

  const featuredCase = cases.find((c) => c.case_type === "PREPARED") ?? cases[0] ?? null;

  return (
    <div className="app-shell">
      <header className="navbar">
        <div className="navbar-inner">
          <button
            type="button"
            className="brand-button"
            onClick={() => {
              setEditingCase(null);
              setSelectedCaseId(null);
              setActiveSession(null);
              setView(user ? "cases" : "home");
            }}
          >
            <span className="brand-mark" aria-hidden="true">
              T
            </span>
            <span className="brand-text">
              <span className="brand-name">The Tribunal</span>
              <span className="brand-tagline">Multi-agent deliberation</span>
            </span>
          </button>

          {user && (
            <nav aria-label="Primary navigation" className="nav-center">
              <ul className="nav-links">
                <li>
                  <button
                    type="button"
                    className="nav-link"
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
                    className="nav-link"
                    aria-current={view === "create" ? "page" : undefined}
                    onClick={() => {
                      setEditingCase(null);
                      setView("create");
                    }}
                  >
                    Create case
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="nav-link"
                    aria-current={view === "sessions" ? "page" : undefined}
                    onClick={() => {
                      setActiveSession(null);
                      setView("sessions");
                    }}
                  >
                    Sessions
                  </button>
                </li>
              </ul>
            </nav>
          )}

          <div className="nav-auth">
            {user ? (
              <div className="account-menu" ref={accountMenuRef}>
                <button
                  type="button"
                  className="user-chip-button"
                  aria-haspopup="menu"
                  aria-expanded={accountMenuOpen}
                  onClick={() => setAccountMenuOpen((open) => !open)}
                >
                  <span className="user-avatar" aria-hidden="true">
                    {user.display_name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="user-name">{user.display_name}</span>
                  <span className="user-caret" aria-hidden="true">
                    ▾
                  </span>
                </button>

                {accountMenuOpen && (
                  <div className="account-dropdown" role="menu" aria-label="Account menu">
                    <div className="account-dropdown-header">
                      <span className="account-dropdown-name">{user.display_name}</span>
                      <span className="account-dropdown-email">{user.email}</span>
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      className="account-dropdown-item"
                      onClick={() => void handleLogout()}
                      disabled={loggingOut}
                    >
                      {loggingOut ? "Logging out..." : "Log out"}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => openAuth("login")}
                >
                  Log in
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => openAuth("register")}
                >
                  Sign up
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="page-container">
        {view === "home" && (
          <LandingView
            featuredCase={featuredCase}
            onExploreCases={() => {
              if (!user) {
                openAuth("login");
                return;
              }
              setSelectedCaseId(null);
              setView("cases");
            }}
            onOpenFeaturedCase={(caseId) => {
              if (!user) {
                openAuth("login");
                return;
              }
              setSelectedCaseId(caseId);
              setView("cases");
            }}
            onCreateCase={() => {
              if (!user) {
                openAuth("login");
                return;
              }
              setEditingCase(null);
              setView("create");
            }}
          />
        )}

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
            onRequireAuth={() => openAuth("login")}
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
            onRequireAuth={() => openAuth("login")}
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
              onRequireAuth={() => openAuth("login")}
              onSelectSession={(id) => void handleSelectSession(id)}
              onSessionsChanged={refreshSessions}
            />
          ))}

        {view === "auth" && (
          <div className="auth-page-wrap">
            <AuthPanel
              user={user}
              initialMode={authMode}
              onAuthChange={(nextUser) => {
                setUser(nextUser);
                if (nextUser) {
                  setView("cases");
                }
              }}
            />
          </div>
        )}
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <span className="small muted">
            The Tribunal — Four isolated advocates, three independent judges, one human verdict.
          </span>
        </div>
      </footer>
    </div>
  );
}

export default App;
