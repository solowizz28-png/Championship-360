// SAMPLE DATA FOR TESTS AND DEVELOPMENT ONLY.
// - Localities: a small hand-typed set of real Nigerian local government areas.
//   The real list (all 774) must be loaded from a verified source.
// - Name pools: starter lists. NONE has been reviewed for cultural accuracy, so every
//   group is marked reviewed: false and is blocked in production (D-031).
import type { Element, Locality, NameData, WorldData } from '../types.ts';

const LAGOS = { yoruba: 70, igbo: 20, hausa: 10 };
const NORTH = { hausa: 85, yoruba: 10, igbo: 5 };
const EAST = { igbo: 90, yoruba: 5, hausa: 5 };
const WEST = { yoruba: 90, igbo: 5, hausa: 5 };
const SOUTH = { igbo: 40, yoruba: 30, hausa: 5 };
const MIXED = { hausa: 40, yoruba: 30, igbo: 30 };

const loc = (name: string, state: string, zone: string, ethnic: Record<string, number>): Locality =>
  ({ name, state, zone, ethnic });

export const SAMPLE_LOCALITIES: Locality[] = [
  loc('Surulere', 'Lagos', 'South West', LAGOS),
  loc('Mushin', 'Lagos', 'South West', LAGOS),
  loc('Ikorodu', 'Lagos', 'South West', LAGOS),
  loc('Alimosho', 'Lagos', 'South West', LAGOS),
  loc('Ikeja', 'Lagos', 'South West', LAGOS),
  loc('Eti-Osa', 'Lagos', 'South West', LAGOS),
  loc('Agege', 'Lagos', 'South West', LAGOS),
  loc('Kosofe', 'Lagos', 'South West', LAGOS),
  loc('Kano Municipal', 'Kano', 'North West', NORTH),
  loc('Fagge', 'Kano', 'North West', NORTH),
  loc('Gwale', 'Kano', 'North West', NORTH),
  loc('Kaduna North', 'Kaduna', 'North West', NORTH),
  loc('Zaria', 'Kaduna', 'North West', NORTH),
  loc('Onitsha North', 'Anambra', 'South East', EAST),
  loc('Awka South', 'Anambra', 'South East', EAST),
  loc('Nnewi North', 'Anambra', 'South East', EAST),
  loc('Enugu North', 'Enugu', 'South East', EAST),
  loc('Ibadan North', 'Oyo', 'South West', WEST),
  loc('Ogbomosho North', 'Oyo', 'South West', WEST),
  loc('Port Harcourt', 'Rivers', 'South South', SOUTH),
  loc('Obio-Akpor', 'Rivers', 'South South', SOUTH),
  loc('Oredo', 'Edo', 'South South', SOUTH),
  loc('Jos North', 'Plateau', 'North Central', MIXED),
  loc('Abuja Municipal', 'FCT', 'North Central', MIXED),
];

// Kit colours come from the approved brand palette.
const ORANGE = '#E5722F';
const CHARCOAL = '#252B27';
const OLIVE = '#687B50';
const CHALK = '#F1EFE5';
const PAIRS: ReadonlyArray<readonly [string, string]> = [
  [ORANGE, CHARCOAL], [OLIVE, CHALK], [CHARCOAL, ORANGE], [CHALK, OLIVE],
  [ORANGE, CHALK], [OLIVE, CHARCOAL], [CHARCOAL, CHALK], [CHALK, ORANGE],
];

function elements(category: Element['category'], names: string[], offset: number): Element[] {
  return names.map((name, i) => {
    const [colourA, colourB] = PAIRS[(offset + i) % PAIRS.length];
    return { name, category, colourA, colourB, glyph: offset + i };
  });
}

export const SAMPLE_ELEMENTS: Element[] = [
  ...elements('nature', ['Harmattan', 'Baobab', 'Savanna', 'Mangrove', 'Rapids', 'Hornbill', 'Laterite', 'Lagoon'], 0),
  ...elements('astrology', ['Eclipse', 'Zenith', 'Orion', 'Pleiades', 'Equinox', 'Comet', 'Sirius', 'Solstice'], 8),
  ...elements('culture', ['Drummers', 'Adire', 'Durbar', 'Calabash', 'Ankara', 'Highlife', 'Juju'], 16),
];

export const SAMPLE_NAMES: NameData = {
  groups: [
    {
      label: 'yoruba',
      reviewed: false,
      given: ['Tunde', 'Femi', 'Segun', 'Kunle', 'Bayo', 'Dapo', 'Sola', 'Yemi', 'Wale', 'Tobi'],
      surnames: ['Adeyemi', 'Ogunleye', 'Balogun', 'Adebayo', 'Olawale', 'Ajayi', 'Ogundipe', 'Adeleke'],
    },
    {
      label: 'igbo',
      reviewed: false,
      given: ['Chidi', 'Emeka', 'Nnamdi', 'Obinna', 'Ikenna', 'Chukwuma', 'Ifeanyi', 'Kelechi'],
      surnames: ['Okafor', 'Nwosu', 'Eze', 'Obi', 'Okonkwo', 'Nwankwo', 'Chukwu', 'Anyanwu'],
    },
    {
      label: 'hausa',
      reviewed: false,
      given: ['Musa', 'Ibrahim', 'Abubakar', 'Sani', 'Yusuf', 'Aliyu', 'Garba', 'Umar'],
      surnames: ['Bello', 'Abdullahi', 'Mohammed', 'Lawal', 'Suleiman', 'Gambo', 'Haruna', 'Danjuma'],
    },
  ],
  urbanGiven: [
    'Kelvin', 'Emmanuel', 'Prince', 'Daniel', 'Michael', 'Chris', 'Victor', 'Samuel',
    'David', 'Joseph', 'Godwin', 'Success', 'Blessing', 'Destiny', 'Jerry', 'Marvin',
  ],
  nicknames: ['Skillz', 'Chairman', 'Speedy', 'Gaffer', 'Rocket', 'The Wall', 'Magic', 'Small'],
  // A starter list of famous real names that must never be generated.
  blocklist: [
    'victor osimhen', 'wilfred ndidi', 'ahmed musa', 'jay-jay okocha', 'nwankwo kanu',
    'john obi mikel', 'samuel eto',
  ],
};

export const SAMPLE_DATA: WorldData = {
  country: 'NG',
  localities: SAMPLE_LOCALITIES,
  elements: SAMPLE_ELEMENTS,
  names: SAMPLE_NAMES,
};
