import type { ChargeSheet } from "../types/tribunal";

interface LandingViewProps {
  featuredCase: ChargeSheet | null;
  isAuthenticated: boolean;
  onExploreCases: () => void;
  onOpenFeaturedCase: (caseId: string) => void;
  onCreateCase: () => void;
  onOpenAuth: (mode: "login" | "register") => void;
}

const PIPELINE_STEPS = [
  {
    step: "01",
    title: "Four Isolated Advocates",
    description:
      "Four role-specific advocates receive the exact same structured charge sheet and argue independently—never seeing each other's drafts.",
  },
  {
    step: "02",
    title: "Validation Barrier",
    description:
      "Every advocate submission must pass strict schema checks before deliberation proceeds. Errors stay explicit and are never silently skipped.",
  },
  {
    step: "03",
    title: "Three Independent Judges",
    description:
      "Three judges examine the charge sheet plus all four validated briefs under distinct lenses. Rulings are shown side by side—never averaged or tallied.",
  },
  {
    step: "04",
    title: "Human Final Judgment",
    description:
      "You weigh the arguments, record JUSTIFIED, NOT JUSTIFIED, or UNDECIDED with your own reasoning, and keep a full audit trail.",
  },
];

export function LandingView({
  featuredCase,
  isAuthenticated,
  onExploreCases,
  onOpenFeaturedCase,
  onCreateCase,
  onOpenAuth,
}: LandingViewProps) {
  return (
    <div className="landing-stack">
      <section className="hero-card" aria-labelledby="hero-heading">
        <span className="hero-eyebrow">Structured Multi-Agent Deliberation</span>
        <h2 id="hero-heading" className="hero-title">
          Test hard decisions in a courtroom built for clarity, not consensus.
        </h2>
        <p className="hero-copy">
          The Tribunal puts a structured charge sheet before seven independent AI role executions—four
          advocates and three judges—with strict isolation barriers, explicit failure states, and no
          combined AI verdict. You always make the final call.
        </p>

        <div className="hero-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={onExploreCases}>
            Explore Case Library →
          </button>
          <button type="button" className="btn btn-secondary btn-lg" onClick={onCreateCase}>
            Create a custom case
          </button>
          {!isAuthenticated && (
            <button
              type="button"
              className="btn-link hero-signin-link"
              onClick={() => onOpenAuth("login")}
            >
              Sign in to save sessions
            </button>
          )}
        </div>
      </section>

      <section className="landing-section" aria-labelledby="how-it-works-heading">
        <div className="section-heading-group">
          <span className="section-kicker">How it works</span>
          <h3 id="how-it-works-heading" className="section-title">
            Four stages, strict information boundaries
          </h3>
        </div>

        <div className="pipeline-grid">
          {PIPELINE_STEPS.map((item) => (
            <article key={item.step} className="pipeline-card">
              <span className="pipeline-step">{item.step}</span>
              <h4>{item.title}</h4>
              <p className="muted small">{item.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section" aria-labelledby="modes-heading">
        <div className="section-heading-group">
          <span className="section-kicker">Courtroom modes</span>
          <h3 id="modes-heading" className="section-title">
            Compare one model against seven distinct voices
          </h3>
        </div>

        <div className="charge-grid">
          <article className="feature-mode-card">
            <span className="badge">Mode A</span>
            <h4>Single-Model Courtroom</h4>
            <p className="muted">
              One model identity executes all seven roles in separate, isolated API calls. Useful
              for testing how role prompting alone shapes deliberation.
            </p>
          </article>
          <article className="feature-mode-card">
            <span className="badge">Mode B</span>
            <h4>Multi-Model Room</h4>
            <p className="muted">
              Seven distinct model identities—one per advocate and judge—deliberate on the same
              charge sheet under identical validation rules.
            </p>
          </article>
        </div>
      </section>

      {featuredCase && (
        <section className="featured-case-card" aria-labelledby="featured-case-heading">
          <div className="featured-case-copy">
            <div className="badge-row">
              <span className="badge">Reference Case</span>
              <span className="badge">{featuredCase.case_id}</span>
              <span className="badge">{featuredCase.category}</span>
            </div>
            <h3 id="featured-case-heading" className="featured-case-title">
              {featuredCase.title}
            </h3>
            <p className="case-question">{featuredCase.central_question}</p>
            <p className="muted small">{featuredCase.summary}</p>
          </div>
          <div className="featured-case-cta">
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={() => onOpenFeaturedCase(featuredCase.case_id)}
            >
              Inspect charge sheet →
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
