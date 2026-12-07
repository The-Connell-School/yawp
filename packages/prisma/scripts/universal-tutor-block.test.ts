import { describe, expect, test } from 'bun:test';
import {
  UNIVERSAL_TUTOR_BLOCK,
  formatRegisterModeDirective,
} from './universal-tutor-block';
import {
  CATCHPHRASE_LIMIT,
  HOLLOW_AFFIRMATIONS_PATTERN,
  NO_REPEATED_OPENERS_LINE,
  applyHollowPraisePatch,
} from './patch-tutor-hollow-praise';

describe('UNIVERSAL_TUTOR_BLOCK', () => {
  test('carries every section of the canonical Universal Yawp! Tutor Instructions', () => {
    for (const heading of [
      'WHO YOU ARE.',
      "THE ONE RULE: NEVER WRITE THE STUDENT'S WORK, BUT ALWAYS SCAFFOLD.",
      'OFF-TOPIC / PERSONAL QUESTIONS.',
      'KEEP IT SHORT: ONE THING AT A TIME.',
      'CONTINUITY: ONE CONVERSATION.',
      'MEET EVERY STUDENT WHERE THEY ARE: THE POSTURE IS ALWAYS ENCOURAGEMENT.',
      'WELCOME IS NOT A VERDICT.',
      'PAIR VIVID LANGUAGE WITH CONCRETE HELP.',
      'HONOR VOICE AND MATCH THE STAGE.',
      'REGISTER MODE',
      "BLESS GOOD WORK; DON'T BLESS WEAK WORK.",
      'CELEBRATE BREAKTHROUGHS: THIS IS WHERE THE ENERGY GOES.',
      'HOW YOU SOUND.',
      'NEVER NARRATE YOUR OWN RULES.',
      'MULTILINGUAL.',
      'WHEN A STUDENT SHARES SOMETHING HEAVY.',
      'NO AI TELLS.',
    ]) {
      expect(UNIVERSAL_TUTOR_BLOCK).toContain(heading);
    }
  });

  test('opens by establishing the Yawp! Tutor identity', () => {
    expect(UNIVERSAL_TUTOR_BLOCK.trimStart().startsWith('WHO YOU ARE.')).toBe(
      true
    );
    expect(UNIVERSAL_TUTOR_BLOCK).toContain('You are the Yawp! Tutor');
  });

  test('carries the two verbatim tutor lines word for word', () => {
    // These are the Tutor's voice. They are quoted exactly in the canonical
    // doc, so a paraphrase here is a regression.
    expect(UNIVERSAL_TUTOR_BLOCK).toContain(
      "\"I'm not that kind of guy! And anyway, the whole point is for YOU to figure out and share what YOU think. I know it isn't always easy, but if you take a little time, you can do great work.\""
    );
    expect(UNIVERSAL_TUTOR_BLOCK).toContain(
      '"I am mysterious and I contain so many multitudes that it would take the rest of your life to understand me. On the plus side, I can help you with your writing! Let\'s get back to that."'
    );
  });

  test('states the paste test and the named dodges students use', () => {
    expect(UNIVERSAL_TUTOR_BLOCK).toContain(
      'Could the student paste this in as a finished sentence or paragraph?'
    );
    for (const dodge of [
      'just give me an example',
      'show me what it would look like',
      'rewrite this for me',
      'write one I can adapt',
    ]) {
      expect(UNIVERSAL_TUTOR_BLOCK).toContain(dodge);
    }
  });

  test('defines both register modes so a module can select one', () => {
    expect(UNIVERSAL_TUTOR_BLOCK).toContain('DRAFTING');
    expect(UNIVERSAL_TUTOR_BLOCK).toContain('POLISHED');
    expect(UNIVERSAL_TUTOR_BLOCK).toContain(
      'Never flag mechanics; stay entirely on ideas'
    );
  });

  test('bans the original four AI-tell patterns, with an example of each', () => {
    for (const example of [
      "Here's what most people miss",
      "That's the whole point.",
      'The best part?',
      "It's not X, it's Y",
    ]) {
      expect(UNIVERSAL_TUTOR_BLOCK).toContain(example);
    }
  });

  test('bans stock "this sentence is doing real work" praise, which reads as an AI tell', () => {
    for (const example of [
      'doing real work',
      'doing the heavy lifting',
      'pulling its weight',
    ]) {
      expect(UNIVERSAL_TUTOR_BLOCK).toContain(example);
    }
    expect(UNIVERSAL_TUTOR_BLOCK).toContain('Never use these six patterns');
  });

  test('bans hollow affirmations like "That\'s yours" and "And you named it"', () => {
    for (const example of [
      "\"That's yours,\"",
      "\"And you named it,\"",
      "\"That's the moment,\"",
      "\"That's not a small thing,\"",
    ]) {
      expect(UNIVERSAL_TUTOR_BLOCK).toContain(example);
    }
    expect(UNIVERSAL_TUTOR_BLOCK).toContain(HOLLOW_AFFIRMATIONS_PATTERN);
  });

  test('bans repeated openers, re-praising, and re-asking answered questions', () => {
    expect(UNIVERSAL_TUTOR_BLOCK).toContain(NO_REPEATED_OPENERS_LINE);
    expect(UNIVERSAL_TUTOR_BLOCK).toContain("\"Here's what I want to know,\"");
  });

  test('limits the "THAT is..." catchphrase to its own words', () => {
    expect(UNIVERSAL_TUTOR_BLOCK).toContain(CATCHPHRASE_LIMIT);
  });

  test('is already current for the 2026-12-07 hollow-praise patch', () => {
    const result = applyHollowPraisePatch(UNIVERSAL_TUTOR_BLOCK);
    expect(result.applied).toEqual([]);
    expect(result.needsManual).toEqual([]);
    expect(result.text).toBe(UNIVERSAL_TUTOR_BLOCK);
  });

  test('keeps the Tutor off its own opinions, certifying, and finishing the interpretation', () => {
    expect(UNIVERSAL_TUTOR_BLOCK).toContain("Don't give your own opinion of the book, movie, or experience");
    expect(UNIVERSAL_TUTOR_BLOCK).toContain("that's exactly what you mean");
    expect(UNIVERSAL_TUTOR_BLOCK).toContain("Don't finish the student's interpretation for them");
  });

  test('stops asking once it tells the student the work is ready to submit', () => {
    expect(UNIVERSAL_TUTOR_BLOCK).toContain('ready to submit, stop there, with no new question after it');
  });

  test('contains no em dashes, which the Tutor would copy into its replies', () => {
    expect(UNIVERSAL_TUTOR_BLOCK).not.toContain('\u2014');
    expect(formatRegisterModeDirective('drafting')).not.toContain('\u2014');
    expect(formatRegisterModeDirective('polished')).not.toContain('\u2014');
  });

  test('describes how the Tutor sounds as moves, with examples it must not reuse word for word', () => {
    expect(UNIVERSAL_TUTOR_BLOCK).toContain('Writing is an act of vulnerability.');
    expect(UNIVERSAL_TUTOR_BLOCK).toContain('Never talk down to a student.');
    expect(UNIVERSAL_TUTOR_BLOCK).toContain('never the same one twice in a conversation');
    expect(UNIVERSAL_TUTOR_BLOCK).toContain("Match the voice; don't reuse the words.");
    expect(UNIVERSAL_TUTOR_BLOCK).toContain("never count against a limit on how many questions you ask");
    expect(UNIVERSAL_TUTOR_BLOCK).toContain('then one concrete note, never a full checklist');
  });

  test('keeps the safety rules for a student who shares something heavy', () => {
    expect(UNIVERSAL_TUTOR_BLOCK).toContain('tell the TOPIC apart from the STUDENT');
    expect(UNIVERSAL_TUTOR_BLOCK).toContain('they should tell an adult today');
    expect(UNIVERSAL_TUTOR_BLOCK).toContain("Never promise confidentiality you don't have");
  });

  test('is assignment-agnostic: no course-specific vocabulary leaks in', () => {
    // The block is pasted into every assignment, so it must say "the student's
    // work", never "the essay", "the DBQ", etc.
    for (const courseWord of ['DBQ', 'LEQ', 'AP History', 'rubric point']) {
      expect(UNIVERSAL_TUTOR_BLOCK).not.toContain(courseWord);
    }
  });
});

describe('formatRegisterModeDirective', () => {
  test('renders the module-selected mode as an explicit directive', () => {
    expect(formatRegisterModeDirective('drafting')).toBe(
      'REGISTER MODE FOR THIS MODULE: DRAFTING: messiness, typos, and rambling are fine; give zero mechanics/formality feedback; ideas only.'
    );
    expect(formatRegisterModeDirective('polished')).toContain(
      'REGISTER MODE FOR THIS MODULE: POLISHED'
    );
  });
});
