// Player name generation (D-031).
//
// Cultural given names and surnames are kept within the same reviewed
// name group. Cross-group combinations are deliberately not generated.
import type { Rng } from './prng.ts';
import type { WorldConfig } from './config.ts';
import type { Locality, NameData, NameGroup } from './types.ts';
export type GeneratedName = {
  given: string;
  family: string;
  nickname: string | null;
  group: string;
};
function pickGroup(
  rng: Rng,
  locality: Locality,
  names: NameData,
  usable: readonly NameGroup[],
): NameGroup {
  const weighted: Array<readonly [NameGroup, number]> = [];
  for (const group of usable) {
    const weight = locality.ethnic[group.label];
    if (weight && weight > 0) {
      weighted.push([group, weight]);
    }
  }
  // If no reviewed group has a weight for this locality, use a
  // deterministic random choice from the available reviewed groups.
  if (weighted.length === 0) {
    return rng.pick(usable);
  }
  return rng.weighted(weighted);
}
export function generateName(
  rng: Rng,
  locality: Locality,
  names: NameData,
  usable: readonly NameGroup[],
  cfg: WorldConfig,
): GeneratedName {
  if (usable.length === 0) {
    throw new Error('At least one usable name group is required');
  }
  const blocked = new Set(
    names.blocklist.map((name) => name.toLowerCase()),
  );
  for (let attempt = 0; attempt < 50; attempt++) {
    const group = pickGroup(rng, locality, names, usable);
    // Given name and surname always come from the same cultural group.
    const pattern = rng.weighted(cfg.namePatternWeights);
    let given: string;
    if (pattern === 'uc') {
      given = rng.pick(names.urbanGiven);
    } else if (pattern === 'cuc') {
      given = `${rng.pick(group.given)} ${rng.pick(names.urbanGiven)}`;
    } else {
      given = rng.pick(group.given);
    }
    const family = rng.pick(group.surnames);
    const nickname = rng.chance(cfg.nicknameChance)
      ? rng.pick(names.nicknames)
      : null;
    if (!blocked.has(`${given} ${family}`.toLowerCase())) {
      return {
        given,
        family,
        nickname,
        group: group.label,
      };
    }
  }
  throw new Error('Could not generate a name that avoids the block list');
}
