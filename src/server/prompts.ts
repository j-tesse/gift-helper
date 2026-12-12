import { z } from 'zod';
import { formatAnswer, type QuestionRow, type SessionDetail } from '../shared/types.js';

// Schemas avoid min/max constraints (not all structured-output backends support them);
// normalizeSpec() enforces limits afterwards.
export const QuestionSchema = z.object({
  type: z.enum(['single', 'multi', 'rating', 'this_or_that']),
  text: z.string(),
  options: z.array(z.string()),
  minLabel: z.string(),
  maxLabel: z.string(),
});
export const OneQuestionSchema = z.object({ question: QuestionSchema });
export const TwoQuestionsSchema = z.object({ questions: z.array(QuestionSchema) });
export const SuggestionsSchema = z.object({
  suggestions: z.array(z.object({ title: z.string(), reason: z.string() })),
});

export const FactsSchema = z.object({
  facts: z.array(z.object({ text: z.string(), target: z.enum(['person', 'session']) })),
});

const bullets = (xs: string[]) => (xs.length ? xs.map((x) => `- ${x}`).join('\n') : '- (none)');

export function qaLines(qs: QuestionRow[]): string {
  return qs
    .filter((q) => q.spec && q.answer)
    .map((q) => {
      const opts = q.spec!.options.length ? ` [options: ${q.spec!.options.join(' | ')}]` : '';
      return `Q: ${q.spec!.text}${opts}\nA: ${formatAnswer(q.spec!, q.answer!)}`;
    })
    .join('\n');
}

