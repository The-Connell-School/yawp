/**
 * AP Lang: Argument Essay prompt library (Dec 10, 2026). Exam-style prompts:
 * a short framing of an idea, then "Write an essay that argues your position
 * on..." Many are adapted from Kevin's PR 227 drafts (Brian: his prompts are
 * welcome); the three that quote a writer use public-domain texts, quoted
 * exactly. No College Board prompt text is used.
 */
export type ApLangArgumentPrompt = {
  id: string;
  title: string;
  /** One to three sentences that frame the idea, as the exam does. */
  context: string;
  /** "Write an essay that argues your position on..." */
  task: string;
};

export const AP_LANG_ARGUMENT_PROMPTS: readonly ApLangArgumentPrompt[] = [
  {
    id: 'ap-lang-arg-simplify',
    title: 'The Value of Simplicity',
    context:
      'In Walden (1854), Henry David Thoreau describes the two years he spent living in a small cabin he built by a pond in Massachusetts. Arguing that most people fill their lives with needless complications, he urges his readers: "Simplify, simplify."',
    task: 'Write an essay that argues your position on the value of living simply.',
  },
  {
    id: 'ap-lang-arg-nonconformity',
    title: 'Nonconformity',
    context:
      'In his essay "Self-Reliance" (1841), Ralph Waldo Emerson writes, "Whoso would be a man, must be a nonconformist." Emerson argues that people too often trade their own judgment for the approval of others.',
    task: 'Write an essay that argues your position on the extent to which nonconformity is necessary to live a meaningful life.',
  },
  {
    id: 'ap-lang-arg-disagreement',
    title: 'The Value of Disagreement',
    context:
      'Families, schools, workplaces, and nations all have to decide how much open disagreement to allow. Some people see disagreement as a threat to unity; others see it as a sign that a group is healthy.',
    task: 'Write an essay that argues your position on the extent to which open disagreement strengthens a community.',
  },
  {
    id: 'ap-lang-arg-tradition',
    title: 'Tradition and Change',
    context:
      'Every institution, from a family to a school to a government, eventually has to choose between keeping what has always worked and trying something new.',
    task: 'Write an essay that argues your position on how much weight a community or institution should give to tradition when deciding whether to change.',
  },
  {
    id: 'ap-lang-arg-success',
    title: 'What Counts as Success',
    context:
      'People often measure success by money, titles, awards, or other visible achievements. Others argue that these measures leave out much of what makes a life go well.',
    task: 'Write an essay that argues your position on what should count as a successful life.',
  },
  {
    id: 'ap-lang-arg-failure',
    title: 'The Uses of Failure',
    context:
      'Schools, teams, and businesses often treat failure as something to avoid or hide. Some people argue that failure is one of the best teachers there is.',
    task: 'Write an essay that argues your position on the value of failure.',
  },
  {
    id: 'ap-lang-arg-talent',
    title: 'Talent and Practice',
    context:
      'When people excel at something, from music to sports to math, observers often credit natural talent. Others insist that what looks like talent is mostly the result of years of practice.',
    task: 'Write an essay that argues your position on the extent to which achievement depends on effort rather than natural ability.',
  },
  {
    id: 'ap-lang-arg-boredom',
    title: 'In Praise of Boredom',
    context:
      'Phones and streaming services mean that many people can go a whole day without a moment of unstructured, unoccupied time.',
    task: 'Write an essay that argues your position on whether boredom serves a valuable purpose.',
  },
  {
    id: 'ap-lang-arg-quiet-courage',
    title: 'Courage Without an Audience',
    context:
      'Some acts of courage are seen and celebrated. Others happen where no one is watching and are never known to anyone but the person who acted.',
    task: 'Write an essay that argues your position on whether courage that no one sees matters as much as courage that is publicly recognized.',
  },
  {
    id: 'ap-lang-arg-expertise',
    title: 'The Limits of Expertise',
    context:
      'People trust doctors, engineers, and scientists to make decisions in their own fields. But expertise in one area does not automatically carry over to another, and experts are sometimes wrong.',
    task: 'Write an essay that argues your position on how much trust experts deserve.',
  },
  {
    id: 'ap-lang-arg-privacy',
    title: 'Privacy',
    context:
      'As more of daily life is recorded, tracked, and shared online, some people argue that privacy is an outdated expectation. Others argue that it matters more than ever.',
    task: 'Write an essay that argues your position on whether privacy is worth actively protecting.',
  },
  {
    id: 'ap-lang-arg-apology',
    title: 'What an Apology Requires',
    context:
      'Public apologies from celebrities, companies, and governments are often criticized as empty. Private apologies between friends and family members can be just as hard to get right.',
    task: 'Write an essay that argues your position on what a genuine apology requires.',
  },
  {
    id: 'ap-lang-arg-competition',
    title: 'Competition and Cooperation',
    context:
      'Schools and workplaces have to decide how much to reward people for outdoing one another and how much to reward them for working together.',
    task: 'Write an essay that argues your position on whether competition or cooperation does more to bring out the best in people.',
  },
  {
    id: 'ap-lang-arg-silence',
    title: 'When Silence Is a Choice',
    context:
      'Staying quiet in a conversation, a controversy, or a public debate is sometimes praised as wisdom and sometimes condemned as going along with something wrong.',
    task: 'Write an essay that argues your position on when, if ever, silence is the right response.',
  },
];

const STANDARD_DIRECTIONS =
  "In your essay, respond to the prompt with a thesis that presents a defensible position, provide evidence to support your line of reasoning, explain how that evidence supports your line of reasoning, and use appropriate grammar and punctuation. Draw your evidence from your reading, studies, experience, or observations.";

/** The assignment prompt a student sees, as plain text. */
export function apLangArgumentPromptText(prompt: ApLangArgumentPrompt): string {
  return [prompt.context, prompt.task, STANDARD_DIRECTIONS].join('\n\n');
}
