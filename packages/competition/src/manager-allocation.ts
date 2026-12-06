
export const MAX_GROUP_CLUBS = 20;
export const MAX_HUMAN_MANAGERS_PER_GROUP = 20;

export type DivisionTier = 1 | 2 | 3 | 4;

export type CompetitionGroupCapacity = {
  tier: DivisionTier;
  groupNumber: number;
  humanManagerCount: number;
  /**
   * Clubs in this group that are eligible to be assigned
   * to a new human manager during the current season.
   */
  availableClubIds: readonly string[];
};

export type ManagerAllocationPlan =
  | {
      status: 'allocate_existing_group';
      tier: DivisionTier;
      groupNumber: number;
      clubId: string;
    }
  | {
      status: 'create_group';
      tier: Exclude<DivisionTier, 1>;
      groupNumber: number;
      requiredClubCount: 20;
    }
  | {
      status: 'blocked';
      tier: DivisionTier;
      reason: 'no_available_club';
    }
  | {
      status: 'pyramid_full';
      reason: 'amateur_capacity_reached';
    };

function validateGroups(groups: readonly CompetitionGroupCapacity[]): void {
  const seenGroups = new Set<string>();
  const seenClubs = new Set<string>();

  for (const group of groups) {
    if (!Number.isInteger(group.groupNumber) || group.groupNumber < 1) {
      throw new Error('Group numbers must be positive integers.');
    }

    if (
      !Number.isInteger(group.humanManagerCount) ||
      group.humanManagerCount < 0 ||
      group.humanManagerCount > MAX_HUMAN_MANAGERS_PER_GROUP
    ) {
      throw new Error('Human manager count must be between 0 and 20.');
    }

    const groupKey = `${group.tier}:${group.groupNumber}`;

    if (seenGroups.has(groupKey)) {
      throw new Error(`Duplicate competition group: ${groupKey}`);
    }

    seenGroups.add(groupKey);

    if (
      group.humanManagerCount + group.availableClubIds.length >
      MAX_GROUP_CLUBS
    ) {
      throw new Error(`Group ${groupKey} exceeds its 20-club capacity.`);
    }

    for (const clubId of group.availableClubIds) {
      if (!clubId.trim()) {
        throw new Error('Available club IDs cannot be empty.');
      }

      if (seenClubs.has(clubId)) {
        throw new Error(`Club ${clubId} appears in more than one group.`);
      }

      seenClubs.add(clubId);
    }
  }

  const premierGroups = groups.filter((group) => group.tier === 1);

  if (
    premierGroups.length !== 1 ||
    premierGroups[0].groupNumber !== 1
  ) {
    throw new Error('Premier Division must contain Group 1 only.');
  }

  for (const tier of [2, 3, 4] as const) {
    const tierGroups = groups
      .filter((group) => group.tier === tier)
      .map((group) => group.groupNumber)
      .sort((a, b) => a - b);

    for (let index = 0; index < tierGroups.length; index++) {
      if (tierGroups[index] !== index + 1) {
        throw new Error(
          `Groups in tier ${tier} must have sequential group numbers starting at 1.`,
        );
      }
    }
  }
}

/**
 * Produces a deterministic placement plan.
 *
 * This function does not write to the database, create clubs,
 * or change club control. Those operations belong in the
 * future server-side transactional allocation service.
 */
export function planManagerAllocation(
  groups: readonly CompetitionGroupCapacity[],
): ManagerAllocationPlan {
  validateGroups(groups);

  for (const tier of [1, 2, 3, 4] as const) {
    const tierGroups = groups
      .filter((group) => group.tier === tier)
      .sort((a, b) => a.groupNumber - b.groupNumber);

    if (tierGroups.length === 0) {
      if (tier === 1) {
        throw new Error('Premier Group 1 is missing.');
      }

      return {
        status: 'create_group',
        tier,
        groupNumber: 1,
        requiredClubCount: MAX_GROUP_CLUBS,
      };
    }

    const groupsWithHumanCapacity = tierGroups.filter(
      (group) =>
        group.humanManagerCount < MAX_HUMAN_MANAGERS_PER_GROUP,
    );

    if (groupsWithHumanCapacity.length > 0) {
      const availableGroup = groupsWithHumanCapacity.find(
        (group) => group.availableClubIds.length > 0,
      );

      if (!availableGroup) {
        return {
          status: 'blocked',
          tier,
          reason: 'no_available_club',
        };
      }

      const clubId = [...availableGroup.availableClubIds].sort()[0];

      return {
        status: 'allocate_existing_group',
        tier,
        groupNumber: availableGroup.groupNumber,
        clubId,
      };
    }

    // Premier is never allowed to expand beyond Group 1.
    if (tier === 1) {
      continue;
    }

    // Only create a new lower-tier group when every existing
    // group in that tier has reached 20 human managers.
    const highestGroupNumber = Math.max(
      ...tierGroups.map((group) => group.groupNumber),
    );

    return {
      status: 'create_group',
      tier,
      groupNumber: highestGroupNumber + 1,
      requiredClubCount: MAX_GROUP_CLUBS,
    };
  }

  return {
    status: 'pyramid_full',
    reason: 'amateur_capacity_reached',
  };
}