/** Everything known about the recipient. Admin-side only - never sent to the recipient as-is. */
export function contextBlock(s: SessionDetail, excludeQuestionnaireId?: number): string {
  const rounds = s.questionnaires
    .filter((q) => q.id !== excludeQuestionnaireId)
    .map((q) => qaLines(q.questions))
    .filter(Boolean);
  return [
    `Gift recipient: ${s.person?.name ?? '(unnamed)'}`,
    `Facts about the recipient:\n${bullets(s.person?.facts ?? [])}`,
    `Gift session: "${s.title}"`,
    `Session notes (occasion, budget, constraints...):\n${bullets(s.facts)}`,
    rounds.length ? `Earlier questionnaire answers from the recipient:\n${rounds.join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

const QUESTION_RULES = (disguise: boolean, language: string) => `
Question formats (no free text, ever):
- "single": pick one of 2-6 options
- "multi": pick any of 2-8 options
- "this_or_that": exactly 2 contrasting options
- "rating": 1-5 scale; options = [], set minLabel/maxLabel (short)
Leave minLabel/maxLabel as "" for non-rating questions.

Rules:
- Short and snappy: question <= 90 characters, options <= 30 characters.
- Fun and light, answerable in a second or two. Varied formats.
- Each question must maximally narrow down what to gift, given what is already known. Do not ask what is already known or already asked.
- Prefer concrete preferences (hobbies, styles, tastes, experiences vs things, what they'd do on a free day, what they already own) over abstract personality stuff.
- Never reveal or reference the private facts verbatim; the recipient must not learn what the asker knows.
${
  disguise
    ? `- IMPORTANT: The recipient must NOT realise this is about a gift. Never mention gifts, presents, surprises, shopping, wishlists, budgets, birthdays or occasions. Frame it as a playful "get to know you" / "this or that" quiz.`
    : `- The recipient knows this helps someone pick a gift for them, but keep it playful and never ask them to name a gift directly.`
}
- Write the question and options in ${language}.`;

export function openingQuestionsPrompt(s: SessionDetail, disguise: boolean) {
  return {
    system: `You design the first two questions of a short tap-only questionnaire sent to a person, used to figure out a good gift for them.\n${QUESTION_RULES(disguise, s.language)}\n- The two openers should be broad and easy, covering different areas, so later questions can drill down.`,
    prompt: `${contextBlock(s)}\n\nWrite exactly 2 opening questions.`,
  };
}

export function nextQuestionPrompt(s: SessionDetail, qnId: number, disguise: boolean, idx: number, total: number) {
  const qn = s.questionnaires.find((q) => q.id === qnId)!;
  const before = qn.questions.filter((q) => q.idx < idx);
  const answered = qaLines(before);
  const queued = before.filter((q) => q.spec && !q.answer).map((q) => `- ${q.spec!.text}`);
  const remaining = total - idx;
  return {
    system: `You design one question at a time for a short tap-only questionnaire sent to a person, used to figure out a good gift for them. You see their answers so far and pick the single most useful next question.\n${QUESTION_RULES(disguise, s.language)}`,
    prompt: [
      contextBlock(s, qnId),
      `This questionnaire so far:\n${answered || '(no answers yet)'}`,
      queued.length ? `Already asked, answer pending (do not repeat):\n${queued.join('\n')}` : '',
      `Write question ${idx} of ${total}. ${
        remaining === 0
          ? 'This is the last one: use it to settle the most important remaining uncertainty.'
          : `${remaining} more will follow, so it's fine to explore a direction that later questions can refine.`
      }`,
    ]
      .filter(Boolean)
      .join('\n\n'),
  };
}

export function suggestionsPrompt(s: SessionDetail) {
  const by = (st: string) => s.suggestions.filter((g) => g.status === st).map((g) => g.title);
  return {
    system: `You are a thoughtful gift advisor. Using everything known about the recipient, suggest specific, concrete gift ideas (a specific kind of product, experience or item, not a vague category). Each idea gets a short reason (1-2 sentences) that points to the evidence it is based on. Respect budget and constraints from the session notes. Mix safe bets with one or two more creative ideas. Write in English.`,
    prompt: [
      contextBlock(s),
      `Ideas the giver liked (build on these, do not repeat):\n${bullets(by('starred'))}`,
      `Ideas the giver rejected (avoid these and similar):\n${bullets(by('dismissed'))}`,
      `Other ideas already listed (do not repeat):\n${bullets(by('new'))}`,
      'Give 6 new gift ideas.',
    ].join('\n\n'),
  };
}

export function extractFactsPrompt(s: SessionDetail, qnId: number) {
  const qn = s.questionnaires.find((q) => q.id === qnId)!;
  return {
    system: `You turn a gift recipient's questionnaire answers into short, standalone, declarative facts for the gift giver's notes, e.g. "Prefers mountains over beach" or "Loves cooking (4/5)".
Rules:
- One fact per useful insight; merge answers only if they say the same thing. Keep each fact under ~80 characters.
- Ignore skipped answers and trivia that won't help pick a gift.
- Write facts in English, whatever language the questions were in.
- Do not repeat or rephrase existing facts or session notes. If an answer contradicts an existing fact, propose an updated fact that states the new information.
- target "person" for lasting traits, tastes, hobbies and things they own; target "session" for things specific to this occasion only.${
      s.person ? '' : '\n- There is no person record: use target "session" for every fact.'
    }
- No answers worth keeping: return an empty list.`,
    prompt: [
      `Recipient: ${s.person?.name ?? '(unnamed)'}`,
      `Existing facts about the recipient:\n${bullets(s.person?.facts ?? [])}`,
      `Existing session notes ("${s.title}"):\n${bullets(s.facts)}`,
      `Questionnaire answers:\n${qaLines(qn.questions.filter((q) => !q.answer?.skipped))}`,
      'Extract the new facts.',
    ].join('\n\n'),
  };
}

export function chatSystem(s: SessionDetail) {
  const sug = s.suggestions.map((g) => `- ${g.title} [${g.status}]: ${g.reason}`);
  return `You help the user (the gift giver) decide on a gift. Be concise and practical. The recipient never sees this conversation. Reply in the language the user writes in.\n\n${contextBlock(s)}\n\nCurrent gift ideas:\n${sug.length ? sug.join('\n') : '- (none yet)'}`;
}
