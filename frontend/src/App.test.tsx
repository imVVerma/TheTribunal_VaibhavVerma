import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
  it("renders navigation, separated agreed facts vs disputed claims, and blocks Multi-Model Room when <7 models exist", async () => {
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

    expect(screen.getByRole("heading", { name: "The Tribunal" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cases" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create a case" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "My sessions" })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/Surrender bells rang/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Agreed facts \(established for this case\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Disputed claims \(open to challenge\)/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Multi-Model Room requires 7 distinct available model identities/i)
    ).toBeInTheDocument();

    const multiRadio = screen.getByRole("radio", { name: /Multi-Model Room/i });
    expect(multiRadio).toBeDisabled();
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

    // Partial banner visible, script text rendered literally as plain text
    expect(screen.getByText(/Partial session:/i)).toBeInTheDocument();
    expect(screen.getByText(/<script>alert\('xss'\)<\/script>/)).toBeInTheDocument();

    // Only one independent verdict box is rendered (Judge A); invalid/failed judges show Retry buttons instead
    expect(screen.getAllByText(/Independent verdict/i)).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Retry judge" })).toHaveLength(2);

    // Human judgment includes UNDECIDED separate from AI judge verdicts
    const undecidedRadio = screen.getByRole("radio", { name: "UNDECIDED" });
    fireEvent.click(undecidedRadio);
    expect(undecidedRadio).toBeChecked();
  });
});
