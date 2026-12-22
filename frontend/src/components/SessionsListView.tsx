import { useState } from "react";
import { api, ApiError } from "../api/client";
import type { SessionSummary, UserPublic } from "../types/tribunal";

interface SessionsListViewProps {
  user: UserPublic | null;
  sessions: SessionSummary[];
  loading: boolean;
  error: string | null;
  onRequireAuth: () => void;
  onSelectSession: (sessionId: string) => void;
  onSessionsChanged: () => Promise<void>;
}

function formatMode(mode: string): string {
  return mode === "MULTI_MODEL_ROOM" ? "Multi-Model" : "Single-Model";
}

function formatStatus(status: string): string {
  switch (status) {
    case "COMPLETED":
      return "Completed";
    case "PARTIAL":
      return "Some responses missing";
    case "BLOCKED_ADVOCATES":
      return "Could not start";
    case "FAILED":
      return "Run failed";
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
  onSessionsChanged,
}: SessionsListViewProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  if (!user) {
    return (
      <section className="card">
        <h2>My sessions</h2>
        <p>Log in to view your past Tribunal deliberations and saved judgments.</p>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Log in
        </button>
      </section>
    );
  }

  async function handleDelete(sessionId: string) {
    setBusyId(sessionId);
    setDeleteError(null);
    try {
      await api.deleteSession(sessionId);
      setConfirmDeleteId(null);
      await onSessionsChanged();
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : "Failed to delete session.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="card stack" aria-labelledby="sessions-heading">
      <div>
        <h2 id="sessions-heading">My sessions</h2>
        <p className="muted small">
          Review past deliberations or remove exploratory runs you don&apos;t need.
        </p>
      </div>

      {loading && <p>Loading sessions...</p>}
      {(error || deleteError) && (
        <div className="alert alert-error" role="alert">
          {deleteError || error}
        </div>
      )}
      {!loading && sessions.length === 0 && (
        <p className="muted">No sessions yet. Open Cases to review a charge sheet and start a Tribunal.</p>
      )}

      {sessions.length > 0 && (
        <div className="session-list" role="list">
          {sessions.map((item) => {
            const isConfirming = confirmDeleteId === item.id;
            return (
              <div key={item.id} className="session-row" role="listitem">
                <div className="session-row-main">
                  <span className="session-row-title">{item.case_title || "Tribunal Session"}</span>
                  <span className="session-row-meta">
                    {formatMode(item.mode)} · {item.case_code || item.case_id} v{item.case_version} ·{" "}
                    {new Date(item.created_at).toLocaleString()}
                  </span>
                </div>
                <div className="session-row-right">
                  {isConfirming ? (
                    <>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={busyId === item.id}
                        onClick={() => void handleDelete(item.id)}
                      >
                        Confirm delete
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={busyId === item.id}
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      {item.human_verdict && (
                        <span className="badge badge-base">
                          You: {item.human_verdict}
                        </span>
                      )}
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
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => onSelectSession(item.id)}
                      >
                        Open →
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-sm"
                        onClick={() => setConfirmDeleteId(item.id)}
                      >
                        Delete
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
