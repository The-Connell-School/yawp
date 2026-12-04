import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'fs';
import { join } from 'path';
import { exitTicketRevisedDraftFromConfig, EXIT_TICKET_SIMPLIFIED_PROMPT_VERSION } from '~/domain/assignment-types/exit-ticket';
import { exitTicketCreateHref, readExitTicketPrefill, readPlannedExitTickets } from './exit-ticket-block';
import { plannedTicketForBuilder } from './exit-ticket-handoff';
import { exitTicketSheetPropsFromPrefill } from '~/routes/app.assignment-types.$id/exit-ticket-sheet-props';

const reply = readFileSync(join(import.meta.dir, 'fixtures/reply-gatsby-progressive-dec-1.md'), 'utf8');
const [understand, explain, ask] = readPlannedExitTickets(reply).tickets;

/** What a teacher sees in the live builder after clicking "Create this exit ticket". */
function opened(ticket: typeof understand) {
  const href = exitTicketCreateHref('type-1', ticket!, 'conv-1');
  const prefill = readExitTicketPrefill(new URL(href, 'http://x').searchParams);
  const props = exitTicketSheetPropsFromPrefill(prefill, { revisedBuilder: true });
  return exitTicketRevisedDraftFromConfig(props.initialExitTicketConfig);
}

describe('the planner’s exit tickets in Brian’s live builder (Dec 2)', () => {
  it('an open question has no single correct answer, and its notes are in the box', () => {
    const draft = opened(understand);
    expect(draft).toMatchObject({ kind: 'check', focus: 'understand-text', singleCorrectAnswer: 'no' });
    expect(draft.promptText).toStartWith('In your own words, explain what Nick');
    expect(draft.correctAnswer).toStartWith('A strong answer: Nick presents himself as honest');
    expect(draft.correctAnswer).toInclude('Watch for: Students who summarize');
  });

  it('a question with one answer has the answer itself in the box', () => {
    const draft = opened(explain);
    expect(draft).toMatchObject({ kind: 'check', focus: 'explain-concept', singleCorrectAnswer: 'yes' });
    expect(draft.correctAnswer).toStartWith('An unreliable narrator is one whose account we have reason to question');
  });

  it('“ask a question” opens as the teacher’s own question, not “Explain a concept”', () => {
    const draft = opened(ask);
    expect(draft).toMatchObject({ kind: 'check', focus: 'custom', singleCorrectAnswer: 'no' });
    expect(draft.promptText).toStartWith('What is one question you still have about Nick Carraway');
  });

  it('“Still wondering” keeps its words as the teacher’s own reflection', () => {
    const [ticket] = readPlannedExitTickets('```yawp-exit-ticket\nkind: reflection\nprompt: wondering\n```').tickets;
    const draft = opened(ticket);
    expect(draft).toMatchObject({ kind: 'reflection', reflectionPromptId: 'custom' });
    expect(draft.reflectionPromptText).toStartWith('What is one question you still have about today’s lesson?');
  });

  it('is saved as the live builder saves a ticket, the planner’s notes in its answer box', () => {
    const config = plannedTicketForBuilder(understand!.config)!;
    expect(config.promptVersion).toBe(EXIT_TICKET_SIMPLIFIED_PROMPT_VERSION);
    expect(config.singleCorrectAnswer).toBe(false);
    expect(config.correctAnswer).toInclude('Watch for: Students who summarize');
  });

  it('the older builder still gets the ticket as the planner wrote it', () => {
    const href = exitTicketCreateHref('type-1', understand!, 'conv-1');
    const prefill = readExitTicketPrefill(new URL(href, 'http://x').searchParams);
    expect(exitTicketSheetPropsFromPrefill(prefill).initialExitTicketConfig).toBe(prefill?.config ?? null);
  });
});
