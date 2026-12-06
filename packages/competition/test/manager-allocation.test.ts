
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  planManagerAllocation,
  type CompetitionGroupCapacity,
} from '../src/manager-allocation.ts';

function group(
  tier: 1 | 2 | 3 | 4,
  groupNumber: number,
  humanManagerCount: number,
  availableClubIds: string[] = [],
): CompetitionGroupCapacity {
  return {
    tier,
    groupNumber,
    humanManagerCount,
    availableClubIds,
  };
}

function initialGroups(): CompetitionGroupCapacity[] {
  return [
    group(1, 1, 0, ['premier-club']),
    group(2, 1, 0, ['championship-club']),
    group(3, 1, 0, ['professional-club']),
    group(4, 1, 0, ['amateur-club']),
  ];
}

function fillAboveAmateur(): CompetitionGroupCapacity[] {
  return [
    group(1, 1, 20),
    group(2, 1, 20),
    group(2, 2, 20),
    group(3, 1, 20),
    group(3, 2, 20),
    group(3, 3, 20),
  ];
}

test('new managers enter Premier Group 1 first', () => {
  assert.deepEqual(planManagerAllocation(initialGroups()), {
    status: 'allocate_existing_group',
    tier: 1,
    groupNumber: 1,
    clubId: 'premier-club',
  });
});

test('Premier overflow goes to Championship Group 1', () => {
  const groups = initialGroups();
  groups[0] = group(1, 1, 20);

  assert.deepEqual(planManagerAllocation(groups), {
    status: 'allocate_existing_group',
    tier: 2,
    groupNumber: 1,
    clubId: 'championship-club',
  });
});

test('Championship Group 2 is created when Group 1 is full', () => {
  const groups = initialGroups();
  groups[0] = group(1, 1, 20);
  groups[1] = group(2, 1, 20);

  assert.deepEqual(planManagerAllocation(groups), {
    status: 'create_group',
    tier: 2,
    groupNumber: 2,
    requiredClubCount: 20,
  });
});

test('allocation uses an existing lower-tier group before expanding it', () => {
  const groups = initialGroups();
  groups[0] = group(1, 1, 20);
  groups[1] = group(2, 1, 20);
  groups.push(group(2, 2, 4, ['club-in-group-2']));

  assert.deepEqual(planManagerAllocation(groups), {
    status: 'allocate_existing_group',
    tier: 2,
    groupNumber: 2,
    clubId: 'club-in-group-2',
  });
});

test('a full Championship division sends managers to Professional', () => {
  const groups = initialGroups();
  groups[0] = group(1, 1, 20);
  groups[1] = group(2, 1, 20);
  groups.push(group(2, 2, 20));

  assert.deepEqual(planManagerAllocation(groups), {
    status: 'allocate_existing_group',
    tier: 3,
    groupNumber: 1,
    clubId: 'professional-club',
  });
});

test('Professional can create Group 2 and Group 3', () => {
  const groups = [
    group(1, 1, 20),
    group(2, 1, 20),
    group(2, 2, 20),
    group(3, 1, 20),
  ];

  assert.deepEqual(planManagerAllocation(groups), {
    status: 'create_group',
    tier: 3,
    groupNumber: 2,
    requiredClubCount: 20,
  });

  groups.push(group(3, 2, 20));

  assert.deepEqual(planManagerAllocation(groups), {
    status: 'create_group',
    tier: 3,
    groupNumber: 3,
    requiredClubCount: 20,
  });
});



test('a full Professional division sends managers to Amateur', () => {
  const groups = fillAboveAmateur();

  groups.push(group(4, 1, 0, ['amateur-club']));

  assert.deepEqual(planManagerAllocation(groups), {
    status: 'allocate_existing_group',
    tier: 4,
    groupNumber: 1,
    clubId: 'amateur-club',
  });
});

test('Amateur creates Group 2 when its first group is full', () => {
  const groups = fillAboveAmateur();
  groups.push(group(4, 1, 20));

  assert.deepEqual(planManagerAllocation(groups), {
    status: 'create_group',
    tier: 4,
    groupNumber: 2,
    requiredClubCount: 20,
  });
});

test('Amateur can keep expanding beyond Group 2', () => {
  const groups = fillAboveAmateur();
  groups.push(group(4, 1, 20));
  groups.push(group(4, 2, 20));

  assert.deepEqual(planManagerAllocation(groups), {
    status: 'create_group',
    tier: 4,
    groupNumber: 3,
    requiredClubCount: 20,
  });

  groups.push(group(4, 3, 20));

  assert.deepEqual(planManagerAllocation(groups), {
    status: 'create_group',
    tier: 4,
    groupNumber: 4,
    requiredClubCount: 20,
  });
});

test('Premier can never create Group 2', () => {
  const groups = initialGroups();
  groups[0] = group(1, 1, 20);

  assert.throws(
    () => planManagerAllocation([
      ...groups,
      group(1, 2, 0, ['invalid-premier-club']),
    ]),
    /Premier Division must contain Group 1 only/,
  );
});

test('Championship cannot contain more than two groups', () => {
  const groups = initialGroups();
  groups.push(group(2, 2, 20));
  groups.push(group(2, 3, 0, ['invalid-championship-club']));

  assert.throws(
    () => planManagerAllocation(groups),
    /Division tier 2 cannot contain more than 2 groups/,
  );
});

test('Professional cannot contain more than three groups', () => {
  const groups = initialGroups();
  groups.push(group(3, 2, 20));
  groups.push(group(3, 3, 20));
  groups.push(group(3, 4, 0, ['invalid-professional-club']));

  assert.throws(
    () => planManagerAllocation(groups),
    /Division tier 3 cannot contain more than 3 groups/,
  );
});

test('Amateur is not subject to a maximum group count', () => {
  const groups = fillAboveAmateur();

  for (let groupNumber = 1; groupNumber <= 10; groupNumber++) {
    groups.push(group(4, groupNumber, 20));
  }

  assert.deepEqual(planManagerAllocation(groups), {
    status: 'create_group',
    tier: 4,
    groupNumber: 11,
    requiredClubCount: 20,
  });
});

test('a group with capacity but no eligible club blocks allocation', () => {
  const groups = initialGroups();
  groups[0] = group(1, 1, 19);

  assert.deepEqual(planManagerAllocation(groups), {
    status: 'blocked',
    tier: 1,
    reason: 'no_available_club',
  });
});

test('allocation is deterministic regardless of available club ordering', () => {
  const groups = initialGroups();
  groups[0] = group(1, 1, 3, ['club-z', 'club-a', 'club-m']);

  const result = planManagerAllocation(groups);

  assert.deepEqual(result, planManagerAllocation(groups));
  assert.equal(
    result.status === 'allocate_existing_group' ? result.clubId : null,
    'club-a',
  );
});

test('invalid manager counts are rejected', () => {
  const groups = initialGroups();
  groups[0] = group(1, 1, 21);

  assert.throws(
    () => planManagerAllocation(groups),
    /Human manager count must be between 0 and 20/,
  );
});

test('a club cannot appear in more than one group', () => {
  const groups = initialGroups();
  groups[0] = group(1, 1, 0, ['duplicate-club']);
  groups[1] = group(2, 1, 0, ['duplicate-club']);

  assert.throws(
    () => planManagerAllocation(groups),
    /appears in more than one group/,
  );
});
