import type { ChargeSheet } from "../types/tribunal";

interface LandingViewProps {
  featuredCase: ChargeSheet | null;
  onExploreCases: () => void;
  onOpenFeaturedCase: (caseId: string) => void;
  onCreateCase: () => void;
}

const PIPELINE_STEPS = [
  {
    step: "01",
    title: "Four Isolated Advocates",
    description:
      "Two voices argue for the decision and two argue against it using the exact same case facts—never seeing each other's drafts.",
  },
  {
    step: "02",
    title: "Quality Check",
    description:
      "Each argument must meet a clear format before judges begin. If a response fails or breaks, it is shown openly—never silently skipped.",
  },
  {
    step: "03",
    title: "Three Independent Judges",
    description:
      "Three judges weigh the facts and all four arguments from different ethical viewpoints. Their verdicts stay side by side—never merged.",
  },
  {
    step: "04",
    title: "Your Final Judgment",
    description:
      "Compare the reasoning, check the facts, and record JUSTIFIED, NOT JUSTIFIED, or UNDECIDED in your own words.",
  },
];

export function LandingView({
  featuredCase,
  onExploreCases,
  onOpenFeaturedCase,
  onCreateCase,
}: LandingViewProps) {
  return (
    <div className="landing-stack">
      <section className="hero-card" aria-labelledby="hero-heading">
        <span className="hero-eyebrow">Structured Multi-Agent Deliberation</span>
        <h2 id="hero-heading" className="hero-title">
          Test hard decisions in a courtroom built for clarity, not consensus.
        </h2>
        <p className="hero-copy">
          The Tribunal presents a dilemma to seven independent AI voices—four advocates (two on each
          side) and three judges with different ethical viewpoints. Rulings are never combined into
          a single AI verdict. You always make the final call.
        </p>

        <div className="hero-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={onExploreCases}>
            Explore Case Library →
          </button>
          <button type="button" className="btn btn-secondary btn-lg" onClick={onCreateCase}>
            Create a custom case
          </button>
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
              One AI model plays all seven roles in separate, isolated calls. Useful for seeing how
              different viewpoints emerge from the same model.
            </p>
          </article>
          <article className="feature-mode-card">
            <span className="badge">Mode B</span>
            <h4>Multi-Model Room</h4>
            <p className="muted">
              Seven different AI models—one for each advocate and judge—examine the exact same case
              facts under identical rules.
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
