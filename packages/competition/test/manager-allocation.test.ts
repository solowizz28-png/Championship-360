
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

test('new managers enter Premier Group 1 first', () => {
  assert.deepEqual(
    planManagerAllocation(initialGroups()),
    {
      status: 'allocate_existing_group',
      tier: 1,
      groupNumber: 1,
      clubId: 'premier-club',
    },
  );
});

test('Premier overflow goes to Championship', () => {
  const groups = initialGroups();
  groups[0] = group(1, 1, 20);

  assert.deepEqual(planManagerAllocation(groups), {
    status: 'allocate_existing_group',
    tier: 2,
    groupNumber: 1,
    clubId: 'championship-club',
  });
});

test('a new Championship group is planned only when its existing group is full', () => {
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

test('a group with capacity but no eligible club blocks allocation', () => {
  const groups = initialGroups();
  groups[0] = group(1, 1, 19);

  assert.deepEqual(planManagerAllocation(groups), {
    status: 'blocked',
    tier: 1,
    reason: 'no_available_club',
  });
});

test('Amateur is the final tier and cannot expand beyond the pyramid limit', () => {
  const groups = initialGroups();

  groups[0] = group(1, 1, 20);
  groups[1] = group(2, 1, 20);
  groups[2] = group(3, 1, 20);
  groups[3] = group(4, 1, 20);

  assert.deepEqual(planManagerAllocation(groups), {
    status: 'pyramid_full',
    reason: 'amateur_capacity_reached',
  });
});

test('allocation is deterministic regardless of available club ordering', () => {
  const groups = initialGroups();
  groups[0] = group(1, 1, 3, ['club-z', 'club-a', 'club-m']);

  assert.deepEqual(
    planManagerAllocation(groups),
    planManagerAllocation(groups),
  );

  assert.equal(
    planManagerAllocation(groups).status,
    'allocate_existing_group',
  );

  const result = planManagerAllocation(groups);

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
