import type { SourcePacket } from '../source-packet';
import {
  GETTYSBURG_ADDRESS,
  KENNEDY_INAUGURAL_OPENING,
  LINCOLN_SECOND_INAUGURAL,
  ROOSEVELT_FIRST_INAUGURAL_OPENING,
  STANTON_DECLARATION_OF_SENTIMENTS,
  WASHINGTON_ATLANTA_EXPOSITION_OPENING,
} from './passage-texts';

/**
 * AP Lang: Rhetorical Analysis passages (Dec 10, 2026). Each packet holds one
 * public-domain passage, shown in the sources column as "the passage" (Brian's
 * standing rule: anything with sources uses that view). The headnote and task
 * follow the exam's shape and are written in our own words.
 */
function task(writer: string, purpose: string) {
  return `Read the passage carefully. Then write an essay that analyzes the rhetorical choices ${writer} makes to ${purpose}.\n\nIn your essay, respond to the prompt with a thesis that analyzes the writer's rhetorical choices, select specific evidence from the passage to support your line of reasoning, explain how that evidence supports your line of reasoning, and show that you understand the rhetorical situation. Use appropriate grammar and punctuation.`;
}

function passage(
  fields: Pick<
    SourcePacket['sources'][number],
    'title' | 'introLine' | 'citation' | 'body'
  >
): SourcePacket['sources'][number] {
  return {
    key: 'passage',
    label: 'A',
    mediaType: 'text',
    origin: 'public-domain',
    ...fields,
  };
}

export const GETTYSBURG_PACKET: SourcePacket = {
  version: 1,
  libraryEntryId: 'ap-lang-ra-gettysburg-address',
  title: 'Lincoln at Gettysburg (1863)',
  introduction:
    'On November 19, 1863, four and a half months after the Battle of Gettysburg, President Abraham Lincoln spoke at the dedication of a national cemetery for Union soldiers killed there. The main speaker, the orator Edward Everett, had talked for two hours. Lincoln was asked only for a few closing remarks. The war was far from over, and many in the North were tired of it. The following is the complete text of Lincoln\'s remarks.',
  task: task(
    'Lincoln',
    'honor the dead while persuading his audience to keep fighting for the war\'s purpose'
  ),
  sources: [
    passage({
      title: 'Address at the Dedication of the Gettysburg National Cemetery',
      introLine:
        'Abraham Lincoln delivered these remarks at Gettysburg, Pennsylvania, on November 19, 1863.',
      citation:
        'Lincoln, Abraham. Address at the Dedication of the Gettysburg National Cemetery. 19 Nov. 1863. The Bliss copy, written out by Lincoln in 1864.',
      body: GETTYSBURG_ADDRESS,
    }),
  ],
};

export const LINCOLN_SECOND_INAUGURAL_PACKET: SourcePacket = {
  version: 1,
  libraryEntryId: 'ap-lang-ra-lincoln-second-inaugural',
  title: 'Lincoln\'s Second Inaugural (1865)',
  introduction:
    'On March 4, 1865, Abraham Lincoln took the oath of office for his second term as president. The Civil War had lasted nearly four years, hundreds of thousands of soldiers had died, and a Union victory was weeks away. Many in his audience expected a victory speech. The following is the complete text of the address Lincoln delivered from the steps of the U.S. Capitol.',
  task: task(
    'Lincoln',
    'prepare a divided nation for the end of the war'
  ),
  sources: [
    passage({
      title: 'Second Inaugural Address',
      introLine:
        'Abraham Lincoln delivered this address at the U.S. Capitol in Washington, D.C., on March 4, 1865.',
      citation:
        'Lincoln, Abraham. "Second Inaugural Address." 4 Mar. 1865. Inaugural Addresses of the Presidents of the United States.',
      body: LINCOLN_SECOND_INAUGURAL,
    }),
  ],
};

export const ROOSEVELT_FIRST_INAUGURAL_PACKET: SourcePacket = {
  version: 1,
  libraryEntryId: 'ap-lang-ra-roosevelt-first-inaugural',
  title: 'Roosevelt\'s First Inaugural (1933)',
  introduction:
    'On March 4, 1933, Franklin D. Roosevelt became president in the fourth year of the Great Depression. About a quarter of American workers had no job, thousands of banks had failed, and many states had closed their banks to stop panicked depositors from pulling out their savings. The following passage is the opening of the inaugural address Roosevelt delivered that day to a crowd at the Capitol and to millions listening on the radio.',
  task: task(
    'Roosevelt',
    'restore his audience\'s confidence and prepare them for action'
  ),
  sources: [
    passage({
      title: 'First Inaugural Address (opening)',
      introLine:
        'Franklin D. Roosevelt delivered this address at the U.S. Capitol on March 4, 1933. The passage is the first part of the speech.',
      citation:
        'Roosevelt, Franklin D. "First Inaugural Address." 4 Mar. 1933. Inaugural Addresses of the Presidents of the United States.',
      body: ROOSEVELT_FIRST_INAUGURAL_OPENING,
    }),
  ],
};

