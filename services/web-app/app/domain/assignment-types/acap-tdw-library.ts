// The ACAP TDW starter library: ready-to-assign practice tasks for the three
// ACAP Text-Dependent Writing assignment types, grades 6 to 8.
//
// Where these come from. ALSDE has released very little: one sample TDW per
// grade, in the ELA Item Specifications, and the passages behind them are not
// published (they appear only as images, and they are licensed test content).
// So the library does two things:
//   1. `ACAP_TDW_STATE_SAMPLES` records the state's own sample prompts, word
//      for word, with links, so teachers can see the real task wording. Their
//      passages are not reproduced.
//   2. `ACAP_TDW_LIBRARY` holds practice tasks written for Yawp!: original
//      passages (no copyrighted text), each paired with a task in the state's
//      wording ("Write an essay analyzing...", "Use evidence from the passage
//      to support your response."). Each names the state sample it is modeled
//      on. Passages run 350 to 550 words, shorter than a full ACAP passage, so
//      a class can read and write in one period early in the pilot.
//
// The whole entry, task and passage, goes into the assignment prompt, so the
// Tutor and the Grading Assistant can both read the passage.

import {
  ACAP_TDW_RUBRIC_SOURCE_URLS,
  type AcapTdwGrade,
  type AcapTdwMode,
} from './acap-tdw-rubrics';

export type AcapTdwStateSample = {
  grade: AcapTdwGrade;
  mode: AcapTdwMode | 'analysis';
  /** The state's prompt, word for word. */
  prompt: string;
  passages: string;
  source: { label: string; url: string };
};

export const ACAP_TDW_STATE_SAMPLES: AcapTdwStateSample[] = [
  {
    grade: 6,
    mode: 'informative',
    prompt:
      'The passage describes the formation of snow crystals and snowflakes. Write an essay analyzing how weather conditions affect the look and appearance of snow. Use evidence from the passage to support your response.',
    passages: 'One informational science passage about how snow crystals form (not published).',
    source: {
      label: 'ALSDE, Grade 6 ELA ACAP Summative Item Specifications, Appendix A',
      url: 'https://www.alabamaachieves.org/wp-content/uploads/2022/01/ASMT_2022110_G6ELA2021ACAPSummativeItemSpecis_V1.0.pdf',
    },
  },
  {
    grade: 7,
    mode: 'analysis',
    prompt:
      'Read the sentence from the passage. [Kipling] once wrote, “Those four years in America will be blessed unto me for all my life.” Write an essay analyzing the reasons why Kipling would write this quote to describe his time in America. Use evidence from the passage to support your response.',
    passages: '“The Ship on the Hill,” literary nonfiction about Rudyard Kipling’s years in Vermont (not published).',
    source: {
      label: 'ALSDE, Grade 7 ELA ACAP Summative Item Specifications, Appendix A',
      url: 'https://www.alabamaachieves.org/wp-content/uploads/2022/01/ASMT_2022118_G7ELA2021ACAPSummativeItemSpecifications_V1.0.pdf',
    },
  },
  {
    grade: 8,
    mode: 'argument',
    prompt:
      'In the passages, the city council member and the student each have a strong opinion concerning the topic of bike sharing. Write an essay analyzing the similarities in opinion of the city council member and the student. Use evidence from both passages to support your answer.',
    passages: 'Two editorials, “City Council Member Editorial” and “Student Editorial” (not published).',
    source: {
      label: 'ALSDE, Grade 8 ELA ACAP Summative Item Specifications, Appendix A',
      url: 'https://www.alabamaachieves.org/wp-content/uploads/2022/01/ASMT_2022118_G8ELA2021ACAPSummativeItemSpecifications_V1.0.pdf',
    },
  },
];

export type AcapTdwLibraryEntry = {
  id: string;
  mode: AcapTdwMode;
  grade: AcapTdwGrade;
  title: string;
  /** The writing task, in ACAP's wording. */
  task: string;
  passages: { title: string; text: string }[];
  /** Which state sample (or rubric expectation) this task is modeled on. */
  modeledOn: string;
};

const ORIGINAL_PASSAGE_NOTE =
  'Passage written for Yawp! for ACAP practice. Free to use in class.';

