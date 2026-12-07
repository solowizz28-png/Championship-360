
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  coordinateManagerAllocation,
  type AllocationRequest,
  type ManagerAllocationResult,
  type ProvisioningOperations,
} from '../src/provisioning-coordinator.ts';

const request: AllocationRequest = {
  requestId: 'request-41',
  profileId: 'manager-41',
  countryCode: 'NG',
};

const allocated: ManagerAllocationResult = {
  status: 'allocated',
  tier: 2,
  groupNumber: 2,
  clubId: 'club-41',
};

const groupRequired: ManagerAllocationResult = {
  status: 'group_required',
  tier: 2,
  groupNumber: 2,
  requiredClubCount: 20,
};

function successfulOperations(
  calls: string[] = [],
): ProvisioningOperations {
  return {
    async allocateManager(input) {
      calls.push(`allocate:${input.requestId}`);

      if (calls.filter((call) => call.startsWith('allocate:')).length === 1) {
        return groupRequired;
      }

      return allocated;
    },

    async provisionGroup(input) {
      calls.push(
        `provision:${input.tier}:${input.groupNumber}:${input.requiredClubCount}`,
      );

      assert.equal(input.request.requestId, request.requestId);

      return {
        clubCount: 20,
        playerCount: 440,
      };
    },

    async completeGroupProvisioning(requestId) {
      calls.push(`complete:${requestId}`);

      return {
        status: 'group_provisioned',
        tier: 2,
        groupNumber: 2,
        clubCount: 20,
        playerCount: 440,
      };
    },
  };
}

test('existing allocation returns without provisioning a group', async () => {
  const calls: string[] = [];
  const operations = successfulOperations(calls);

  operations.allocateManager = async () => {
    calls.push('allocate');
    return allocated;
  };

  const result = await coordinateManagerAllocation(request, operations);

  assert.deepEqual(result, allocated);
  assert.deepEqual(calls, ['allocate']);
});

test('group-required allocation provisions and retries the same request', async () => {
  const calls: string[] = [];
  const result = await coordinateManagerAllocation(
    request,
    successfulOperations(calls),
  );

  assert.deepEqual(result, allocated);

  assert.deepEqual(calls, [
    'allocate:request-41',
    'provision:2:2:20',
    'complete:request-41',
    'allocate:request-41',
  ]);
});

test('provisioning failure prevents completion and allocation retry', async () => {
  const calls: string[] = [];
  const operations = successfulOperations(calls);

  operations.provisionGroup = async () => {
    calls.push('provision');
    throw new Error('Group generation failed');
  };

  await assert.rejects(
    coordinateManagerAllocation(request, operations),
    /Group generation failed/,
  );

  assert.deepEqual(calls, [
    'allocate:request-41',
    'provision',
  ]);
});

test('incorrect group size prevents provisioning completion', async () => {
  const calls: string[] = [];
  const operations = successfulOperations(calls);

  operations.provisionGroup = async () => {
    calls.push('provision');

    return {
      clubCount: 19,
      playerCount: 418,
    };
  };

  await assert.rejects(
    coordinateManagerAllocation(request, operations),
    /must contain 20 clubs and 440 players/,
  );

  assert.deepEqual(calls, [
    'allocate:request-41',
    'provision',
  ]);
});

test('mismatched completion prevents allocation retry', async () => {
  const calls: string[] = [];
  const operations = successfulOperations(calls);

  operations.completeGroupProvisioning = async () => {
    calls.push('complete');

    return {
      status: 'group_provisioned',
      tier: 2,
      groupNumber: 1,
      clubCount: 20,
      playerCount: 440,
    };
  };

  await assert.rejects(
    coordinateManagerAllocation(request, operations),
    /did not match the requested group/,
  );

  assert.deepEqual(calls, [
    'allocate:request-41',
    'provision:2:2:20',
    'complete',
  ]);
});

test('a repeated group-required result after provisioning is rejected', async () => {
  const calls: string[] = [];
  const operations = successfulOperations(calls);

  operations.allocateManager = async () => {
    calls.push('allocate');
    return groupRequired;
  };

  await assert.rejects(
    coordinateManagerAllocation(request, operations),
    /still requires another group/,
  );

  assert.deepEqual(calls, [
    'allocate',
    'provision:2:2:20',
    'complete:request-41',
    'allocate',
  ]);
});

test('empty request details are rejected before database operations', async () => {
  const calls: string[] = [];
  const operations = successfulOperations(calls);

  await assert.rejects(
    coordinateManagerAllocation(
      { ...request, profileId: ' ' },
      operations,
    ),
    /are required/,
  );

  assert.deepEqual(calls, []);
});