export const KENNEDY_INAUGURAL_PACKET: SourcePacket = {
  version: 1,
  libraryEntryId: 'ap-lang-ra-kennedy-inaugural',
  title: 'Kennedy\'s Inaugural (1961)',
  introduction:
    'On January 20, 1961, John F. Kennedy became, at 43, the youngest person ever elected president. The United States and the Soviet Union were locked in the Cold War, each with nuclear weapons, and newly independent nations in Africa and Asia were deciding which side, if any, to join. The following passage is the opening of Kennedy\'s inaugural address, delivered at the Capitol and broadcast on television.',
  task: task(
    'Kennedy',
    'define what his generation of Americans owes to the nation and the world'
  ),
  sources: [
    passage({
      title: 'Inaugural Address (opening)',
      introLine:
        'John F. Kennedy delivered this address at the U.S. Capitol on January 20, 1961. The passage is the first part of the speech.',
      citation:
        'Kennedy, John F. "Inaugural Address." 20 Jan. 1961. Inaugural Addresses of the Presidents of the United States.',
      body: KENNEDY_INAUGURAL_OPENING,
    }),
  ],
};

export const STANTON_DECLARATION_PACKET: SourcePacket = {
  version: 1,
  libraryEntryId: 'ap-lang-ra-declaration-of-sentiments',
  title: 'The Declaration of Sentiments (1848)',
  introduction:
    'In July 1848, about 300 people met in Seneca Falls, New York, for the first convention in the United States called to discuss the rights of women. At the time, women could not vote, and a married woman in most states could not own property or keep her own wages. Elizabeth Cady Stanton, one of the organizers, drafted a statement for the convention to adopt. Sixty-eight women and thirty-two men signed it. The following is the complete text of that statement.',
  task: task(
    'Stanton',
    'make the case for women\'s rights to her audience'
  ),
  sources: [
    passage({
      title: 'Declaration of Sentiments',
      introLine:
        'Drafted by Elizabeth Cady Stanton and adopted at the Seneca Falls Convention in July 1848.',
      citation:
        'Stanton, Elizabeth Cady. "Declaration of Sentiments." 1848. History of Woman Suffrage, vol. 1, edited by Elizabeth Cady Stanton, Susan B. Anthony, and Matilda Joslyn Gage, 1881.',
      body: STANTON_DECLARATION_OF_SENTIMENTS,
    }),
  ],
};

export const WASHINGTON_ATLANTA_PACKET: SourcePacket = {
  version: 1,
  libraryEntryId: 'ap-lang-ra-atlanta-exposition',
  title: 'Booker T. Washington in Atlanta (1895)',
  introduction:
    'In September 1895, Booker T. Washington, the head of the Tuskegee Institute in Alabama and a man born into slavery, was invited to speak at the opening of the Cotton States and International Exposition in Atlanta, a fair meant to show off the South\'s economic progress. He was one of the first Black speakers to address a mixed audience of Black and white Southerners at such an event, thirty years after the end of slavery and in a time of growing segregation and racial violence. The following passage is the first part of his speech.',
  task: task(
    'Washington',
    'speak to both the Black and the white members of his audience'
  ),
  sources: [
    passage({
      title: 'Atlanta Exposition Address (opening)',
      introLine:
        'Booker T. Washington delivered this address in Atlanta, Georgia, on September 18, 1895. The passage is the first part of the speech, as Washington reprinted it in his autobiography.',
      citation:
        'Washington, Booker T. "The Atlanta Exposition Address." 18 Sept. 1895. Up from Slavery: An Autobiography, Doubleday, Page, 1901, ch. 14.',
      body: WASHINGTON_ATLANTA_EXPOSITION_OPENING,
    }),
  ],
};

export const AP_LANG_RHETORICAL_ANALYSIS_PACKETS: readonly SourcePacket[] = [
  GETTYSBURG_PACKET,
  LINCOLN_SECOND_INAUGURAL_PACKET,
  ROOSEVELT_FIRST_INAUGURAL_PACKET,
  KENNEDY_INAUGURAL_PACKET,
  STANTON_DECLARATION_PACKET,
  WASHINGTON_ATLANTA_PACKET,
];
