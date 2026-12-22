import { FormEvent, useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { UserPublic } from "../types/tribunal";

interface AuthPanelProps {
  user: UserPublic | null;
  initialMode?: "login" | "register";
  onAuthChange: (user: UserPublic | null) => void;
}

export function AuthPanel({ user, initialMode = "login", onAuthChange }: AuthPanelProps) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
  }, [initialMode]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const response =
        mode === "login"
          ? await api.login({ email, password })
          : await api.register({
              email,
              display_name: displayName,
              password,
              invite_code: inviteCode.trim() || undefined,
            });
      onAuthChange(response.user);
      setPassword("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    setSubmitting(true);
    setError(null);
    try {
      await api.logout();
      onAuthChange(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to log out.");
    } finally {
      setSubmitting(false);
    }
  }

  if (user) {
    return (
      <section className="card auth-card stack" aria-labelledby="account-heading">
        <h2 id="account-heading">Account</h2>
        <p>
          Logged in as <strong>{user.display_name}</strong> ({user.email}).
        </p>
        <p className="muted small">
          Your custom cases, sessions, and personal judgments stay private to your account.
        </p>
        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}
        <div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleLogout}
            disabled={submitting}
          >
            {submitting ? "Logging out..." : "Log out"}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="card auth-card stack" aria-labelledby="auth-heading">
      <div>
        <h2 id="auth-heading">{mode === "login" ? "Log in" : "Create an account"}</h2>
        <p className="muted small" style={{ margin: "0.25rem 0 0" }}>
          {mode === "login"
            ? "Log in to open your cases, run deliberations, and review saved judgments."
            : "Sign up to save custom cases, run deliberations, and record your own judgments."}
        </p>
      </div>

      <div className="segmented-tabs" role="tablist" aria-label="Authentication mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          className={`segmented-tab ${mode === "login" ? "is-active" : ""}`}
          onClick={() => {
            setMode("login");
            setError(null);
          }}
        >
          Log in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "register"}
          className={`segmented-tab ${mode === "register" ? "is-active" : ""}`}
          onClick={() => {
            setMode("register");
            setError(null);
          }}
        >
          Sign up
        </button>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="stack">
        <div className="field">
          <label htmlFor="auth-email">Email</label>
          <input
            id="auth-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </div>

        {mode === "register" && (
          <div className="field">
            <label htmlFor="auth-name">Display name</label>
            <input
              id="auth-name"
              type="text"
              required
              minLength={2}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              autoComplete="name"
            />
          </div>
        )}

        <div className="field">
          <label htmlFor="auth-password">Password</label>
          <input
            id="auth-password"
            type="password"
            required
            minLength={mode === "register" ? 8 : 1}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
          />
        </div>

        {mode === "register" && (
          <div className="field">
            <label htmlFor="auth-invite">
              Invite code <span className="muted small">(optional)</span>
            </label>
            <input
              id="auth-invite"
              type="text"
              placeholder="Leave blank unless you were given a code"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
            />
          </div>
        )}

        <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
          {submitting
            ? "Submitting..."
            : mode === "login"
              ? "Log in"
              : "Sign up"}
        </button>
      </form>
    </section>
  );
}
