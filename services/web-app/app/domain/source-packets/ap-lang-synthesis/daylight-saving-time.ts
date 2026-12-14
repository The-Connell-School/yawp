import type { SourcePacket } from '../source-packet';

const IMAGE_DIR = '/source-packets/ap-lang-synthesis/daylight-saving-time';

/**
 * Packet 3. Real public-domain excerpts (Department of Energy report to
 * Congress, National Heart, Lung, and Blood Institute), a 1918 poster from the
 * Library of Congress, a chart we drew from the DOE report, and two originals
 * labeled as written for Yawp!.
 */
export const DAYLIGHT_SAVING_TIME_PACKET: SourcePacket = {
  version: 1,
  libraryEntryId: 'ap-lang-synthesis-daylight-saving-time',
  title: 'Changing the Clocks',
  introduction:
    'Twice a year, most Americans change their clocks: forward one hour in March for daylight saving time, and back one hour in November. The practice began during World War I to save fuel. Today, some people want to keep daylight saving time all year, some want to stay on standard time all year, and others think the current system works well enough.',
  task:
    'Carefully read the following six sources, including the introductory information for each source. Then write an essay that synthesizes material from at least three of the sources and develops your position on whether the United States should stop changing its clocks twice a year.\n\nIn your essay, take a defensible position, support your line of reasoning with evidence from at least three of the sources, and explain how that evidence supports your reasoning. Identify the sources you use by quotation, paraphrase, or summary, and cite them as Source A, Source B, and so on, or by the descriptions in parentheses.',
  sources: [
    {
      key: 'a',
      label: 'A',
      title: 'Department of Energy',
      introLine:
        'The following is excerpted from a 2008 report to Congress by the U.S. Department of Energy. In 2007, a federal law lengthened daylight saving time by about four weeks, starting it in mid-March instead of April and ending it in November instead of October. Congress asked the department to measure the effect on energy use.',
      citation:
        'U.S. Department of Energy. Impact of Extended Daylight Saving Time on National Energy Consumption: Report to Congress, Energy Policy Act of 2005, Section 110. Office of Energy Efficiency and Renewable Energy, Oct. 2008.',
      mediaType: 'text',
      body: [
        'This report presents the results of impacts of Extended Daylight Saving Time on the national energy consumption in the United States. The key findings are:',
        'The total electricity savings of Extended Daylight Saving Time were about 1.3 Tera Watt-hour (TWh). This corresponds to 0.5 percent per each day of Extended Daylight Saving Time, or 0.03 percent of electricity consumption over the year. In reference, the total 2007 electricity consumption in the United States was 3,900 TWh.',
        'During Extended Daylight Saving Time, electricity savings generally occurred over a three- to five-hour period in the evening with small increases in usage during the early-morning hours. On a daily percentage basis, electricity savings were slightly greater during the March (spring) extension of Extended Daylight Saving Time than the November (fall) extension. On a regional basis, some southern portions of the United States exhibited slightly smaller impacts of Extended Daylight Saving Time on energy savings compared to the northern regions, a result possibly due to a small, offsetting increase in household air conditioning usage.',
        'Changes in national traffic volume and motor gasoline consumption for passenger vehicles in 2007 were determined to be statistically insignificant and therefore, could not be attributed to Extended Daylight Saving Time.',
      ].join('\n\n'),
      origin: 'public-domain',
    },
    {
      key: 'b',
      label: 'B',
      title: 'National Heart, Lung, and Blood Institute',
      introLine:
        'The following is a news summary published by the National Heart, Lung, and Blood Institute, part of the National Institutes of Health, describing a study of young doctors in their first year of hospital training.',
      citation:
        'National Heart, Lung, and Blood Institute. "Daylight Saving Time Changes Impact People Differently, according to New Research." National Institutes of Health, 2021, www.nhlbi.nih.gov/news/2021/daylight-saving-time-changes-impact-people-differently-according-new-research.',
      mediaType: 'text',
      body: [
        'Twice a year, many Americans prepare for daylight saving time – a period when time springs forward by an hour in March and falls back in November – by adjusting their clocks. A study in Scientific Reports found this change impacts people differently – based on their tendency to be an early riser or to go to bed later. As part of the Intern Health Study, 831 medical residents shared their genetic information and wore a fitness tracker to track their sleep patterns. Researchers assessed changes in their sleep schedules the week before, during, and after daylight saving time in March 2019. They found early risers, based on genetic associations, took a few days to adjust to losing an hour of sleep and gaining daylight. But those wired to stay up later were affected by the time change a week later. They showed signs of jet lag, the feeling of being misaligned when traveling across time zones.',
        'The authors note sleep deprivation has been associated with an increased number of car accidents and heart attacks. For medical residents, this extra sleep loss could also translate to an increased number of medical errors and exaggerate depressive symptoms – especially for those most impacted by the time difference.',
      ].join('\n\n'),
      origin: 'public-domain',
    },
    {
      key: 'c',
      label: 'C',
      title: 'News article on the clock debate',
      introLine:
        'The following is a news article written for Yawp! practice, modeled on national news coverage. The people quoted are fictional. The facts about federal and state law are real.',
      citation: 'Written for Yawp! practice. Modeled on a national news article.',
      mediaType: 'text',
      body: [
        'Everyone Hates Changing the Clocks. No One Agrees on the Fix.',
        'Americans may complain every March when they lose an hour of sleep, but agreeing on what to do about it has proved much harder.',
        'Federal law lets a state stay on standard time all year, as Arizona and Hawaii do. It does not let a state stay on daylight saving time all year. Even so, about twenty states have passed laws or resolutions saying they will switch to permanent daylight saving time if Congress ever allows it. In 2022, the U.S. Senate passed a bill to make daylight saving time permanent nationwide, but the House of Representatives never voted on it.',
        'The two camps want very different things. Supporters of permanent daylight saving time point to brighter evenings for shopping, sports, and time outdoors. "People want the light when they are awake and free to use it," said Marcus Hale, who runs a youth baseball league. "Nobody is playing catch at 6 a.m."',
        'Many sleep researchers prefer permanent standard time, which would keep winter mornings lighter. Under year-round daylight saving time, the sun would not rise until after 8 a.m. on winter mornings in many northern and western cities. "Our bodies set their clocks by morning light," said Dr. Ellen Sato, a sleep physician. "Dark mornings, all winter long, are not a small thing for teenagers who have to catch a bus at 7."',
        'The United States has tried year-round daylight saving time before. Congress adopted it in January 1974, during an energy crisis, and repealed it before the year was out after parents complained about children going to school in the dark.',
      ].join('\n\n'),
      origin: 'original',
    },
    {
      key: 'd',
      label: 'D',
      title: 'Small-business owner opinion column',
      introLine:
        'The following is an opinion column written for Yawp! practice, in the voice of a woman who owns an ice cream shop and a miniature golf course. The writer is fictional.',
      citation: 'Written for Yawp! practice. Modeled on a newspaper opinion column.',
      mediaType: 'text',
      body: [
        'Keep the Clocks Where They Are, and Leave Them There',
        'My business lives on daylight. Families do not come out for mini golf in the dark, and nobody wants an ice cream cone when the parking lot lights are already on. The second Sunday in March is my favorite day of the year, because it is the day my customers come back.',
        'I would happily keep that extra evening hour all year. In December, the sun sets here before 5 p.m. Kids get out of school, finish practice, and walk home in the dark. An extra hour of evening light would mean more time outside, more people in shops and restaurants, and fewer drivers on dark roads at rush hour.',
        'I know some people prefer the switch the other way, to standard time all year. I can live with that, too, if I have to. What I cannot understand is why we keep doing both. Every spring we lose an hour of sleep, every fall we gain it back, and every year we act surprised. Pick one, and let us all get some rest.',
      ].join('\n\n'),
      origin: 'original',
    },
    {
      key: 'e',
      label: 'E',
      title: '1918 poster',
      introLine:
        'The following poster was printed in 1918, the first year the United States observed daylight saving time. Congress adopted it during World War I to save fuel. The poster was produced by United Cigar Stores.',
      citation:
        '"Saving Daylight Ends for 1918, Sunday, Oct. 27th." United Cigar Stores Company, 1918. Library of Congress Prints and Photographs Division, cph 3g09924.',
      mediaType: 'image',
      body: '',
      imageUrl: `${IMAGE_DIR}/source-e-saving-daylight-1918-poster.jpg`,
      imageAlt:
        'A 1918 poster headed "Saving Daylight ends for 1918, Sunday, Oct. 27th." Uncle Sam shakes hands with a small figure in a soldier’s uniform whose head is a clock labeled "One Hour of Extra Daylight." The clock figure says, "Good-bye, Uncle, see you next Spring." At the bottom: "Set your clock back one hour at 2 a.m. Sunday October 27th."',
      caption: null,
      textForTutor:
        'A 1918 poster, orange and red, with a rising sun behind the words "Saving Daylight ends for 1918, Sunday, Oct. 27th." Uncle Sam bends to shake hands with a small soldier carrying a suitcase marked "U.S.A."; the soldier\'s head is a clock face labeled "One Hour of Extra Daylight." A speech line reads "Good-bye, Uncle, see you next Spring." The bottom line reads "Set your clock back one hour at 2 a.m. Sunday October 27th." The poster presents the extra hour of daylight as a patriotic wartime contribution and treats its return in spring as something to look forward to.',
      origin: 'public-domain',
    },
    {
      key: 'f',
      label: 'F',
      title: 'Chart of electricity savings',
      introLine:
        'The following chart was made for Yawp! practice using data from the 2008 U.S. Department of Energy report in Source A. It shows how much electricity was saved on an average day during the four extra weeks of daylight saving time in 2007, in several regions of the country.',
      citation:
        'Chart created for Yawp! practice. Data from U.S. Department of Energy, Impact of Extended Daylight Saving Time on National Energy Consumption: Report to Congress, Oct. 2008, Table 2-1 and Executive Summary.',
      mediaType: 'image',
      body: '',
      imageUrl: `${IMAGE_DIR}/source-f-dst-electricity-chart.svg`,
      imageAlt:
        'Horizontal bar chart of electricity saved per day of extended daylight saving time in 2007: California 0.93 percent, New England 0.68 percent, U.S. average 0.48 percent, Florida 0.40 percent, Mid-South 0.27 percent. A note says that over the whole year, the extension saved about 0.03 percent of U.S. electricity use.',
      caption: null,
      textForTutor:
        'Horizontal bar chart titled "Electricity Saved per Day of Extended Daylight Saving Time," average percent of daily electricity use saved in spring and fall 2007. California 0.93%, New England 0.68%, U.S. average 0.48% (highlighted), Florida 0.40%, Mid-South 0.27%. A note under the chart: for the whole year, the extension saved about 0.03% of U.S. electricity use. The savings are real but small, and they vary by region.',
      origin: 'original',
    },
  ],
};
