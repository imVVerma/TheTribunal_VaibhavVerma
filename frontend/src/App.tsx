import { useEffect, useState } from "react";
import type { ChargeSheet } from "./types/tribunal";

export function App() {
  const [cases, setCases] = useState<ChargeSheet[]>([]);
  const [selectedCase, setSelectedCase] = useState<ChargeSheet | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/cases")
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return res.json() as Promise<ChargeSheet[]>;
      })
      .then((data) => {
        if (!active) return;
        setCases(data);
        setSelectedCase(data[0] ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError("Backend API is offline or unreachable. Start FastAPI on port 8000 to load prepared cases.");
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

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
              <button type="button" className="nav-pill" aria-current="page">
                Explore cases
              </button>
            </li>
            <li>
              <button type="button" className="nav-pill" disabled title="Scheduled for Turn 004/006">
                Create a case (Next)
              </button>
            </li>
            <li>
              <button type="button" className="nav-pill" disabled title="Scheduled for Turn 003/006">
                My sessions (Next)
              </button>
            </li>
          </ul>
        </nav>
      </header>

      <main>
        <section aria-labelledby="entry-heading" className="grid-two">
          <article className="card">
            <h2 id="entry-heading">Explore prepared cases</h2>
            <p>
              Inspect a curated charge sheet, verify its agreed facts and evidence boundary, then choose
              Multi-Model Room (7 distinct models) or Single-Model Courtroom (1 model, 7 separate calls).
            </p>
            {loading && <p>Loading prepared cases…</p>}
            {error && (
              <div className="notice" role="status">
                {error}
              </div>
            )}
            {!loading &&
              cases.map((item) => (
                <div key={item.case_id}>
                  <span className="badge">{item.case_id}</span>
                  <h3>{item.title}</h3>
                  <p>{item.central_question}</p>
                  <button
                    type="button"
                    className="nav-pill"
                    onClick={() => setSelectedCase(item)}
                  >
                    Inspect charge sheet
                  </button>
                </div>
              ))}
          </article>

          <article className="card">
            <h2>Courtroom invariants</h2>
            <ul className="section-list">
              <li>Four advocates argue independently without seeing one another&apos;s drafts.</li>
              <li>Judges start only after all four advocate submissions pass validation.</li>
              <li>Three judges rule independently and never see another judge&apos;s verdict.</li>
              <li>Verdicts stay separate—never merged into a majority or average.</li>
              <li>Your personal judgment (`JUSTIFIED`, `NOT JUSTIFIED`, or `UNDECIDED`) stays separate.</li>
            </ul>
          </article>
        </section>

        {selectedCase && (
          <section className="card" aria-labelledby="charge-sheet-heading">
            <span className="badge">
              {selectedCase.case_id} · v{selectedCase.version}
            </span>
            <h2 id="charge-sheet-heading">{selectedCase.title}</h2>
            <p>
              <strong>Central question:</strong> {selectedCase.central_question}
            </p>
            <p>
              <strong>Decision-maker:</strong> {selectedCase.decision_maker}
            </p>
            <p>
              <strong>Charge / action under review:</strong> {selectedCase.charge_or_action}
            </p>

            <h3>Agreed facts</h3>
            <ul className="section-list">
              {selectedCase.agreed_facts.map((fact) => (
                <li key={fact.id}>{fact.text}</li>
              ))}
            </ul>

            <h3>Disputed claims</h3>
            <ul className="section-list">
              {selectedCase.disputed_claims.map((claim) => (
                <li key={claim.id}>
                  <strong>{claim.topic}:</strong> {claim.text}
                </li>
              ))}
            </ul>

            <h3>Evidence boundary</h3>
            <p>
              <strong>Allowed:</strong> {selectedCase.evidence_boundary.allowed_sources.join("; ")}
            </p>
            <p>
              <strong>Excluded:</strong> {selectedCase.evidence_boundary.exclusions.join("; ")}
            </p>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
