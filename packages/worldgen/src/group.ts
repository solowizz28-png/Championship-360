// Generates one additional competition group independently of the initial world.
// Pure and deterministic: no database access or mutation of the existing world.
import { rngFor } from './prng.ts';
import { DEFAULT_CONFIG } from './config.ts';
import type { WorldConfig } from './config.ts';
import { buildClub } from './clubs.ts';
import { generateName } from './names.ts';
import {
  ageAdjust,
  generateAge,
  generateBloom,
  generatePositions,
  generatePotential,
  generateSkills,
  generateTraits,
} from './players.ts';
import { roleGroupOf, skillIndex } from '../../rules/src/calc.ts';
import type { Position } from '../../rules/src/data.ts';
import type {
  GeneratedClub,
  GeneratedGroup,
  GeneratedPlayer,
  Locality,
  WorldData,
} from './types.ts';

export type GroupOptions = {
  seed: string | number;
  tier: number;
  groupNumber: number;
  startSeason?: number;
  allowUnreviewed?: boolean;

  // Names and codes already used by clubs in this country.
  // Supply these when provisioning a group into an existing world.
  existingClubNames?: readonly string[];
  existingShortCodes?: readonly string[];
};

function squadPositions(cfg: WorldConfig): Position[] {
  const out: Position[] = [];

  for (const [position, count] of cfg.squadTemplate) {
    for (let i = 0; i < count; i++) {
      out.push(position as Position);
    }
  }

  return out;
}

export function generateGroup(
  data: WorldData,
  options: GroupOptions,
  overrides: Partial<WorldConfig> = {},
): GeneratedGroup {
  const cfg: WorldConfig = { ...DEFAULT_CONFIG, ...overrides };
  const {
    seed,
    tier,
    groupNumber,
    startSeason = 1,
    allowUnreviewed = false,
  } = options;

  if (!Number.isInteger(tier) || tier < 1 || tier > 4) {
    throw new Error('Tier must be an integer between 1 and 4');
  }

  if (!Number.isInteger(groupNumber) || groupNumber < 1) {
    throw new Error('Group number must be a positive integer');
  }
  if (!Number.isInteger(startSeason) || startSeason < 1) {
    throw new Error('Start season must be a positive integer');
  }
  if (data.localities.length < 20) {
    throw new Error(`Need at least 20 localities, got ${data.localities.length}`);
  }

  if (data.elements.length === 0) {
    throw new Error('At least one club element is required');
  }

  if (!cfg.tierMeanSI[tier]) {
    throw new Error(`No player ability configuration for tier ${tier}`);
  }

  const usableGroups = data.names.groups.filter(
    (group) => allowUnreviewed || group.reviewed,
  );

  if (usableGroups.length === 0) {
    throw new Error(
      'No reviewed name groups. Unreviewed groups are only allowed in tests (D-031).',
    );
  }

  const positions = squadPositions(cfg);
  const localityRng = rngFor(seed, 'group', tier, groupNumber, 'localities');
  const chosenLocalities = localityRng.shuffle(data.localities).slice(0, 20);

  const usedNames = new Set(
    (options.existingClubNames ?? []).map((name) => name.toLowerCase()),
  );

  const usedCodes = new Set(options.existingShortCodes ?? []);

  const clubs: GeneratedClub[] = [];
  const players: GeneratedPlayer[] = [];

  const localityByName = new Map<string, Locality>();
  for (const locality of data.localities) {
    localityByName.set(locality.name, locality);
  }

  for (let index = 0; index < chosenLocalities.length; index++) {
    const slot = index + 1;
    const locality = chosenLocalities[index];

    const clubRng = rngFor(seed, 'group', tier, groupNumber, 'club', slot);

    let club: GeneratedClub | null = null;

    for (let attempt = 0; attempt < 200 && club === null; attempt++) {
      const element = clubRng.pick(data.elements);

      const candidate = buildClub({
        rng: clubRng,
        cfg,
        tier,
        slot,
        locality,
        element,
        usedCodes,
      });

      if (!usedNames.has(candidate.name.toLowerCase())) {
        club = {
          ...candidate,
          key: `club-${tier}-group-${groupNumber}-${slot}`,
        };
      }
    }

    if (club === null) {
      throw new Error(
        `Could not generate a unique club name for ${locality.name} in tier ${tier}, group ${groupNumber}`,
      );
    }

    usedNames.add(club.name.toLowerCase());
    usedCodes.add(club.shortCode);
    clubs.push(club);

    for (let i = 0; i < positions.length; i++) {
      const primary = positions[i];
      const key = `${club.key}-p${i + 1}`;

      const identityRng = rngFor(seed, 'player', key, 'identity');
      const abilityRng = rngFor(seed, 'player', key, 'ability');
      const nameRng = rngFor(seed, 'player', key, 'name');
      const appearanceRng = rngFor(seed, 'player', key, 'appearance');

      const age = generateAge(identityRng, cfg);

      const target = Math.round(
        Math.min(
          940,
          Math.max(
            160,
            cfg.tierMeanSI[tier] +
              club.strengthOffset +
              ageAdjust(age, cfg) +
              abilityRng.normal(0, cfg.playerSD),
          ),
        ),
      );

      const skills = generateSkills(primary, target, abilityRng);
      const si = skillIndex(primary, skills);
      const potentialSI = generatePotential(si, age, abilityRng, cfg);

      const playerName = generateName(
        nameRng,
        locality,
        data.names,
        usableGroups,
        cfg,
      );

      players.push({
        key,
        clubKey: club.key,
        roleGroup: roleGroupOf(primary),
        givenName: playerName.given,
        familyName: playerName.family,
        nickname: playerName.nickname,
        nameGroup: playerName.group,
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
    }
  }

  return {
    seed,
    tier,
    groupNumber,
    startSeason,
    name: `Group ${groupNumber}`,
    clubs,
    players,
  };
}
