import type { SourcePacket } from '../source-packet';

const IMAGE_DIR = '/source-packets/ap-lang-synthesis/lawns-and-water';

/**
 * Packet 2. Real public-domain excerpts (EPA WaterSense, Bureau of
 * Reclamation, EPA Heat Islands), two charts we drew from federal data, and an
 * original opinion column labeled as written for Yawp!.
 */
export const LAWNS_AND_WATER_PACKET: SourcePacket = {
  version: 1,
  libraryEntryId: 'ap-lang-synthesis-lawns-and-water',
  title: 'Grass Lawns in Dry Places',
  introduction:
    'Green grass lawns are a familiar part of American neighborhoods, even in desert cities where rain is scarce. As drought shrinks rivers and reservoirs in the West, some cities pay homeowners to replace their grass with plants that need little water, and a few have banned new grass in front yards altogether. Others argue that lawns and other greenery cool neighborhoods, give children a place to play, and should be a matter of personal choice.',
  task:
    'Carefully read the following six sources, including the introductory information for each source. Then write an essay that synthesizes material from at least three of the sources and develops your position on whether communities in dry regions should limit grass lawns.\n\nIn your essay, take a defensible position, support your line of reasoning with evidence from at least three of the sources, and explain how that evidence supports your reasoning. Identify the sources you use by quotation, paraphrase, or summary, and cite them as Source A, Source B, and so on, or by the descriptions in parentheses.',
  sources: [
    {
      key: 'a',
      label: 'A',
      title: 'Environmental Protection Agency, WaterSense',
      introLine:
        'The following is excerpted from two web pages of WaterSense, a program of the U.S. Environmental Protection Agency that helps households and businesses use less water.',
      citation:
        'U.S. Environmental Protection Agency. "Outdoors" and "Statistics and Facts." WaterSense, www.epa.gov/watersense/outdoors and www.epa.gov/watersense/statistics-and-facts. Accessed 10 Dec. 2026.',
      mediaType: 'text',
      body: [
        'Did you know that residential outdoor water use across the United States accounts for nearly 8 billion gallons of water each day, mainly for landscape irrigation? The average U.S. household uses more water outdoors than for showering and washing clothes combined.',
        'According to a 2014 Government Accountability Report, 40 out of 50 state water managers expect water shortages under average conditions in some portion of their states over the next decade.',
        'Outdoor water use accounts for more than 30 percent of total household water use, on average, but can be as much as 60 percent of total household water use in arid regions.',
        'If the average sized lawn in the United States is watered for 20 minutes every day for 7 days, it’s like running the shower constantly for 4 days or taking more than 800 showers. That’s equivalent to the amount of water needed for the average family to take 1 year’s worth of showers.',
        'As much as 50 percent of the water we use outdoors is lost due to wind, evaporation, and runoff caused by inefficient irrigation methods and systems. A household with an automatic landscape irrigation system that isn’t properly maintained and operated can waste up to 25,000 gallons of water annually.',
      ].join('\n\n'),
      origin: 'public-domain',
    },
    {
      key: 'b',
      label: 'B',
      title: 'Bureau of Reclamation',
      introLine:
        'The following is excerpted from a web page of the U.S. Bureau of Reclamation, the federal agency that manages dams and reservoirs on the Colorado River, including Lake Mead and Lake Powell.',
      citation:
        'U.S. Bureau of Reclamation. "Colorado River Basin." U.S. Department of the Interior, www.usbr.gov/ColoradoRiverBasin/. Accessed 10 Dec. 2026.',
      mediaType: 'text',
      body: [
        'The Colorado River is a critical resource in the West, because seven basin states (Arizona, California, Colorado, Nevada, New Mexico, Utah and Wyoming) depend on it for water supply, hydropower production, recreation, fish and wildlife habitat, and other benefits. Although agricultural uses depend on 70 percent of Colorado River water, between 35 and 40 million people rely on the same water for some, if not all, of their municipal needs.',
        'April 17, 2026 — Long-term drought has reduced Colorado River system storage to about 36 percent of capacity, and the combination of the lowest snowpack on record and record-breaking March heat has further intensified drought conditions across the Basin. These compounding factors are creating elevated risks to essential water and power infrastructure that supply water to more than 40 million people, underscoring the need for immediate action.',
        'Aug. 21, 2026 — . . . The combined contents of Lake Powell and Lake Mead have not been this low since before Lake Powell began filling following the closure of the gates at Glen Canyon Dam in 1963, with both Lake Powell and Lake Mead hitting record lows the last few weeks.',
      ].join('\n\n'),
      origin: 'public-domain',
    },
    {
      key: 'c',
      label: 'C',
      title: 'Environmental Protection Agency, Heat Islands',
      introLine:
        'The following is excerpted from a web page of the U.S. Environmental Protection Agency about "heat islands," city areas that become hotter than their surroundings because pavement and buildings absorb and hold heat.',
      citation:
        'U.S. Environmental Protection Agency. "Benefits of Trees and Vegetation." Heat Islands, www.epa.gov/heatislands/benefits-trees-and-vegetation. Accessed 10 Dec. 2026.',
      mediaType: 'text',
      body: [
        'Trees and vegetation (e.g., bushes, shrubs, tall grasses) lower surface and air temperatures by providing shade and cooling through evapotranspiration. Evapotranspiration is a process in which trees and vegetation absorb water through their roots and evaporate it through their leaves. Essentially, evapotranspiration cools the air by using heat from the air to evaporate water. . . . One review of 308 studies found that, on average, urban forests were 3.0° F (1.6°C) cooler than urban non-green areas.',
        'Studies show that human interaction with nature reduces high heart rate and blood pressure, and increases immune system function. Increasing tree cover also reduces heat illnesses such as heat stroke. Similarly, tree cover is linked to fewer heat-related deaths in urban areas.',
        'Data show that certain populations experience disproportionate harm due to extreme heat, including minority populations and those with low incomes. Research shows how these relationships are also linked to vegetation. One study found that areas within cities with less vegetation have hotter temperatures, are home to more residents with lower incomes, and have more residents that are Hispanic or Black.',
      ].join('\n\n'),
      origin: 'public-domain',
    },
    {
      key: 'd',
      label: 'D',
      title: 'Parent and coach opinion column',
      introLine:
        'The following is an opinion column written for Yawp! practice, in the voice of a parent and youth soccer coach in a desert city. The writer is fictional.',
      citation: 'Written for Yawp! practice. Modeled on a newspaper opinion column.',
      mediaType: 'text',
      body: [
        'Leave Us a Little Grass',
        'Last summer my city offered me three dollars a square foot to tear out my front lawn. I understand why. We live in a desert, the river is low, and nobody needs a putting green in front of the house. I took the money and put in gravel and agave.',
        'But now the city council wants to go further and limit grass in backyards and neighborhood parks, too. That is where I get off the bus.',
        'I coach eight-year-olds. They do not practice on gravel. They roll, slide, fall, and get up again, and they need something soft to land on. When our neighborhood park lost half its turf last year, our team started practicing in a church parking lot. Two kids skinned their knees the first week. In July, the asphalt was too hot to touch by 10 a.m.',
        'Water matters. So do the places where children learn to love being outside. Cut the decorative grass, fix the leaky sprinklers, and charge more to households that water at noon. But do not ask families to give up the last patch of green where their kids can play.',
      ].join('\n\n'),
      origin: 'original',
    },
    {
      key: 'e',
      label: 'E',
      title: 'Chart of Lake Mead water levels',
      introLine:
        'The following chart was made for Yawp! practice using data from the U.S. Bureau of Reclamation. Lake Mead, formed by Hoover Dam on the Colorado River, is the largest reservoir in the United States.',
      citation:
        'Chart created for Yawp! practice. Data from U.S. Bureau of Reclamation, Lower Colorado River Operations, "Lake Mead End of Month Elevation," www.usbr.gov/lc/region/g4000/hourly/mead-elv.html. Accessed 10 Dec. 2026.',
      mediaType: 'image',
      body: '',
      imageUrl: `${IMAGE_DIR}/source-e-lake-mead-chart.svg`,
      imageAlt:
        'Line chart. Lake Mead was about 1,214 feet above sea level at the end of 1999. It fell, with some rises, to about 1,041 feet by the end of November 2026.',
      caption: null,
      textForTutor:
        'Line chart titled "Lake Mead Water Level, 1999–2026," in feet above sea level at the end of each year. A dashed line marks the top of normal storage at 1,219.6 feet. The level was 1,214 ft at the end of 1999, about 1,130 ft by 2004, about 1,086 ft in 2010, rose to 1,133 ft in 2011, then fell to about 1,081 ft by 2015 and stayed near 1,080-1,090 ft through 2020. It dropped to 1,045 ft in 2022, recovered to 1,068 ft in 2023, and reached 1,041 ft at the end of November 2026, the lowest point on the chart. Overall: a drop of about 170 feet in 27 years.',
      origin: 'original',
    },
    {
      key: 'f',
      label: 'F',
      title: 'Chart of outdoor water use',
      introLine:
        'The following chart was made for Yawp! practice using figures published by the U.S. Environmental Protection Agency.',
      citation:
        'Chart created for Yawp! practice. Data from U.S. Environmental Protection Agency, "Statistics and Facts," WaterSense, www.epa.gov/watersense/statistics-and-facts. Accessed 10 Dec. 2026.',
      mediaType: 'image',
      body: '',
      imageUrl: `${IMAGE_DIR}/source-f-outdoor-water-share-chart.svg`,
      imageAlt:
        'Bar chart. Outdoor use is more than 30 percent of household water use for the average U.S. household, and up to 60 percent for households in arid regions.',
      caption: null,
      textForTutor:
        'Bar chart titled "How Much Household Water Goes Outdoors?" showing outdoor use as a percent of total household water use. Average U.S. household: more than 30 percent. Households in arid regions: up to 60 percent. The chart shows that outdoor watering is a much bigger share of home water use in dry places, but it does not separate lawns from other outdoor uses such as gardens, trees, or pools.',
      origin: 'original',
    },
  ],
};
