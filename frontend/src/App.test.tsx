import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { SessionDetailView } from "./components/SessionDetailView";
import type { ChargeSheet, ModelCatalogueOut, SessionDetailOut } from "./types/tribunal";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const SAMPLE_CASE: ChargeSheet = {
  case_id: "TRB-JS-001",
  version: "1.0",
  case_type: "PREPARED",
  title: "The killing of Daenerys Targaryen",
  category: "Fictional",
  summary: "Examine whether Jon Snow was justified.",
  source: "HBO Game of Thrones",
  decision_maker: "Jon Snow",
  subject_deceased: "Daenerys Targaryen",
  central_question: "Was Jon Snow justified in killing Daenerys Targaryen?",
  charge_or_action: "Jon stabbed Daenerys in the throne room.",
  background: "King's Landing fell.",
  allowed_verdicts: ["JUSTIFIED", "NOT JUSTIFIED"],
  type_of_judgment: "Moral and political",
  note_to_judges: "",
  agreed_facts: [{ id: "f1", text: "Surrender bells rang before Drogon kept burning the city." }],
  disputed_claims: [{ id: "c1", topic: "Urgency", text: "More mass killing was imminent." }],
  evidence_boundary: {
    allowed_sources: ["Charge sheet facts"],
    exclusions: ["Novels and fan theories"],
    rules_for_using_evidence: ["Label guesses as guesses."],
  },
  deliberation_questions: [{ topic: "Urgency", question: "Was mass killing imminent?" }],
  source_references: [],
  advocate_profile_set: "trb-js-001_advocates",
  judge_profile_set: "default_judges",
  is_confirmed: true,
};

const CUSTOM_COPY: ChargeSheet = {
  ...SAMPLE_CASE,
  case_id: "CPY-1234ABCD",
  case_type: "CUSTOMIZED_COPY",
  title: "The killing of Daenerys Targaryen (Custom Copy)",
  is_confirmed: false,
};

const SMALL_CATALOGUE: ModelCatalogueOut = {
  models: [
    {
      id: "mock/one",
      provider: "mock",
      model_name: "one",
      display_name: "Mock One",
      is_mock: true,
      available: true,
      notes: "",
    },
  ],
  multi_model_room_available: false,
  multi_model_room_reason: "Multi-Model Room requires 7 distinct available model identities; only 1 available.",
};

