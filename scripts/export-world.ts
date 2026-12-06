// Usage: node scripts/export-world.ts <seed> > world.sql
// Builds the sample world and prints it as SQL. Sample data only: the name lists are
// not yet reviewed, so this is for development and tests, not for production.
import { generateWorld } from '../packages/worldgen/src/world.ts';
import { SAMPLE_DATA } from '../packages/worldgen/src/data/sample.ts';
import { worldToSql } from '../packages/worldgen/src/sql.ts';

const seed = process.argv[2] ?? 'test-world-1';
const world = generateWorld(SAMPLE_DATA, { seed, allowUnreviewed: true });
process.stdout.write(worldToSql(world, SAMPLE_DATA));
