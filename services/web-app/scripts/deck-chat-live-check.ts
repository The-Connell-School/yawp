/**
 * Ask Yawp! in the deck studio, against the real model (Kevin, Dec 6).
 *
 * The unit tests hold the prompt's words and the page's plumbing; only the
 * model can show it acts on a broad request instead of asking, asks with
 * choices when it truly can't tell, and reads a tapped answer as one. Four
 * conversations, each checked, through the same `runDeckCommand` the route
 * uses, with the model called directly (no budget, no usage log).
 *
 *   ANTHROPIC_API_KEY=… bun scripts/deck-chat-live-check.ts
 *   DECK_CHAT_LIVE_CHECK_DRY=1 bun scripts/deck-chat-live-check.ts   # canned answers: checks the harness, not the model
 *
 * Exits 0 when every check passes, 1 when one fails, 2 with no key.
 */
import Anthropic from '@anthropic-ai/sdk';
import { DEFAULT_ANTHROPIC_MODEL } from '~/config/default-anthropic-model';
import type { DeckHistoryTurn } from '~/domain/lesson-planner/deck-command';
import { runDeckCommand } from '~/domain/lesson-planner/deck-command.server';
import { deckDurationMinutes, type SlideDeck } from '~/domain/lesson-planner/slide-deck';

const DECK: SlideDeck = {
  title: 'Fahrenheit 451, Part 2: The Sieve and the Sand',
  unit: 'Fahrenheit 451',
  kit: 'v4.1',
  slides: [
    { layout: 'title', title: 'The Sieve and the Sand', subtitle: 'Fahrenheit 451, Part 2', speakerNotes: 'Welcome them back to Montag.', minutes: 2 },
    { layout: 'bullets', title: 'Where we left Montag', bullets: ['He has hidden books in the air vent', 'Mildred has seen them', 'Beatty knows something is wrong'], speakerNotes: 'Quick recap.', minutes: 8 },
    { layout: 'bullets', title: 'The subway scene', bullets: ['Montag tries to memorize the Bible', 'The Denham’s Dentifrice ad drowns him out', 'The sieve: pouring sand that never fills'], speakerNotes: 'Read pp. 73–75 aloud.', minutes: 22 },
    { layout: 'discuss', title: 'Why is Faber afraid?', question: 'What does Faber mean when he calls himself a coward?', stem: 'Faber is afraid because…', speakerNotes: 'Pair, then share.', minutes: 15 },
    { layout: 'exit', title: 'Before you go', body: 'In one sentence: what is the sieve, and what is the sand?', button: 'Exit ticket', speakerNotes: 'Collect at the door.', minutes: 8 },
  ],
};
const PERIOD = 50;

const dry = process.env.DECK_CHAT_LIVE_CHECK_DRY === '1';
if (!dry && !process.env.ANTHROPIC_API_KEY) {
  console.error('No ANTHROPIC_API_KEY: nothing to check against. Add a key, or run with DECK_CHAT_LIVE_CHECK_DRY=1 to check the harness.');
  process.exit(2);
}

const CANNED: string[] = [
  '{"reply": "Opened with a big question on memory.", "ops": [{"op": "add_slide", "after": 1, "with": {"layout": "discuss", "title": "Big questions", "question": "Is a society that forgets its books free?", "speakerNotes": "Three voices."}}]}',
  '{"reply": "Which slide do you mean?", "ops": [], "choices": ["Where we left Montag", "The subway scene"]}',
  '{"reply": "Cut the recap to the three facts that matter.", "ops": [{"op": "replace_slide", "slide": 2, "with": {"bullets": ["Books in the vent", "Mildred knows", "Beatty suspects"]}}]}',
  '{"reply": "Trimmed the reading to fit.", "ops": [{"op": "replace_slide", "slide": 3, "with": {"minutes": 17}}]}',
];
const client = dry ? null : new Anthropic();
const complete = (async ({ system, user, maxTokens }: { system: string; user: string; maxTokens?: number }) => {
  if (!client) return CANNED.shift() ?? '{"reply": "ok"}';
  const message = await client.messages.create({
    model: process.env.AI_MODEL ?? DEFAULT_ANTHROPIC_MODEL,
    max_tokens: maxTokens ?? 8000,
    system,
    messages: [{ role: 'user', content: user }],
  });
  return message.content.map((block) => (block.type === 'text' ? block.text : '')).join('');
}) as unknown as Parameters<typeof runDeckCommand>[0]['complete'];

const request = new Request('http://localhost/live-check', { method: 'POST' });
const access = { membership: { id: 'live-check', organization: { id: 'live-check', numOfTeacherSeats: 1 } } };
const ask = (line: string, deck = DECK, history: DeckHistoryTurn[] = []) =>
  runDeckCommand({ request, access, deck, line, selection: null, periodMinutes: PERIOD, history, complete });

const results: string[] = [];
let failed = 0;
function check(name: string, ok: boolean, detail: string) {
  if (!ok) failed++;
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      ${detail}`);
}

// 1. A broad request about the whole deck is made, not questioned.
const broad = await ask('Make the deck more of a thematic introduction');
check('broad request: changed, not asked', broad.applied, `reply: ${broad.reply}`);

// 2. A line that could mean two slides is asked about, with choices to tap.
const vague = await ask('fix the second one');
check(
  'vague line: a question with 2–3 choices, nothing changed',
  !vague.applied && (vague.choices?.length ?? 0) >= 2,
  `reply: ${vague.reply} · choices: ${JSON.stringify(vague.choices ?? [])}`
);

// 3. The tapped answer, with the conversation, is read as the answer.
const answer = vague.choices?.[0] ?? 'The recap slide';
const followUp = await ask(answer, DECK, [
  { from: 'teacher', text: 'fix the second one' },
  { from: 'yawp', text: vague.reply },
]);
check('a tapped answer is acted on', followUp.applied, `line: ${answer} · reply: ${followUp.reply}`);

// 4. "Fit it to 50 minutes" on a 55-minute deck.
const fit = await ask(`Fit it to ${PERIOD} minutes`);
const minutes = fit.deck ? deckDurationMinutes(fit.deck) : deckDurationMinutes(DECK);
check(`fit to ${PERIOD} minutes`, fit.applied && minutes <= PERIOD, `now ${minutes} minutes (was ${deckDurationMinutes(DECK)}) · reply: ${fit.reply}`);

console.log(`${dry ? 'DRY RUN (canned answers; the model was not called)' : `Model: ${process.env.AI_MODEL ?? DEFAULT_ANTHROPIC_MODEL}`}\n`);
console.log(results.join('\n'));
process.exit(failed ? 1 : 0);