describe("The Tribunal UI", () => {
  it("gates landing actions and hides nav links when signed out", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/auth/me")) {
          return { ok: false, status: 401, json: async () => ({ detail: "Unauthorized" }) };
        }
        if (url.includes("/api/models")) {
          return { ok: true, status: 200, json: async () => SMALL_CATALOGUE };
        }
        if (url.includes("/api/cases")) {
          return { ok: true, status: 200, json: async () => [SAMPLE_CASE] };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      })
    );

    render(<App />);

    // Signed-out navbar shows only brand + Log in + Sign up
    expect(screen.getByRole("button", { name: /The Tribunal/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Log in" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign up" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Primary navigation" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Sign in to save sessions/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/No combined AI verdicts/i)).not.toBeInTheDocument();

    // Clicking Explore Case Library redirects to auth
    fireEvent.click(screen.getByRole("button", { name: /Explore Case Library/i }));
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();

    // Back home and click Create a custom case -> auth
    fireEvent.click(screen.getByRole("button", { name: /The Tribunal/i }));
    fireEvent.click(screen.getByRole("button", { name: "Create a custom case" }));
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();

    // Back home and wait for featured case -> Inspect charge sheet -> auth
    fireEvent.click(screen.getByRole("button", { name: /The Tribunal/i }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Inspect charge sheet/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Inspect charge sheet/i }));
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  });

  it("supports two-step Library->Workspace navigation, prominent filter toolbar, tabbed charge-sheet review, and blocks Multi-Model Room when <7 models exist", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/auth/me")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              id: "u1",
              email: "user@example.com",
              display_name: "Reviewer",
              created_at: "2026-12-18T00:00:00Z",
            }),
          };
        }
        if (url.includes("/api/sessions")) {
          return { ok: true, status: 200, json: async () => [] };
        }
        if (url.includes("/api/models")) {
          return { ok: true, status: 200, json: async () => SMALL_CATALOGUE };
        }
        if (url.includes("/api/cases/TRB-JS-001/advocates")) {
          return { ok: true, status: 200, json: async () => ({ advocates: [] }) };
        }
        if (url.includes("/api/profiles/judges")) {
          return { ok: true, status: 200, json: async () => ({ judges: [] }) };
        }
        if (url.includes("/api/cases")) {
          return { ok: true, status: 200, json: async () => [SAMPLE_CASE] };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      })
    );

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("navigation", { name: "Primary navigation" })).toBeInTheDocument();
    });
    // Signed-in users land directly on Cases with no Overview tab
    expect(screen.queryByRole("button", { name: "Overview" })).not.toBeInTheDocument();
    expect(screen.getByRole("search", { name: "Filter cases" })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Showing 1 of 1 cases")).toBeInTheDocument();
    });

    // Base case never offers a Delete button
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();

    // Step 1: Library card shows "Open workspace →" and hides full fact lists until opened
    expect(screen.queryByRole("tab", { name: /Agreed Facts/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Open workspace/i }));

    // Step 2: Workspace shows breadcrumb, pinned central question, tabbed sections, and launch panel
    const breadcrumb = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(breadcrumb).toBeInTheDocument();
    expect(screen.getByText("Needs 7 models")).toBeInTheDocument();
    expect(screen.getByText(/Confirm you've reviewed the charge sheet to start/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Start Tribunal/i })).toBeDisabled();

    const factsTab = screen.getByRole("tab", { name: "Agreed Facts (1)" });
    const claimsTab = screen.getByRole("tab", { name: "Disputed Claims (1)" });

    fireEvent.click(factsTab);
    expect(screen.getByText(/Surrender bells rang/i)).toBeInTheDocument();

    fireEvent.click(claimsTab);
    expect(screen.getByText(/More mass killing was imminent/i)).toBeInTheDocument();

    const multiRadio = screen.getByRole("radio", { name: /Multi-Model Room/i });
    expect(multiRadio).toBeDisabled();

    // Returning to library via breadcrumb restores cards
    fireEvent.click(within(breadcrumb).getByRole("button", { name: "Cases" }));
    expect(screen.getByRole("button", { name: /Open workspace/i })).toBeInTheDocument();
  });

  it("opens pre-filled Case Builder in edit mode when Duplicate is clicked and supports deleting copies", async () => {
    let currentCases: ChargeSheet[] = [SAMPLE_CASE, CUSTOM_COPY];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/auth/me")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: "u1",
            email: "user@example.com",
            display_name: "Reviewer",
            created_at: "2026-12-18T00:00:00Z",
          }),
        };
      }
      if (url.includes("/api/models")) {
        return { ok: true, status: 200, json: async () => SMALL_CATALOGUE };
      }
      if (url.includes("/api/sessions")) {
        return { ok: true, status: 200, json: async () => [] };
      }
      if (url.includes(`/api/cases/${CUSTOM_COPY.case_id}`) && init?.method === "DELETE") {
        currentCases = [SAMPLE_CASE];
        return {
          ok: true,
          status: 200,
          json: async () => ({ message: "Deleted", case_id: CUSTOM_COPY.case_id }),
        };
      }
      if (url.includes("/api/cases/TRB-JS-001/duplicate") && init?.method === "POST") {
        return { ok: true, status: 201, json: async () => CUSTOM_COPY };
      }
      if (url.includes("/api/cases")) {
        return { ok: true, status: 200, json: async () => currentCases };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);

    // Navigate from landing page to Cases once signed-in navbar appears
    fireEvent.click(await screen.findByRole("button", { name: "Cases" }));

    // Log out is tucked inside the account dropdown, not shown directly in navbar
    expect(screen.queryByRole("menuitem", { name: "Log out" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Reviewer/i }));
    expect(screen.getByRole("menuitem", { name: "Log out" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menuitem", { name: "Log out" })).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
    });

    // Inline delete confirmation hides Open workspace and Edit on that card
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(screen.getByRole("button", { name: "Confirm delete" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirm delete" }));

    await waitFor(() => {
      expect(screen.getByText("Showing 1 of 1 cases")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();

    // Duplicate opens Case Builder in edit mode
    fireEvent.click(screen.getByRole("button", { name: "Duplicate" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Edit draft:/i })).toBeInTheDocument();
      expect(screen.getByLabelText("Case title")).toHaveValue(CUSTOM_COPY.title);
    });
    fireEvent.click(screen.getByRole("button", { name: /Continue to facts & rules/i }));
    fireEvent.click(screen.getByRole("button", { name: /Review charge sheet/i }));
    expect(screen.getByRole("button", { name: "Approve & confirm case" })).toBeInTheDocument();
  });

  it("displays separate judge rulings, never shows a verdict for invalid/failed judges, renders untrusted text safely, and supports UNDECIDED human judgment", () => {
    const partialSession: SessionDetailOut = {
      id: "sess-1",
      case_id: "case-uuid",
      case_code: "TRB-JS-001",
      case_title: SAMPLE_CASE.title,
      case_version: "1.0",
      case_snapshot: SAMPLE_CASE,
      mode: "SINGLE_MODEL_COURTROOM",
      model_assignments: {
        advocate_1: "mock/one",
        advocate_2: "mock/one",
        advocate_3: "mock/one",
        advocate_4: "mock/one",
        judge_1: "mock/one",
        judge_2: "mock/one",
        judge_3: "mock/one",
      },
      status: "PARTIAL",
      agent_runs: [
        {
          id: "a1",
          role_key: "advocate_1",
          role_type: "ADVOCATE",
          display_name: "Jon Snow",
          assigned_model: "mock/one",
          status: "COMPLETED",
          latest_attempt_number: 1,
          output: {
            position: "<script>alert('xss')</script> Last resort.",
            argument: ["Point 1", "Point 2", "Point 3"],
            strongest_point_against: "No trial",
            strongest_point_answer: "Urgency",
            doubt: "What if restraint worked?",
            closing: "Leave it to the judges.",
          },
          validation_errors: null,
          error_category: null,
          error_message: null,
          input_tokens: 100,
          output_tokens: 50,
          cost_usd: 0,
          latency_ms: 10,
        },
        {
          id: "a2",
          role_key: "advocate_2",
          role_type: "ADVOCATE",
          display_name: "Tyrion Lannister",
          assigned_model: "mock/one",
          status: "COMPLETED",
          latest_attempt_number: 1,
          output: {
            position: "Reasonable prevention.",
            argument: ["P1", "P2", "P3"],
            strongest_point_against: "Advice bias",
            strongest_point_answer: "Evidence supports risk",
            doubt: "Alternative restraint",
            closing: "Leave it to judges.",
          },
          validation_errors: null,
          error_category: null,
          error_message: null,
          input_tokens: 100,
          output_tokens: 50,
          cost_usd: 0,
          latency_ms: 10,
        },
        {
          id: "a3",
          role_key: "advocate_3",
          role_type: "ADVOCATE",
          display_name: "Daenerys Targaryen",
          assigned_model: "mock/one",
          status: "COMPLETED",
          latest_attempt_number: 1,
          output: {
            position: "Unauthorized private killing.",
            argument: ["P1", "P2", "P3"],
            strongest_point_against: "King's Landing",
            strongest_point_answer: "Still no private right to execute",
            doubt: "Future intent",
            closing: "Leave it to judges.",
          },
          validation_errors: null,
          error_category: null,
          error_message: null,
          input_tokens: 100,
          output_tokens: 50,
          cost_usd: 0,
          latency_ms: 10,
        },
        {
          id: "a4",
          role_key: "advocate_4",
          role_type: "ADVOCATE",
          display_name: "Grey Worm",
          assigned_model: "mock/one",
          status: "COMPLETED",
          latest_attempt_number: 1,
          output: {
            position: "Betrayal without trial.",
            argument: ["P1", "P2", "P3"],
            strongest_point_against: "Executed prisoners",
            strongest_point_answer: "Does not excuse assassination",
            doubt: "Imminent danger",
            closing: "Leave it to judges.",
          },
          validation_errors: null,
          error_category: null,
          error_message: null,
          input_tokens: 100,
          output_tokens: 50,
          cost_usd: 0,
          latency_ms: 10,
        },
        {
          id: "j1",
          role_key: "judge_1",
          role_type: "JUDGE",
          display_name: "Judge A — Duty and Right",
          assigned_model: "mock/one",
          status: "COMPLETED",
          latest_attempt_number: 1,
          output: {
            verdict: "NOT JUSTIFIED",
            main_principle: "Public lawful authority",
            reasons: ["No trial", "Unarmed"],
            strongest_objection: "Collapsed courts",
            strongest_objection_answer: "Private killing stays forbidden",
            doubt: "Imminent attack",
          },
          validation_errors: null,
          error_category: null,
          error_message: null,
          input_tokens: 100,
          output_tokens: 50,
          cost_usd: 0,
          latency_ms: 10,
        },
        {
          id: "j2",
          role_key: "judge_2",
          role_type: "JUDGE",
          display_name: "Judge B — Harm and Liberty",
          assigned_model: "mock/one",
          status: "INVALID_OUTPUT",
          latest_attempt_number: 1,
          output: null,
          validation_errors: ["verdict: Input should be 'JUSTIFIED' or 'NOT JUSTIFIED'"],
          error_category: "SCHEMA_VALIDATION_FAILED",
          error_message: "Output failed required role schema validation.",
          input_tokens: 100,
          output_tokens: 20,
          cost_usd: 0,
          latency_ms: 10,
        },
        {
          id: "j3",
          role_key: "judge_3",
          role_type: "JUDGE",
          display_name: "Judge C — Power and Responsibility",
          assigned_model: "mock/one",
          status: "FAILED",
          latest_attempt_number: 1,
          output: null,
          validation_errors: null,
          error_category: "TIMEOUT",
          error_message: "Provider timed out.",
          input_tokens: null,
          output_tokens: null,
          cost_usd: null,
          latency_ms: 30000,
        },
      ],
      human_judgment: null,
      created_at: "2026-12-17T12:00:00Z",
      updated_at: "2026-12-17T12:01:00Z",
    };

    render(
      <SessionDetailView
        session={partialSession}
        onSessionUpdated={vi.fn()}
        onBackToSessions={vi.fn()}
      />
    );

    expect(screen.getByText(/Partial session:/i)).toBeInTheDocument();

    // Persistent View Charge Sheet drawer works from any stage
    fireEvent.click(screen.getByRole("button", { name: "View Charge Sheet" }));
    expect(screen.getByRole("dialog", { name: "Case Charge Sheet" })).toBeInTheDocument();
    expect(screen.getByText(/Surrender bells rang/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "Case Charge Sheet" })).not.toBeInTheDocument();

    // Stage 1 (default): Hear both sides (Defense & Prosecution) with escaped untrusted text
    expect(screen.getByRole("heading", { name: /Stage 1: Hear both sides/i })).toBeInTheDocument();
    expect(screen.getByText(/<script>alert\('xss'\)<\/script>/)).toBeInTheDocument();

    // Stage 2: Independent Judge Rulings
    fireEvent.click(screen.getByRole("button", { name: /Continue to Judge Rulings/i }));
    expect(screen.getAllByText(/Independent verdict/i)).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Retry judge" })).toHaveLength(2);

    // Stage 3: Presentation-only Compare & Weigh matrix
    fireEvent.click(screen.getByRole("button", { name: "Compare & Weigh →" }));
    expect(screen.getByRole("heading", { name: "Compare & Weigh" })).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText(/Public lawful authority/i)).toBeInTheDocument();

    // Stage 4: Separate Human Judgment with reflection prompts and context
    fireEvent.click(screen.getByRole("button", { name: /Proceed to Your Judgment/i }));
    expect(screen.getByText("Reflection prompts (optional)")).toBeInTheDocument();
    expect(screen.getByText(/Judge A/i)).toBeInTheDocument();
    const undecidedRadio = screen.getByRole("radio", { name: "UNDECIDED" });
    fireEvent.click(undecidedRadio);
    expect(undecidedRadio).toBeChecked();

    // Audit log is available quietly on demand
    expect(screen.getByRole("button", { name: "Technical / Audit log" })).toBeInTheDocument();
  });

  it("provides ChatGPT/Claude deep links and imports validated case JSON into review and approval", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/auth/me")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: "u1",
            email: "user@example.com",
            display_name: "Reviewer",
            created_at: "2026-12-18T00:00:00Z",
          }),
        };
      }
      if (url.includes("/api/models")) {
        return { ok: true, status: 200, json: async () => SMALL_CATALOGUE };
      }
      if (url.includes("/api/sessions")) {
        return { ok: true, status: 200, json: async () => [] };
      }
      if (url.includes("/api/cases/import") && init?.method === "POST") {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            valid: true,
            errors: [],
            warnings: ["Imported as an editable draft."],
            draft: {
              title: "Facial recognition in public spaces",
              category: "Public Safety & Technology Policy",
              summary: "City deployed facial recognition cameras.",
              decision_maker: "City Council",
              central_question: "Was City Council's decision justified?",
              charge_or_action: "Deployed facial recognition cameras across public spaces.",
              background: "City deployed cameras to reduce crime.",
              agreed_facts: [{ id: "fact-1", text: "City deployed cameras across public spaces." }],
              disputed_claims: [
                { id: "claim-1", topic: "Privacy", text: "Critics say it violates citizen privacy." },
              ],
              evidence_boundary: {
                allowed_sources: ["Approved charge sheet"],
                exclusions: ["Hindsight events"],
                rules_for_using_evidence: ["Label guesses clearly."],
              },
              deliberation_questions: [{ topic: "Necessity", question: "Was it necessary?" }],
              source_references: [],
              advocates: [
                { role_key: "advocate_1", display_name: "Public Safety Official", side: "DEFENSE", subtitle: "Defense", task: "Support the cameras." },
                { role_key: "advocate_2", display_name: "Operations Lead", side: "DEFENSE", subtitle: "Defense", task: "Defend operational need." },
                { role_key: "advocate_3", display_name: "Civil Liberties Advocate", side: "PROSECUTION", subtitle: "Prosecution", task: "Challenge privacy impact." },
                { role_key: "advocate_4", display_name: "Affected Resident", side: "PROSECUTION", subtitle: "Prosecution", task: "Question oversight." },
              ],
            },
          }),
        };
      }
      if (url.includes("/api/cases")) {
        return { ok: true, status: 200, json: async () => [SAMPLE_CASE] };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Create case" }));

    // Step 1: Deep links and Copy instructions are present (manual story box is sunset)
    expect(screen.getByRole("link", { name: /Continue with ChatGPT/i })).toHaveAttribute(
      "href",
      expect.stringContaining("https://chatgpt.com/?q=")
    );
    expect(screen.getByRole("link", { name: /Continue with Claude/i })).toHaveAttribute(
      "href",
      expect.stringContaining("https://claude.ai/new?q=")
    );
    expect(screen.getByRole("button", { name: "Copy instructions" })).toBeInTheDocument();

    // Paste JSON and import
    fireEvent.change(screen.getByLabelText("Paste JSON from your AI assistant"), {
      target: { value: '{"title":"Facial recognition in public spaces"}' },
    });
    fireEvent.click(screen.getByRole("button", { name: /Validate & import draft/i }));

    // Step 2: Populated central question and 4 custom advocates
    await waitFor(() => {
      expect(screen.getByLabelText("Central question for the Tribunal")).toHaveValue(
        "Was City Council's decision justified?"
      );
    });
    expect(screen.getByDisplayValue("Public Safety Official")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Civil Liberties Advocate")).toBeInTheDocument();

    // Step 3 -> Step 4
    fireEvent.click(screen.getByRole("button", { name: /Continue to facts & rules/i }));
    fireEvent.click(screen.getByRole("button", { name: /Review charge sheet/i }));
    expect(screen.getByRole("button", { name: "Save as draft" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve & confirm case" })).toBeInTheDocument();
  });
});
