import type { SessionSummary, UserPublic } from "../types/tribunal";

interface SessionsListViewProps {
  user: UserPublic | null;
  sessions: SessionSummary[];
  loading: boolean;
  error: string | null;
  onRequireAuth: () => void;
  onSelectSession: (sessionId: string) => void;
}

function formatMode(mode: string): string {
  return mode === "MULTI_MODEL_ROOM" ? "Multi-Model" : "Single-Model";
}

function formatStatus(status: string): string {
  switch (status) {
    case "COMPLETED":
      return "Completed";
    case "PARTIAL":
      return "Partial";
    case "BLOCKED_ADVOCATES":
      return "Blocked";
    case "FAILED":
      return "Failed";
    default:
      return status;
  }
}

export function SessionsListView({
  user,
  sessions,
  loading,
  error,
  onRequireAuth,
  onSelectSession,
}: SessionsListViewProps) {
  if (!user) {
    return (
      <section className="card">
        <h2>My sessions</h2>
        <p>Sign in to view your past Tribunal deliberations and saved judgments.</p>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Sign in
        </button>
      </section>
    );
  }

  return (
    <section className="card stack" aria-labelledby="sessions-heading">
      <div>
        <h2 id="sessions-heading">My sessions</h2>
        <p className="muted small">
          Review past deliberations, compare runs, or record a judgment.
        </p>
      </div>

      {loading && <p>Loading sessions...</p>}
      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      {!loading && sessions.length === 0 && (
        <p className="muted">No sessions yet. Open Cases to review a charge sheet and start a Tribunal.</p>
      )}

      {sessions.length > 0 && (
        <div className="session-list" role="list">
          {sessions.map((item) => (
            <button
              key={item.id}
              type="button"
              className="session-row"
              onClick={() => onSelectSession(item.id)}
            >
              <div className="session-row-main">
                <span className="session-row-title">{item.case_title || "Tribunal Session"}</span>
                <span className="session-row-meta">
                  {formatMode(item.mode)} · {item.case_code || item.case_id} v{item.case_version} ·{" "}
                  {new Date(item.created_at).toLocaleString()}
                </span>
              </div>
              <div className="session-row-right">
                <span
                  className={`badge ${
                    item.status === "COMPLETED"
                      ? "badge-ok"
                      : item.status === "PARTIAL"
                        ? "badge-warn"
                        : ""
                  }`}
                >
                  {formatStatus(item.status)}
                </span>
                <span className="session-row-open" aria-hidden="true">
                  Open →
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
