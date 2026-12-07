
import type { DivisionTier } from './manager-allocation.ts';

export type AllocationRequest = {
  requestId: string;
  profileId: string;
  countryCode: string;
};

export type AllocatedResult = {
  status: 'allocated';
  [key: string]: unknown;
};

export type GroupRequiredResult = {
  status: 'group_required';
  tier: Exclude<DivisionTier, 1>;
  groupNumber: number;
  requiredClubCount: 20;
  [key: string]: unknown;
};

export type OtherAllocationResult = {
  status:
    | 'no_active_season'
    | 'already_managing'
    | 'blocked'
    | 'pyramid_full';
  [key: string]: unknown;
};

export type ManagerAllocationResult =
  | AllocatedResult
  | GroupRequiredResult
  | OtherAllocationResult;

export type ProvisionGroupInput = {
  request: AllocationRequest;
  tier: Exclude<DivisionTier, 1>;
  groupNumber: number;
  requiredClubCount: 20;
};

export type ProvisionGroupReceipt = {
  clubCount: number;
  playerCount: number;
};

export type ProvisioningCompletion = {
  status: 'group_provisioned';
  tier: number;
  groupNumber: number;
  clubCount: number;
  playerCount: number;
};

export type ProvisioningOperations = {
  /**
   * Calls the private database allocation function.
   * The database remains authoritative for placement.
   */
  allocateManager(
    request: AllocationRequest,
  ): Promise<ManagerAllocationResult>;

  /**
   * Generates and inserts the requested group.
   *
   * The implementation must resolve the active season,
   * supply existing club names and short codes to worldgen,
   * and avoid inserting a group that already exists.
   */
  provisionGroup(
    input: ProvisionGroupInput,
  ): Promise<ProvisionGroupReceipt>;

  /**
   * Calls private.complete_group_provisioning after the
   * generated group has been inserted and validated.
   */
  completeGroupProvisioning(
    requestId: string,
  ): Promise<ProvisioningCompletion>;
};

/**
 * Coordinates the manager allocation and group provisioning handoff.
 *
 * Database operations are injected so this module can be tested
 * independently of PostgreSQL and the future application backend.
 *
 * Errors are deliberately allowed to propagate. A failed operation
 * must not be reported as a successful allocation.
 */
export async function coordinateManagerAllocation(
  request: AllocationRequest,
  operations: ProvisioningOperations,
): Promise<ManagerAllocationResult> {
  if (
    !request.requestId.trim() ||
    !request.profileId.trim() ||
    !request.countryCode.trim()
  ) {
    throw new Error(
      'Request ID, profile ID and country code are required.',
    );
  }

  const initialResult = await operations.allocateManager(request);

  // Most managers will be allocated without needing a new group.
  if (initialResult.status !== 'group_required') {
    return initialResult;
  }

  const requiredGroup = initialResult;

  // Generate and insert the missing group.
  const provisioned = await operations.provisionGroup({
    request,
    tier: requiredGroup.tier,
    groupNumber: requiredGroup.groupNumber,
    requiredClubCount: requiredGroup.requiredClubCount,
  });

  if (
    provisioned.clubCount !== 20 ||
    provisioned.playerCount !== 440
  ) {
    throw new Error(
      `Provisioned group must contain 20 clubs and 440 players; found ${provisioned.clubCount} clubs and ${provisioned.playerCount} players.`,
    );
  }

  // Validate the inserted group and release the pending request.
  const completion = await operations.completeGroupProvisioning(
    request.requestId,
  );

  if (
    completion.status !== 'group_provisioned' ||
    completion.tier !== requiredGroup.tier ||
    completion.groupNumber !== requiredGroup.groupNumber ||
    completion.clubCount !== 20 ||
    completion.playerCount !== 440
  ) {
    throw new Error(
      'Group provisioning completion did not match the requested group.',
    );
  }

  // Retry with the SAME request ID so the original allocation
  // request is completed rather than creating a second request.
  const finalResult = await operations.allocateManager(request);

  if (finalResult.status === 'group_required') {
    throw new Error(
      'Allocation still requires another group after provisioning.',
    );
  }

  return finalResult;
}
