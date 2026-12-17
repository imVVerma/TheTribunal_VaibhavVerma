import type { SessionSummary, UserPublic } from "../types/tribunal";

interface SessionsListViewProps {
  user: UserPublic | null;
  sessions: SessionSummary[];
  loading: boolean;
  error: string | null;
  onRequireAuth: () => void;
  onSelectSession: (sessionId: string) => void;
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
        <p>Sign in to view your past Tribunal deliberations, partial/failed runs, and saved judgments.</p>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Sign in
        </button>
      </section>
    );
  }

  return (
    <section className="card stack" aria-labelledby="sessions-heading">
      <h2 id="sessions-heading">My Tribunal sessions</h2>
      {loading && <p>Loading sessions...</p>}
      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      {!loading && sessions.length === 0 && (
        <p className="muted">No sessions yet. Open Cases to inspect a charge sheet and start a Tribunal.</p>
      )}
      <div className="stack">
        {sessions.map((item) => (
          <article key={item.id} className="subpanel row-between">
            <div>
              <div className="badge-row">
                <span className="badge">{item.status}</span>
                <span className="badge">{item.mode}</span>
                <span className="badge">
                  {item.case_code || item.case_id} · v{item.case_version}
                </span>
              </div>
              <h3>{item.case_title || "Tribunal Session"}</h3>
              <p className="small muted">Created: {new Date(item.created_at).toLocaleString()}</p>
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onSelectSession(item.id)}
            >
              Open session
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
