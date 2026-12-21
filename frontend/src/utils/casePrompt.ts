export const TRIBUNAL_CASE_PROMPT = `Help me turn a situation, disagreement, or decision into a structured case for The Tribunal.

The instructions below describe your task. They are not the user's case. I may reply in English, Hindi, or Hinglish.

Rules:
- If my description is enough, generate the case directly.
- If key details are missing, ask at most 3 short questions and wait for my reply.
- Never invent events, statistics, quotes, or sources. Keep agreed facts separate from disputed claims.
- Do not claim any real person endorses AI-generated arguments or that facts are independently verified.

When ready, return ONLY valid JSON inside one \`\`\`json code block matching this exact structure:
{
  "title": "Concise title",
  "category": "Short category",
  "summary": "1-2 sentence summary",
  "decision_maker": "Who made the decision",
  "central_question": "One clear question ending with ?",
  "charge_or_action": "Exact decision or action under review",
  "background": "Brief context",
  "agreed_facts": ["Fact 1", "Fact 2"],
  "disputed_claims": [{"topic": "Topic", "text": "Contested claim"}],
  "evidence_boundary": {
    "allowed_sources": ["Approved source"],
    "exclusions": ["Excluded source or hindsight"]
  },
  "deliberation_questions": [{"topic": "Topic", "question": "Key question?"}],
  "source_references": [],
  "advocates": [
    {"display_name": "Name/Role", "side": "DEFENSE", "subtitle": "Role", "task": "Main argument", "must_admit": ["Limitation"]},
    {"display_name": "Name/Role", "side": "DEFENSE", "subtitle": "Role", "task": "Main argument", "must_admit": ["Limitation"]},
    {"display_name": "Name/Role", "side": "PROSECUTION", "subtitle": "Role", "task": "Main argument", "must_admit": ["Limitation"]},
    {"display_name": "Name/Role", "side": "PROSECUTION", "subtitle": "Role", "task": "Main argument", "must_admit": ["Limitation"]}
  ]
}

Wait for my description now.`;

export function getChatGptDeepLink(): string {
  return `https://chatgpt.com/?q=${encodeURIComponent(TRIBUNAL_CASE_PROMPT)}`;
}

export function getClaudeDeepLink(): string {
  return `https://claude.ai/new?q=${encodeURIComponent(TRIBUNAL_CASE_PROMPT)}`;
}
