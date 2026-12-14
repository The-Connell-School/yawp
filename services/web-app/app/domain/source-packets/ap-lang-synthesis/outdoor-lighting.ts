import type { SourcePacket } from '../source-packet';

const IMAGE_DIR = '/source-packets/ap-lang-synthesis/outdoor-lighting';

/**
 * Packet 1. Real public-domain excerpts (National Park Service, National
 * Institute of Justice), a public-domain NPS photograph, a chart we drew from
 * Department of Energy data, and two originals labeled as written for Yawp!.
 */
export const OUTDOOR_LIGHTING_PACKET: SourcePacket = {
  version: 1,
  libraryEntryId: 'ap-lang-synthesis-outdoor-lighting',
  title: 'Outdoor Lighting at Night',
  introduction:
    'Outdoor lights make streets, sidewalks, and parking lots usable after dark, and many towns are replacing older streetlights with brighter, cheaper-to-run LEDs. At the same time, scientists and park managers warn that artificial light is washing out the night sky and affecting wildlife and human sleep. Some communities now limit how bright outdoor lights can be, which way they can point, or how late they can stay on.',
  task:
    'Carefully read the following six sources, including the introductory information for each source. Then write an essay that synthesizes material from at least three of the sources and develops your position on whether communities should limit outdoor lighting at night.\n\nIn your essay, take a defensible position, support your line of reasoning with evidence from at least three of the sources, and explain how that evidence supports your reasoning. Identify the sources you use by quotation, paraphrase, or summary, and cite them as Source A, Source B, and so on, or by the descriptions in parentheses.',
  sources: [
    {
      key: 'a',
      label: 'A',
      title: 'National Park Service',
      introLine:
        'The following is excerpted from a web page published by the National Park Service, the federal agency that manages the national parks of the United States.',
      citation:
        'National Park Service. "Light Pollution." Night Skies, U.S. Department of the Interior, updated 31 Mar. 2025, www.nps.gov/subjects/nightskies/lightpollution.htm.',
      mediaType: 'text',
      body: [
        'Light Pollution is the excess or inappropriate artificial light outdoors. Light pollution occurs in three ways: glare, light trespass, and skyglow.',
        'Glare is the bright and uncomfortable light shining directly to the observer that interferes with your vision.\nLight trespass is the unintended spill of artificial light into other people’s property or space and often becomes a source of conflict.\nSkyglow is the brightening of the night sky from human-caused light scattered in the atmosphere.',
        'Outdoor lighting is often necessary for a productive modern society, nonetheless the widespread use of artificial light has substantially altered the natural pattern of darkness and obscured our view of the natural night sky. The brightening of the night sky is not limited to urban environments as the glow from cities has been documented by the NPS at distances over 200 miles from national parks.',
        'Light pollution is increasing globally, in both developed and developing countries. Satellite data show that from 2012 to 2016, continuously lit areas brightened at a rate of 2.2% per year. The naturally dark area is shrinking too as Earth’s artificially lit outdoor area grew by 2.2% per year. Furthermore, recent citizen scientists’ measurements indicate that the average night sky got brighter by 9.6% per year from 2011 to 2022, which is equivalent to doubling the sky brightness every 8 years.',
        'The exceptions to this rapid light pollution growth rate include areas where lighting regulations have been created and enforced, such as Tucson, Arizona, portions of Northern Italy, and Flagstaff, Arizona.',
        'Light scattered through the atmosphere brightens the night sky, making stars and planets impossible to see due to the reduced contrast. Light pollution also prevents the human eye from fully dark-adapting and reaching its maximum sensitivity. Sometimes, the more light there is at night, the less we can see. Light pollution tends to be most acute in urban environments, have pronounced ecological effects, and potentially influence human circadian rhythms. Light pollution also disrupts ecosystems, wastes energy, increases impacts of climate change and can have adverse health effects in humans.',
      ].join('\n\n'),
      origin: 'public-domain',
    },
    {
      key: 'b',
      label: 'B',
      title: 'National Institute of Justice',
      introLine:
        'The following is excerpted from a research summary published by CrimeSolutions, a program of the National Institute of Justice, the research agency of the U.S. Department of Justice. The summary rates crime-prevention practices based on a 2008 review of 13 studies conducted in the United States and England.',
      citation:
        'National Institute of Justice. "Practice Profile: Improved Street Lighting." CrimeSolutions, U.S. Department of Justice, 9 Mar. 2015, crimesolutions.ojp.gov/ratedpractices/38.',
      mediaType: 'text',
      body: [
        'A crime prevention strategy that aims to improve the lighting on streets to reduce crime through modifying and improving environmental measures. The practice is rated Promising for reducing crime and property offenses but rated Ineffective for violent offenses.',
        'Interventions that focus on improving street lighting aim to prevent crime by modifying an environment and reducing opportunities for crimes to be committed. These interventions may occur in public or private settings, such as residential neighborhoods, parking lots, shopping malls, campuses, hospitals, or various other facilities. . . .',
        'Situational crime prevention focuses on reducing the opportunities for crime, while also increasing the perceived risk of apprehension. It is believed that modifying the nighttime visibility within urban areas should reduce opportunities for crime by increasing the perceived risk of detection.',
        'Informal social controls and community cohesion also play a key role in these interventions. . . . Therefore, installing or improving street lighting in an area, a sign of positive investment, might signal to residents that efforts are being made to improve their community. This improvement might lead to community pride and cohesion for residents.',
        'Welsh and Farrington (2008) found that improved street lighting interventions had a significant, small impact on crime. Aggregating the results of 13 studies, the authors found an overall effect size of 1.27, meaning that crimes decreased by 21 percent in treatment areas compared with comparison areas. . . . However, when examining the results of 9 studies, Welsh and Farrington (2008) found improved street lighting interventions did not have a significant impact on violent crime.',
      ].join('\n\n'),
      origin: 'public-domain',
    },
    {
      key: 'c',
      label: 'C',
      title: 'Harlan Ridge news article',
      introLine:
        'The following is a news article written for Yawp! practice, modeled on local news coverage. The town of Harlan Ridge and the people quoted are fictional. The figures credited to the U.S. Department of Energy are real.',
      citation:
        'Written for Yawp! practice. Figures from Navigant, Adoption of Light-Emitting Diodes in Common Lighting Applications, prepared for the U.S. Department of Energy, July 2015.',
      mediaType: 'text',
      body: [
        'HARLAN RIDGE: New Streetlights Save Money, but Some Residents Say They Are Too Bright',
        'Eight months after Harlan Ridge replaced its 2,400 orange sodium streetlights with LED fixtures, the town’s electric bill for street lighting has dropped by more than half. The town council expects the $1.1 million project to pay for itself within seven years.',
        'Towns across the country are making the same switch. According to a 2015 report prepared for the U.S. Department of Energy, Los Angeles replaced more than 150,000 streetlights with LEDs, cut the energy they use by 63 percent, and saves $8 million a year. The same report notes that well-designed LED fixtures aim their light downward, so less of it is "wasted upward into the atmosphere."',
        'Not everyone in Harlan Ridge is pleased. At Tuesday’s council meeting, more than forty residents signed up to speak. Several described the new lights as harsh and bluish white, and some said light now shines into their bedrooms.',
        '"I used to see the Milky Way from my back porch," said Dana Okafor, a retired science teacher who lives on Fenwick Street. "Now I can read a newspaper out there at midnight. Nobody asked us."',
        'Others defended the change. Officer Luis Brandt of the Harlan Ridge Police Department said drivers and pedestrians can see more clearly at intersections, and that business owners on Main Street have told him they feel safer closing up at night.',
        'Council member Priya Raman has proposed a compromise: lights with warmer color, shields on fixtures near homes, and dimming to half brightness on residential streets from midnight to 5 a.m. Public works director Tom Wills said the new fixtures can be dimmed remotely at little extra cost. The council will vote on the proposal next month.',
      ].join('\n\n'),
      origin: 'original',
    },
    {
      key: 'd',
      label: 'D',
      title: 'Night-shift nurse opinion column',
      introLine:
        'The following is an opinion column written for Yawp! practice, in the voice of a hospital nurse who works the night shift. The writer is fictional.',
      citation: 'Written for Yawp! practice. Modeled on a newspaper opinion column.',
      mediaType: 'text',
      body: [
        'Dark Skies Are a Daytime Luxury',
        'Every night at 11:30, I walk from the bus stop to the hospital where I work. On a good night, the walk is three well-lit blocks. On a bad night, when a streetlight is out, I hold my keys between my fingers and walk down the middle of the street.',
        'So when I hear neighbors talk about "light pollution," I understand the idea, but I want them to picture the people who are actually outside at 2 a.m. We are nurses, bakers, warehouse workers, bus drivers, and security guards. Millions of Americans work at night. We are not looking at the stars. We are looking at the sidewalk.',
        'I do not doubt that bright lights can bother birds or keep people awake. Fixtures that glare into a bedroom window should be fixed. But a rule that dims the streets after midnight is a rule written by people who are asleep at midnight. It asks the people with the least power to take the most risk.',
        'Before any town turns down the lights, it should ask the people who walk under them. Shield the lights, point them down, change the color if the science says to. But keep them on.',
      ].join('\n\n'),
      origin: 'original',
    },
    {
      key: 'e',
      label: 'E',
      title: 'Photograph from Sequoia National Park',
      introLine:
        'The following photograph, taken by a National Park Service photographer, shows the night sky from the summit of Mount Whitney in Sequoia National Park, California.',
      citation:
        'Banet, Ben. "L.A. skyglow from 200 miles away atop Mt. Whitney, Sequoia National Park, CA." National Park Service, www.nps.gov/subjects/nightskies/lightpollution.htm.',
      mediaType: 'image',
      body: '',
      imageUrl: `${IMAGE_DIR}/source-e-mt-whitney-skyglow.jpg`,
      imageAlt:
        'The Milky Way arcs across a starry sky above snowy mountain peaks. Along the horizon, a band of orange glow brightens the lower sky.',
      caption:
        'The orange glow along the horizon is light from the Los Angeles area, about 200 miles away.',
      textForTutor:
        'A tall night photograph from the top of Mount Whitney. The upper two-thirds is a dark sky full of stars with the Milky Way running diagonally through it. Near the bottom, above dark, snow-streaked mountain ridges, the horizon glows orange and yellow; the caption says this is skyglow from the Los Angeles area about 200 miles away. The photo shows that city light reaches even remote wilderness, while the sky overhead is still dark enough to show the Milky Way.',
      origin: 'public-domain',
    },
    {
      key: 'f',
      label: 'F',
      title: 'Chart of LED energy savings',
      introLine:
        'The following chart was made for Yawp! practice using data from a 2015 report prepared for the U.S. Department of Energy. It compares the electricity that LED street and area lights saved in 2014 with what they would have saved if every such light in the country had been an LED.',
      citation:
        'Chart created for Yawp! practice. Data from Navigant, Adoption of Light-Emitting Diodes in Common Lighting Applications, prepared for the U.S. Department of Energy, July 2015, Table 3.7.',
      mediaType: 'image',
      body: '',
      imageUrl: `${IMAGE_DIR}/source-f-led-savings-chart.svg`,
      imageAlt:
        'Bar chart. In 2014, LED street and area lights saved 0.9 terawatt-hours of electricity. If all 45 million street and area lights had been LEDs, they would have saved 19 terawatt-hours.',
      caption:
        'In 2014, 5.7 million of the 45 million street and area lights in the United States (13 percent) were LEDs.',
      textForTutor:
        'Bar chart titled "Electricity Saved by LED Street and Area Lights, U.S., 2014," in terawatt-hours per year. Left bar, "Actual savings (5.7 million LEDs, 13% of lights)": 0.9 TWh. Right bar, dashed outline, "Possible savings (if all 45 million were LEDs)": 19 TWh. The chart supports the energy and cost argument for LEDs; it says nothing about brightness, skyglow, or safety.',
      origin: 'original',
    },
  ],
};
