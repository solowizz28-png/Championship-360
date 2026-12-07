
import { groupStatements } from './sql.ts';
import type { GroupSqlContext } from './sql.ts';
import type { GeneratedGroup, WorldData } from './types.ts';

export type GroupProvisioningSqlContext = GroupSqlContext & {
  requestId: string;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function quote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

/**
 * Generates a transaction-safe group insertion script.
 *
 * The database lock function is called inside the same transaction
 * as the inserts. A competing provisioning transaction for the same
 * country must wait and then re-check whether the group already exists.
 */
export function groupProvisioningToSql(
  group: GeneratedGroup,
  data: WorldData,
  context: GroupProvisioningSqlContext,
): string {
  if (!UUID_PATTERN.test(context.requestId)) {
    throw new Error('A valid allocation request UUID is required');
  }

  const statements = groupStatements(group, data, context);
  const body = statements
    .map((statement) => statement.sql)
    .join('\n\n')
    .split('\n')
    .map((line) => `    ${line}`)
    .join('\n');

  const lockCall = [
    'private.begin_group_provisioning(',
    quote(context.requestId),
    quote(data.country),
    quote(context.seasonId),
    String(group.tier),
    String(group.groupNumber),
  ].join(', ');

  return (
    `-- Concurrency-safe provisioning for tier ${group.tier}, ` +
    `group ${group.groupNumber}.\n` +
    `-- The country lock is held until this transaction commits.\n` +
    `begin;\n\n` +
    `do $group_provisioning$\n` +
    `declare\n` +
    `  v_should_insert boolean;\n` +
    `begin\n` +
    `  v_should_insert := ${lockCall});\n\n` +
    `  if v_should_insert then\n` +
    `${body}\n` +
    `  end if;\n` +
    `end\n` +
    `$group_provisioning$;\n\n` +
    `commit;\n`
  );
}