export const ACAP_TDW_LIBRARY: AcapTdwLibraryEntry[] = [
  // -------------------------------------------------------------------------
  // Informative
  // -------------------------------------------------------------------------
  {
    id: 'acap-inf-6-snow-crystals',
    mode: 'informative',
    grade: 6,
    title: 'How Snow Crystals Get Their Shapes',
    task: 'The passage describes how snow crystals and snowflakes form. Write an essay analyzing how temperature and moisture in the air affect the shape of snow. Use evidence from the passage to support your response.',
    modeledOn: 'ALSDE Grade 6 sample TDW (snow crystals and snowflakes).',
    passages: [
      {
        title: 'How Snow Crystals Get Their Shapes',
        text: `Every snowflake begins high in a cloud with something very small: a speck of dust or pollen. When the air in the cloud is below freezing, water vapor, which is water in the form of a gas, freezes onto the speck. The water skips the liquid stage and turns straight into ice. That tiny piece of ice is the start of a snow crystal.

Snow crystals almost always have six sides or six arms. The reason is hidden inside the ice itself. When water freezes, its molecules lock together in a pattern shaped like a hexagon. As more water vapor freezes onto the crystal, it follows the same six-sided pattern, so the crystal grows in six directions at once.

What kind of crystal grows depends on the weather inside the cloud. In the 1930s, a Japanese scientist named Ukichiro Nakaya grew snow crystals in his laboratory. He changed the temperature and the amount of moisture in the air and watched what formed. Nakaya discovered that temperature controls the basic shape. At a few degrees below freezing, crystals grow as thin, flat plates. A little colder, they grow into long, thin needles and columns. At around 5 degrees Fahrenheit, they grow into the famous star shapes with branching arms.

Moisture controls how fancy the crystal becomes. When the air holds only a little water vapor, crystals grow slowly and stay simple, like plain hexagons. When the air is full of moisture, crystals grow quickly, and their arms sprout side branches, like the branches of a tree. That is why the most detailed snow crystals form in clouds that are both cold and very moist.

As a crystal falls, it passes through air of different temperatures and moisture. Each layer changes how the crystal grows. Two crystals never take exactly the same path, which is one reason people say no two snowflakes are alike.

The weather near the ground matters too. A snowflake is often a clump of many crystals stuck together. When the air near the ground is close to freezing, crystals are slightly wet and sticky. They cling together into big, fluffy flakes that are perfect for snowballs. When the air is much colder, crystals stay dry. They fall as small, separate pieces and pile up as light, powdery snow.

More than one hundred years ago, a Vermont farmer named Wilson Bentley became the first person to photograph a single snow crystal. He went on to photograph more than five thousand of them. His pictures showed the world how varied snow can be, and scientists like Nakaya later explained why.`,
      },
    ],
  },
  {
    id: 'acap-inf-7-owls',
    mode: 'informative',
    grade: 7,
    title: 'Hunters of the Night',
    task: 'The passage explains how owls are able to hunt at night. Write an essay analyzing how the features of an owl’s body help it find and catch prey in the dark. Use evidence from the passage to support your response.',
    modeledOn: 'ALSDE Grade 6 sample TDW structure ("Write an essay analyzing how..."), raised to grade 7.',
    passages: [
      {
        title: 'Hunters of the Night',
        text: `On a dark night in a quiet field, a mouse scurries under a layer of dry grass. It cannot be seen from above, and it makes almost no sound. Still, a barn owl perched on a fence post turns its head, waits, and then drops silently onto its target. The owl succeeds because nearly every part of its body is built for hunting in the dark.

An owl's face is its first tool. Many owls have a round, flat face called a facial disc. The stiff feathers of the disc form a shallow bowl that collects sound and funnels it toward the owl's ears, much like a satellite dish collects signals. The ears themselves are hidden behind feathers on the sides of the face.

In some owls, including the barn owl, one ear opening sits higher on the head than the other. This uneven placement may sound like a design mistake, but it is a powerful advantage. A sound coming from below reaches the lower ear a tiny bit sooner and louder than the higher ear. The owl's brain compares these small differences to figure out exactly where a sound is coming from, both left to right and up and down. Scientists have found that barn owls can catch mice in complete darkness using sound alone.

An owl also hunts with its eyes. Owl eyes are very large compared to the size of the head, and they are shaped more like tubes than balls. The large eyes gather as much light as possible, which helps owls see when there is only a little moonlight. However, the tube shape means owls cannot roll their eyes the way people can. To look around, an owl turns its entire head. Its neck has extra bones that allow it to turn its head about 270 degrees, three quarters of a full circle.

Finally, an owl must reach its prey without being heard. Most birds make a whooshing sound when they fly, and a mouse would hear it coming. An owl's flight feathers are different. The front edge of each feather has a fringe like the teeth of a comb, and the back edge is soft and frayed. These features break up the air as it flows over the wing, so the owl makes almost no noise. Its legs are also covered in soft feathers, which further quiet its approach.

Together, these features turn the owl into one of nature's most skilled night hunters. By the time its prey hears anything at all, it is usually too late.`,
      },
    ],
  },
  {
    id: 'acap-inf-7-alabama-rivers',
    mode: 'informative',
    grade: 7,
    title: 'Alabama’s Hidden Treasure',
    task: 'The passage describes the animals that live in Alabama’s rivers and streams. Write an essay explaining why Alabama has so many different kinds of freshwater animals and why many of them are in danger. Use evidence from the passage to support your response.',
    modeledOn: 'ALSDE informative TDW expectations (central idea, evidence, formal style); two-part task like the state samples.',
    passages: [
      {
        title: 'Alabama’s Hidden Treasure',
        text: `When people think of places with amazing wildlife, they often picture rain forests or coral reefs. Few people think of Alabama. Yet beneath the surface of Alabama's rivers and streams lives one of the richest collections of freshwater animals in North America. Some writers have even called the wild Mobile-Tensaw Delta in southern Alabama "America's Amazon."

Alabama is home to more kinds of freshwater fish, mussels, snails, crayfish, and turtles than almost any other state. Some of these animals live nowhere else on Earth. A small fish might be found in only one creek, and a snail might live along only a few miles of a single river.

Several reasons explain this variety. The first is water. Alabama receives plenty of rain, and the state has thousands of miles of rivers and streams. The second reason is the land itself. Alabama stretches from the mountains in the north to the Gulf of Mexico in the south. Along the way, rivers flow over many kinds of rock and soil, through fast, rocky shoals and slow, muddy bends. Each kind of habitat suits different animals.

The third reason is time. During the Ice Ages, glaciers covered much of northern North America, and many rivers there froze or disappeared. The glaciers never reached Alabama. Its rivers kept flowing for millions of years, giving animals a very long time to spread out and change into new species. Because many species stayed in small areas for so long, they became suited to one particular stream.

Unfortunately, the same features that created this variety also make the animals easy to lose. An animal that lives in only one stream can disappear completely if that stream is damaged. During the last century, people built dams on many of Alabama's large rivers to produce electricity and control flooding. The dams turned fast, shallow water into deep, still lakes. Snails and mussels that needed moving water to survive could no longer live there. Mud washing off farm fields and construction sites has also covered the rocky bottoms where many animals feed and lay their eggs.

As a result, Alabama has lost more freshwater species than most other states. Today, scientists, state agencies, and volunteers are working to protect what remains. They raise rare mussels and snails in hatcheries and return them to the wild. They also plant trees along stream banks to hold soil in place and keep the water clear. Their goal is to make sure Alabama's hidden treasure survives for future generations to discover.`,
      },
    ],
  },
  {
    id: 'acap-inf-8-paired-lighthouses',
    mode: 'informative',
    grade: 8,
    title: 'Keeping the Lights On (two passages)',
    task: 'Both passages describe how people have warned ships away from danger. Write an essay analyzing how the work of guiding ships safely has changed over time and what has stayed the same. Use evidence from both passages to support your response.',
    modeledOn: 'ALSDE Grade 8 sample TDW (analysis across two passages, "Use evidence from both passages").',
    passages: [
      {
        title: 'Passage 1: The Keeper’s Long Night',
        text: `In the 1800s, a lighthouse was only as reliable as the person who cared for it. Lighthouse keepers lived at the station, often with their families, and their work never stopped. Each evening before sunset, the keeper climbed the winding stairs of the tower to light the lamp. Early lamps burned whale oil, and later ones burned kerosene. The flame had to burn steadily all night, so the keeper returned again and again to trim the wick and refill the fuel.

The light itself was magnified by a lens. Many American lighthouses used a Fresnel lens, a giant glass beehive made of rings and prisms. The lens bent the light from a small flame into a powerful beam that ships could see from miles away. Every morning, the keeper polished the glass and cleaned away soot so the beam would stay bright.

When fog rolled in, light was not enough. Keepers sounded fog bells or horns, sometimes for hours, so sailors could hear the danger they could not see. During storms, keepers watched the water and sometimes rowed out to rescue sailors whose ships had wrecked. Ida Lewis, a keeper in Rhode Island, was credited with saving at least eighteen people during her career.

The job was lonely and exhausting, but keepers took pride in it. They knew that a single dark night could cost lives.`,
      },
      {
        title: 'Passage 2: Lights Without Keepers',
        text: `Today, almost no one lives in a lighthouse. Over the twentieth century, electric lights replaced oil lamps, and automatic timers and light sensors switched the beams on at dusk and off at dawn. By the end of the 1900s, the United States Coast Guard had automated nearly every lighthouse in the country. Keepers were no longer needed to stay awake all night.

Ships also gained new ways to find their way. Radio signals, radar, and the Global Positioning System, or GPS, let a captain see the ship's exact location on a screen, even in thick fog. Electronic charts show hidden rocks and sandbars long before a ship comes near them.

Even so, lighthouses have not disappeared. Many still shine every night, maintained by the Coast Guard and by volunteer groups. Electronics can fail, and power can go out during storms. A bright light on the shore is a simple backup that any sailor can understand without special equipment. Coast Guard crews still inspect lights, repair them, and respond when ships are in trouble.

Many old lighthouses have also become museums. Visitors climb the same stairs keepers once climbed and learn how much effort it once took to keep sailors safe. The tools have changed, but the goal is the same: making sure every ship makes it home.`,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // Argument
  // -------------------------------------------------------------------------
  {
    id: 'acap-arg-6-school-start',
    mode: 'argument',
    grade: 6,
    title: 'Should School Start Later?',
    task: 'The passage presents information about sleep and school start times. Write an essay arguing whether middle schools should start later in the morning. Use evidence from the passage to support your response.',
    modeledOn: 'ALSDE grade 6 argumentative rubric (claim, evidence, reasoning); task wording follows the state samples.',
    passages: [
      {
        title: 'The Battle Over the Morning Bell',
        text: `At 6:15 a.m., the alarm buzzes. Many middle school students drag themselves out of bed, eat a quick breakfast, and catch a bus before the sun is up. In some communities, the first bell rings before 7:45. Across the country, parents, doctors, and school leaders are debating whether school should start later.

Doctors say that sleep is especially important for young teenagers. Sleep experts recommend that students between the ages of 13 and 18 get 8 to 10 hours of sleep each night, and younger students need even more. During sleep, the body grows, and the brain stores what it learned during the day. Students who are short on sleep may have trouble paying attention, controlling their mood, and remembering information.

Getting enough sleep is harder for teenagers than it sounds. Around the start of the teen years, the body's internal clock shifts. Teenagers naturally begin to feel sleepy later at night, often not until 11:00 p.m. or later. This change is part of growing up, not a sign of laziness. A student who cannot fall asleep until 11:00 and must wake up at 6:00 gets only seven hours of sleep.

For these reasons, the American Academy of Pediatrics, a large group of children's doctors, has recommended that middle and high schools start no earlier than 8:30 a.m. Some schools that moved their start times later reported that students were absent less often and fell asleep in class less often.

Not everyone agrees that later start times are the answer. Changing the schedule can be complicated and expensive. Many school districts use the same buses for elementary, middle, and high school students, so changing one school's start time affects every school's schedule. A later start also means a later end to the school day. Students would have less daylight for sports practice, after-school jobs, and homework, and some parents count on older children to be home in the afternoon to care for younger brothers and sisters.

Some people also argue that students could simply go to bed earlier. They point out that phones, video games, and television often keep students awake late at night. Turning off screens an hour before bed, they say, would help students sleep without changing the school day.

As the debate continues, communities must decide what matters most for their students and their schedules.`,
      },
    ],
  },
  {
    id: 'acap-arg-7-phones',
    mode: 'argument',
    grade: 7,
    title: 'Phones Away for the Day?',
    task: 'The passage describes the debate over cell phones in school. Write an essay arguing whether schools should require students to keep their phones put away for the entire school day. Acknowledge an opposing claim. Use evidence from the passage to support your response.',
    modeledOn: 'ALSDE grade 7 argumentative rubric, which scores acknowledging "alternate or opposing claims."',
    passages: [
      {
        title: 'Phones Away for the Day?',
        text: `For many students, a cell phone is the first thing they check in the morning and the last thing they see at night. In recent years, schools across the United States have been deciding what to do about phones during the school day. Some allow students to use them between classes and at lunch. Others have adopted "away for the day" rules, which require phones to stay off and out of sight from the first bell to the last.

Supporters of the stricter rules say phones make it hard for students to focus. A single buzz from a notification can pull a student's attention away from a lesson, and it can take several minutes to fully refocus. In a 2024 national survey, most high school teachers said that students being distracted by phones was a major problem in their classrooms. Teachers also describe students secretly texting during tests or recording classmates without permission.

Supporters point to social benefits as well. At some schools with phone-free lunch periods, teachers report that cafeterias have become louder, in a good way. Students talk to one another, play card games, and sit with new people instead of looking down at screens. Some principals also say that fights and online bullying that start on social media during the school day have decreased.

Others argue that a complete ban goes too far. Many parents want to be able to reach their children during an emergency, and they worry about being cut off during a school lockdown or severe weather. Some students use their phones to manage medical conditions, such as checking blood sugar levels. Others need phones to arrange rides home or to check on younger siblings.

Some educators believe students need to learn to manage technology rather than avoid it. Phones can be useful learning tools. Students use them to look up information, take pictures of notes on the board, or use calculators and translation apps. These educators argue that teaching responsible use will prepare students for high school, college, and jobs, where no one will lock their phones away.

Schools that have adopted phone-free rules have found ways to address some of these concerns. Many allow exceptions for medical needs, and parents can still call the front office in an emergency. As more schools try these policies, the debate continues over which approach helps students most.`,
      },
    ],
  },
  {
    id: 'acap-arg-8-paired-empty-lot',
    mode: 'argument',
    grade: 8,
    title: 'Garden or Parking Lot? (two passages)',
    task: 'In the passages, a city council member and a student disagree about how the town should use an empty lot. Write an essay arguing which plan the town should choose. Address a counterclaim. Use evidence from both passages to support your response.',
    modeledOn: 'ALSDE Grade 8 sample TDW (two editorials, "Use evidence from both passages"); grade 8 argumentative rubric scores counterclaims.',
    passages: [
      {
        title: 'Passage 1: Editorial by City Council Member Dana Whitfield',
        text: `For two years, the empty lot on Main Street has sat behind a chain-link fence, collecting weeds and litter. The city now owns it, and next month the council will vote on what to build there. I support turning it into a public parking lot, and I urge residents to do the same.

Main Street is finally coming back to life. Three new restaurants and a bookstore have opened in the past year, and the Saturday farmers market draws hundreds of visitors. But success has created a problem. On busy days, there is nowhere to park. Shoppers circle the block again and again, and many simply give up and drive to the shopping center on the highway instead. Several shop owners have told me that customers complain about parking more than anything else.

A parking lot with sixty spaces would solve this problem. Our city planners estimate that it would cost about $150,000 to build. Parking meters would raise money every year, which the city could use to repair sidewalks and add streetlights downtown. More parking means more customers, and more customers mean more jobs for our community.

Some residents would prefer a community garden. Gardens are lovely, but this lot sits in the busiest part of downtown. A garden would serve a small number of gardeners, while a parking lot would serve every person who shops, eats, and works on Main Street. We should build what helps the most people.`,
      },
      {
        title: 'Passage 2: Editorial by Marcus Bell, Eighth Grader at Eastside Middle School',
        text: `When adults talk about the empty lot on Main Street, they mostly talk about cars. I want to talk about people. The town should turn the lot into a community garden.

Our neighborhood does not have a grocery store within walking distance. Many families near Main Street don't have cars, so getting fresh fruits and vegetables is hard. A community garden would let families grow their own food. In other towns, gardens like this have produced hundreds of pounds of vegetables every summer, and gardeners often share extra food with neighbors and food banks.

A garden would also give kids like me something to do. My science class could use it to study soil, plants, and insects. Students could volunteer there after school instead of sitting at home on their phones. The town's garden club has already offered to teach classes and donate tools, so the garden would cost much less to start than a parking lot. Our science teacher estimates that it would cost about $20,000.

Some people say downtown needs parking for shoppers. But there is already a large church lot two blocks away that sits empty on Saturdays, and the owners have said they would share it. Downtown could also add bike racks. Covering the last open land downtown with blacktop would make Main Street hotter and uglier, not better. Let's grow something there instead.`,
      },
    ],
  },
  {
    id: 'acap-arg-8-four-day-week',
    mode: 'argument',
    grade: 8,
    title: 'The Four-Day School Week',
    task: 'The passage presents arguments for and against a four-day school week. Write an essay arguing whether your school district should switch to a four-day school week. Address a counterclaim. Use evidence from the passage to support your response.',
    modeledOn: 'ALSDE grade 8 argumentative rubric (claim maintained, counterclaims and reasons, evidence integrated).',
    passages: [
      {
        title: 'Monday Through Thursday',
        text: `Imagine a school week that ends every Thursday afternoon. For students in hundreds of school districts across the United States, this is already reality. Over the past twenty years, the number of districts using a four-day school week has grown, especially in rural areas of states like Colorado, Oklahoma, Missouri, and Montana.

In a four-day week, students do not simply lose a day of school. To make up the time, each of the four school days is longer, often by an hour or more. The school year must still meet the state's requirement for total hours of instruction.

Many districts switch to save money. With one fewer day each week, districts spend less on bus fuel, electricity, heating, and cooling. Some districts have also found that a four-day week helps them hire and keep teachers. In places where teachers earn less than in nearby cities, the extra day off has become a reason to take a job and to stay. Some teachers and families also say the extra day makes students happier and gives families time for appointments, chores, and rest.

However, the money saved is often smaller than expected. Studies have found that most districts save only a few percent of their budget, because the largest costs, such as teacher salaries, do not change. Researchers have also studied student learning. Several studies found that students in four-day districts learned somewhat less over time than similar students in five-day districts, especially in math. Longer school days can also be tiring, particularly for young students.

The extra day off creates challenges for families, too. Parents who work on Fridays must find child care, which can be expensive or hard to find in small towns. Students who receive free or low-cost meals at school may go without those meals on the fifth day. To help, some districts offer optional programs, meals, or tutoring on the day off.

Supporters and critics agree on one thing: the decision affects every family in a community. Before a district changes its calendar, leaders must weigh the benefits for teachers and budgets against the possible costs for students and parents.`,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // Narrative
  // -------------------------------------------------------------------------
  {
    id: 'acap-nar-6-last-lap',
    mode: 'narrative',
    grade: 6,
    title: 'The Last Lap',
    task: 'The passage tells about the start of a race on field day. Write a narrative that continues the story and tells what happens during the race. Use details from the passage in your narrative.',
    modeledOn: 'ALSDE narrative TDW: "The student uses events and characters from the literary text(s) as the basis for the narrative response" (Grade 7 TDW Fact Sheet).',
    passages: [
      {
        title: 'The Last Lap',
        text: `Jaylen tightened the laces on his sneakers for the third time. The left one had a hole near the big toe, and the rubber on the heel was peeling away. They had been his cousin's shoes before they were his.

"You're going to trip over those laces if you tie them any tighter," said his best friend, Rosa. She was sitting on the bleachers with her arm in a bright purple cast. She had broken her wrist skateboarding two weeks before field day, and she was still mad about it.

"I'm not going to trip," Jaylen said. But his stomach felt like it was full of bees.

The four-lap race was the last event of field day, and everyone came to watch. Last year, Jaylen had finished in fourth place, just behind Marcus Greene, who had won the race two years in a row. Marcus was already stretching at the starting line in brand-new running shoes, bright orange with silver stripes. He did not look nervous at all.

Coach Bryant blew her whistle. "Runners, to the line!"

Jaylen stood up. Rosa grabbed his shirt with her good hand. "Remember what we practiced," she said. "Don't sprint the first lap. Everybody does that, and then they're dead by lap three. Save it for the end."

All spring, Jaylen and Rosa had practiced at the park after school. Rosa timed him with her phone and yelled at him to keep his arms loose. On the last lap of every practice, she would shout, "Now! Go now!" and he would run as hard as he could.

Jaylen walked to the line and found a spot next to Marcus. The track was still damp from the morning rain, and the air smelled like cut grass and sunscreen. Somewhere behind him, the fifth graders were chanting someone's name.

"Good luck," Jaylen said.

Marcus glanced at Jaylen's shoes and smirked. "You too," he said. "You'll need it."

Coach Bryant raised her arm. "On your marks," she called. "Get set . . ."

The whistle shrieked, and the runners took off.`,
      },
    ],
  },
  {
    id: 'acap-nar-7-fox-crow',
    mode: 'narrative',
    grade: 7,
    title: 'The Fox and the Crow, Retold',
    task: 'The passage is a retelling of an old fable. Write a narrative that retells the events of the fable from the crow’s point of view. Use details from the passage in your narrative.',
    modeledOn: 'ALSDE narrative TDW (point of view, characters and events from the literary text); fable from Aesop (public domain), retold for Yawp!.',
    passages: [
      {
        title: 'The Fox and the Crow (a fable from Aesop, retold)',
        text: `On a hot afternoon at the edge of a village, a crow spotted a piece of cheese cooling on a farmhouse windowsill. The farmer's wife had turned her back for only a moment, but a moment was all the crow needed. She swooped down, snatched the cheese in her beak, and flapped to the highest branch of an old oak tree at the edge of the woods.

The crow settled on the branch and admired her prize. It was a fine yellow wedge, still warm, and it smelled wonderful. She had not eaten since morning, and she planned to enjoy every bite.

Below the tree, a fox was trotting home from an unlucky day of hunting. He had chased two rabbits and a squirrel, and all three had escaped. His stomach growled. Then the breeze carried a smell that made him stop in his tracks. Cheese. He looked up and saw the crow on the branch with the wedge in her beak.

The fox knew he could not climb the tree, and he knew the crow would not simply give him her meal. So he sat down beneath the branch, tilted his head, and put on his friendliest smile.

"Good afternoon, Mistress Crow," he called. "How beautiful you look today! I have never seen feathers so glossy and black. They shine like a river at midnight. And your eyes! So bright and clever."

The crow fluffed her feathers. No one had ever called her beautiful before. The other birds usually complained that she was too loud.

"Surely," the fox went on, "a bird so lovely must have a voice to match. If only I could hear you sing just once, I would know that you are truly the queen of all birds."

The crow puffed out her chest. She wanted the fox to know she was the queen of all birds. She lifted her head, opened her beak wide, and let out her loudest "CAW!"

The cheese tumbled from her beak, bounced off a branch, and landed right at the fox's feet. He snapped it up in a single gulp and licked his lips.

"Thank you, Mistress Crow," he said, trotting away. "You have a voice, it's true. But next time, you should also use your brain. Never trust someone who flatters you."

The crow sat alone on the branch with an empty beak, listening to her stomach growl.`,
      },
    ],
  },
  {
    id: 'acap-nar-7-storm-key',
    mode: 'narrative',
    grade: 7,
    title: 'The Storm Key',
    task: 'The passage tells about a girl staying with her grandfather during a storm. Write a narrative that continues the story and tells what happens when Nia and her grandfather go out to the boathouse. Use details from the passage in your narrative.',
    modeledOn: 'ALSDE grades 7-8 narrative rubric (conflict, setting, dialogue and pacing, source connections).',
    passages: [
      {
        title: 'The Storm Key',
        text: `By the time the rain started, Nia had already decided that staying with Grandpa Eli for the summer was the most boring thing that had ever happened to her. His house sat on stilts at the edge of Mobile Bay, and it did not have internet. It barely had a television. What it had was a shelf full of fishing magazines and a grandfather who woke up at five o'clock in the morning to watch the water.

"Weather radio says the storm's turning toward us," Grandpa Eli said that evening. He was standing at the window with his hands in the pockets of his faded overalls. Out over the bay, the sky had gone the color of a bruise. "Not a hurricane. But it'll blow."

Nia shrugged and kept scrolling through old photos on her phone, the only thing she could do without a signal.

The wind picked up after dinner. It whistled under the door and rattled the windows in their frames. The lights flickered twice and then went out completely. Grandpa Eli lit an oil lamp, and its yellow glow made shadows jump across the walls.

Then they heard it: a loud, steady BANG, BANG, BANG, coming from down by the water.

Grandpa Eli's face changed. "The boathouse door," he said. "Latch must have broken. If the wind gets inside, it'll tear the whole roof off, and my boat with it." He pulled on his rain jacket and reached for a ring of keys hanging by the door. Then he winced and pressed a hand to his lower back. He had hurt it the week before, hauling crab traps.

"You can't go down there by yourself," Nia said. She was surprised to hear the words come out of her own mouth.

Grandpa Eli looked at her for a long moment. Then he took a small brass key off the ring and pressed it into her palm. It was cold and heavier than it looked. "That opens the padlock on the inside latch," he said. "I'll need you to hold the light and to do what I say, fast. Can you do that?"

Nia closed her fingers around the key. Outside, the boathouse door slammed again, louder than before.

"Yes," she said, and she reached for her shoes.`,
      },
    ],
  },
  {
    id: 'acap-nar-8-trumpet',
    mode: 'narrative',
    grade: 8,
    title: 'The Trumpet in the Closet',
    task: 'The passage describes how Andre finds his grandfather’s trumpet. Write a narrative that tells what happens when Andre plays the trumpet at the school talent show, told from the point of view of his grandmother in the audience. Use details from the passage in your narrative.',
    modeledOn: 'ALSDE grades 7-8 narrative rubric (point of view established and maintained, connections to source material that enhance the narrative).',
    passages: [
      {
        title: 'The Trumpet in the Closet',
        text: `The case was at the very back of the hall closet, behind the vacuum cleaner and a box of Christmas lights. Andre only found it because his grandmother had sent him to look for an extension cord. It was black and dusty, with brass corners and a handle wrapped in tape.

"Grandma?" he called. "What's this?"

His grandmother came down the hall, drying her hands on a dish towel. When she saw the case, she stopped. For a moment, she didn't say anything at all.

"That," she said finally, "was your granddaddy's."

Andre opened the latches. Inside, resting on worn blue velvet, was a trumpet. The brass had gone dull and spotted, but when he lifted it out, it felt solid and right in his hands, as if it had been waiting for him.

"I didn't know Granddaddy played," Andre said. His grandfather had died when Andre was four. Andre remembered only a deep laugh and the smell of peppermints.

"Played?" His grandmother sat down slowly on the arm of the couch. "Baby, that man played every Sunday at church for thirty years. Played at our wedding. Played on the porch every summer night until the neighbors came out to listen." She smiled, but her eyes were shiny. "After he passed, I couldn't stand to hear anybody else play it. So I put it away."

Andre pressed the valves. They stuck at first, then moved with a soft click. "Could I learn?" he asked. "The talent show at school is in six weeks."

His grandmother was quiet again. Andre was afraid he had asked the wrong question. Then she reached over and touched the bell of the trumpet with one finger.

"Your granddaddy always said a horn that doesn't get played forgets how to sing," she said. "I suppose it's time this one remembered."

For the next six weeks, Andre practiced every day after school. At first, the trumpet only squeaked and honked, and the dog left the room whenever he opened the case. Mr. Okafor, the band director, stayed after school to show him how to buzz his lips and breathe from his stomach. Slowly, the squeaks turned into notes, and the notes turned into the first lines of "Amazing Grace," the song his grandmother said Granddaddy had played at the end of every Sunday service.

On the night of the talent show, Andre's hands were sweating so much that he could barely hold the trumpet. Through a gap in the curtain, he could see his grandmother in the third row, wearing her church hat.`,
      },
    ],
  },
];

/** The assignment prompt for one library entry: grade, task, and passage(s). */
export function acapTdwLibraryPrompt(entry: AcapTdwLibraryEntry): string {
  const passages = entry.passages
    .map((passage) => `${passage.title}\n\n${passage.text}`)
    .join('\n\n');
  const readLine =
    entry.passages.length > 1
      ? 'Read both passages. Then write your essay.'
      : entry.mode === 'narrative'
        ? 'Read the passage. Then write your story.'
        : 'Read the passage. Then write your essay.';
  return `Grade ${entry.grade} ACAP Text-Dependent Writing practice

Writing task: ${entry.task}

${readLine}

${passages}

(${ORIGINAL_PASSAGE_NOTE})`;
}

export function acapTdwLibraryForMode(mode: AcapTdwMode) {
  return ACAP_TDW_LIBRARY.filter((entry) => entry.mode === mode).sort(
    (a, b) => a.grade - b.grade || a.title.localeCompare(b.title)
  );
}

/**
 * Later phase (not built yet): practice for the selected-response writing
 * items in ACAP Session 3. These are the state's sample stems, word for word,
 * kept here so the next build starts from the real item wording.
 */
export const ACAP_SELECTED_RESPONSE_SAMPLE_STEMS = [
  { grade: 6, skill: 'Argument (W.6.21)', stem: 'Which sentences in the student’s paragraph provide the most relevant evidence to support the claim? Choose two answers.' },
  { grade: 6, skill: 'Informative (W.6.22)', stem: 'Which sentence is an example of formal language that could be used in an informative essay?' },
  { grade: 6, skill: 'Narrative (W.6.23)', stem: 'Which sentence should the student include at the end of the paragraph to best add descriptive details?' },
  { grade: 6, skill: 'Research (W.6.27)', stem: 'Choose the source that would most likely provide the most relevant information to answer each research question that the student wants to address in the report.' },
  { grade: 6, skill: 'Research (W.6.28)', stem: 'Which sentence best paraphrases the information from the source?' },
  { grade: 6, skill: 'Conventions (L.6.37)', stem: 'Which sentence has correct subject-verb agreement?' },
  { grade: 6, skill: 'Conventions (L.6.38)', stem: 'Which sentence uses parentheses incorrectly?' },
  { grade: 7, skill: 'Argument (W.7.20)', stem: 'Move the sentences into the chart to create the most logical order for the paragraph.' },
  { grade: 7, skill: 'Informative (W.7.21)', stem: 'What information should be in the concluding section of the report?' },
  { grade: 7, skill: 'Narrative (W.7.22)', stem: 'Using the drop-down menus, choose the most descriptive words to complete the sentences.' },
  { grade: 7, skill: 'Research (W.7.26)', stem: 'If the student were conducting additional research, which question would best help the student gain a deeper understanding of a stingray?' },
  { grade: 7, skill: 'Research (W.7.27)', stem: 'Which sources would most likely provide relevant information about the topic? Choose two answers.' },
  { grade: 7, skill: 'Conventions (L.7.36d)', stem: 'Which sentence should be revised because it has a dangling modifier?' },
  { grade: 7, skill: 'Conventions (L.7.37b)', stem: 'Which sentence contains a word that is misspelled?' },
  { grade: 8, skill: 'Argument (W.8.20)', stem: 'Which word or phrase best clarifies the relationship between the sentences?' },
  { grade: 8, skill: 'Informative (W.8.21)', stem: 'Then, select the two sentences that should be removed because they interfere with the clear development of the main topic of the paragraph.' },
  { grade: 8, skill: 'Narrative (W.8.22)', stem: 'Which pair of sentences, if added to the beginning of the narrative, would best establish the setting and introduce the main characters?' },
  { grade: 8, skill: 'Research (W.8.26)', stem: 'Since the source addresses the focus of the student’s report, which research question is most relevant?' },
  { grade: 8, skill: 'Research (W.8.27)', stem: 'Which magazine article citation is written in the correct style?' },
  { grade: 8, skill: 'Conventions (L.8.36)', stem: 'Select the two underlined verbs that are in the imperative mood.' },
  { grade: 8, skill: 'Conventions (L.8.37)', stem: 'Which sentence contains punctuation to indicate omitted words?' },
] as const;

const MODE_LABEL_FOR_LIBRARY: Record<AcapTdwMode, string> = {
  argument: 'argumentative essay',
  informative: 'informative essay',
  narrative: 'narrative',
};

/** What the assignment type page shows: one mode's tasks plus the state's references. */
export function buildAcapTdwLibraryView(mode: AcapTdwMode) {
  return {
    modeLabel: MODE_LABEL_FOR_LIBRARY[mode],
    entries: acapTdwLibraryForMode(mode).map((entry) => ({
      id: entry.id,
      grade: entry.grade,
      title: entry.title,
      task: entry.task,
      passages: entry.passages,
      modeledOn: entry.modeledOn,
      prompt: acapTdwLibraryPrompt(entry),
    })),
    stateSamples: ACAP_TDW_STATE_SAMPLES.map((sample) => ({
      grade: sample.grade,
      prompt: sample.prompt,
      passages: sample.passages,
      source: sample.source,
    })),
    rubricSources: ACAP_TDW_RUBRIC_SOURCE_URLS[mode],
  };
}
