
import { generateWorld } from '../packages/worldgen/src/world.ts';
import { generateGroup } from '../packages/worldgen/src/group.ts';
import { SAMPLE_DATA } from '../packages/worldgen/src/data/sample.ts';
import { uuidFor } from '../packages/worldgen/src/sql.ts';
import { groupProvisioningToSql } from '../packages/worldgen/src/group-provisioning-sql.ts';

const requestId = process.argv[2];

if (!requestId) {
  throw new Error(
    'Pass the pending manager allocation request UUID as the first argument.',
  );
}

const worldSeed = 'test-world-1';

const world = generateWorld(SAMPLE_DATA, {
  seed: worldSeed,
  allowUnreviewed: true,
});

const group = generateGroup(SAMPLE_DATA, {
  seed: 'test-additional-group-2',
  tier: 2,
  groupNumber: 2,
  startSeason: 1,
  allowUnreviewed: true,
  existingClubNames: world.clubs.map((club) => club.name),
  existingShortCodes: world.clubs.map((club) => club.shortCode),
});

const seasonId = uuidFor(worldSeed, 'season', 1);

const sql = groupProvisioningToSql(group, SAMPLE_DATA, {
  requestId,
  seasonId,
  seasonNumber: 1,
});

process.stdout.write(sql);
