
import { groupStatements, type GroupSqlContext } from './sql.ts';
import type { GeneratedGroup, WorldData } from './types.ts';

export type GroupProvisioningSqlContext = GroupSqlContext & {
  requestId: string;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const quote = (value: string): string =>
  `'${value.replace(/'/g, "''")}'`;

export function groupProvisioningToSql(
  group: GeneratedGroup,
  data: WorldData,
  context: GroupProvisioningSqlContext,
): string {
  if (!UUID_PATTERN.test(context.requestId)) {
    throw new Error('A valid provisioning request UUID is required');
  }

  const statements = groupStatements(group, data, context)
    .map((statement) => statement.sql)
    .join('\n\n');

  const lockCall =
    `private.begin_group_provisioning(` +
    [
      quote(context.requestId),
      quote(data.country),
      quote(context.seasonId),
      String(group.tier),
      String(group.groupNumber),
    ].join(', ') +
    ')';

  return (
    `-- Concurrent-safe provisioning for tier ${group.tier}, ` +
    `group ${group.groupNumber}.\n` +
    `-- Generated group inserts run only when the database lock permits them.\n` +
    `begin;\n\n` +
    `do $group_provisioning$\n` +
    `declare\n` +
    `  v_should_insert boolean;\n` +
    `begin\n` +
    `  v_should_insert := ${lockCall};\n\n` +
    `  if v_should_insert then\n` +
    statements
      .split('\n')
      .map((line) => `    ${line}`)
      .join('\n') +
    `\n` +
    `  end if;\n` +
    `end;\n` +
    `$group_provisioning$;\n\n` +
    `commit;\n`
  );
}
