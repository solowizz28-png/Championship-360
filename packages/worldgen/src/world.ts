// Builds a whole world (four divisions of clubs, each with a full squad) from a seed
// and a set of data (localities, elements, name pools). Pure: no database access.
import { rngFor } from './prng.ts';
import { DEFAULT_CONFIG, DIVISIONS } from './config.ts';
import type { WorldConfig } from './config.ts';
import { buildClub } from './clubs.ts';
import { generateName } from './names.ts';
import {
  ageAdjust, generateAge, generateBloom, generatePositions, generatePotential,
  generateSkills, generateTraits,
} from './players.ts';
import { roleGroupOf, skillIndex } from '../../rules/src/calc.ts';
import type { Position } from '../../rules/src/data.ts';
import type {
  GeneratedClub, GeneratedPlayer, GeneratedWorld, Locality, WorldData, WorldOptions,
} from './types.ts';

function squadPositions(cfg: WorldConfig): Position[] {
  const out: Position[] = [];
  for (const [pos, count] of cfg.squadTemplate) {
    for (let i = 0; i < count; i++) out.push(pos as Position);
  }
  return out;
}

export function generateWorld(
  data: WorldData,
  options: WorldOptions,
  overrides: Partial<WorldConfig> = {},
): GeneratedWorld {
  const cfg: WorldConfig = { ...DEFAULT_CONFIG, ...overrides };
  const seed = options.seed;
  const clubsPerDivision = options.clubsPerDivision ?? 20;
  const startSeason = options.startSeason ?? 1;

  if (data.localities.length < clubsPerDivision) {
    throw new Error(`Need at least ${clubsPerDivision} localities, got ${data.localities.length}`);
  }
  const usableGroups = data.names.groups.filter((g) => options.allowUnreviewed || g.reviewed);
  if (usableGroups.length === 0) {
    throw new Error('No reviewed name groups. Unreviewed groups are only allowed in tests (D-031).');
  }

  const divisions: GeneratedWorld['divisions'] = [];
  const clubs: GeneratedClub[] = [];
  const players: GeneratedPlayer[] = [];
  const usedNames = new Set<string>();
  const localityByName = new Map<string, Locality>();
  for (const l of data.localities) localityByName.set(l.name, l);
  const positions = squadPositions(cfg);

  for (const division of DIVISIONS) {
    const tier = division.tier;
    const divRng = rngFor(seed, 'division', tier);
    const chosen = divRng.shuffle(data.localities).slice(0, clubsPerDivision);
    const usedCodes = new Set<string>();
    const clubKeys: string[] = [];

    chosen.forEach((locality, index) => {
      const slot = index + 1;
      const clubRng = rngFor(seed, 'club', tier, slot);
      let club: GeneratedClub | null = null;
      for (let attempt = 0; attempt < 200 && club === null; attempt++) {
        const element = clubRng.pick(data.elements);
        const candidate = buildClub({ rng: clubRng, cfg, tier, slot, locality, element, usedCodes });
        if (!usedNames.has(candidate.name.toLowerCase())) club = candidate;
      }
      if (club === null) throw new Error(`No free club name for ${locality.name}`);
      usedNames.add(club.name.toLowerCase());
      usedCodes.add(club.shortCode);
      clubs.push(club);
      clubKeys.push(club.key);

      positions.forEach((primary, i) => {
        const key = `${club.key}-p${i + 1}`;
        // Separate streams: skills never share numbers with names or appearance.
        const identity = rngFor(seed, 'player', key, 'identity');
        const abilityRng = rngFor(seed, 'player', key, 'ability');
        const nameRng = rngFor(seed, 'player', key, 'name');
        const appearanceRng = rngFor(seed, 'player', key, 'appearance');

        const age = generateAge(identity, cfg);
        const target = Math.round(
          Math.min(
            940,
            Math.max(
              160,
              cfg.tierMeanSI[tier] + club!.strengthOffset + ageAdjust(age, cfg) +
                abilityRng.normal(0, cfg.playerSD),
            ),
          ),
        );
        const skills = generateSkills(primary, target, abilityRng);
        const si = skillIndex(primary, skills);
        const potentialSI = generatePotential(si, age, abilityRng, cfg);
        const name = generateName(nameRng, locality, data.names, usableGroups, cfg);

        players.push({
          key,
          clubKey: club!.key,
          roleGroup: roleGroupOf(primary),
          givenName: name.given,
          familyName: name.family,
          nickname: name.nickname,
          nameGroup: name.group,
          birthSeason: startSeason - age,
          nationality: data.country,
          originLocality: locality.name,
          positions: generatePositions(primary, abilityRng, cfg),
          primary,
          skills,
          skillIndex: si,
          potentialSI,
          bloom: generateBloom(abilityRng, cfg),
          traits: generateTraits(abilityRng),
          appearanceSeed: appearanceRng.int(0, 2147483647),
        });
      });
    });
    divisions.push({ tier, name: division.name, clubKeys });
  }
  return { seed, divisions, clubs, players };
}
