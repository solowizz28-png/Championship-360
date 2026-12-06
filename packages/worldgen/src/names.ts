// Player name generation (D-031). Four patterns:
//   cc  cultural given + cultural surname
//   uc  urban given + cultural surname
//   cuc cultural given + urban middle name + cultural surname
// plus an optional street nickname. Name groups are weighted by the locality.
import type { Rng } from './prng.ts';
import type { WorldConfig } from './config.ts';
import type { Locality, NameData, NameGroup } from './types.ts';

export type GeneratedName = {
  given: string;
  family: string;
  nickname: string | null;
  group: string;
};

function pickGroup(rng: Rng, locality: Locality, names: NameData, usable: readonly NameGroup[]): NameGroup {
  const weighted: Array<readonly [NameGroup, number]> = [];
  for (const g of usable) {
    const w = locality.ethnic[g.label];
    if (w && w > 0) weighted.push([g, w]);
  }
  // If the locality names no usable group, fall back to any usable group.
  if (weighted.length === 0) return rng.pick(usable);
  return rng.weighted(weighted);
}

export function generateName(
  rng: Rng,
  locality: Locality,
  names: NameData,
  usable: readonly NameGroup[],
  cfg: WorldConfig,
): GeneratedName {
  const blocked = new Set(names.blocklist.map((n) => n.toLowerCase()));
  for (let attempt = 0; attempt < 50; attempt++) {
    const group = pickGroup(rng, locality, names, usable);
    const surnameGroup =
      usable.length > 1 && rng.chance(cfg.crossGroupChance)
        ? rng.pick(usable.filter((g) => g.label !== group.label))
        : group;
    const pattern = rng.weighted(cfg.namePatternWeights);
    let given: string;
    if (pattern === 'uc') given = rng.pick(names.urbanGiven);
    else if (pattern === 'cuc') given = `${rng.pick(group.given)} ${rng.pick(names.urbanGiven)}`;
    else given = rng.pick(group.given);
    const family = rng.pick(surnameGroup.surnames);
    const nickname = rng.chance(cfg.nicknameChance) ? rng.pick(names.nicknames) : null;
    if (blocked.has(`${given} ${family}`.toLowerCase())) continue;
    return { given, family, nickname, group: group.label };
  }
  throw new Error('Could not generate a name that avoids the block list');
}
