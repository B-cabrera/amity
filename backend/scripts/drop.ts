/**
 * Runs the drop job against the database in backend/.env.
 *
 *   pnpm drop             run every due drop, then make sure the next one is scheduled
 *   pnpm drop --now       schedule a drop at the current time and run it (testing only)
 *   pnpm drop --dry-run   run the matcher on real data and print the report; writes nothing
 */
import { parseArgs } from 'node:util';
import { sql } from 'drizzle-orm';
import { admin } from '../src/db/index.ts';
import type { DropStats } from '../src/drops/plan.ts';
import { planDropAt, runDropNow, runDueDrops, type RunSummary } from '../src/drops/run.ts';

const { values } = parseArgs({
  options: {
    now: { type: 'boolean', default: false },
    'dry-run': { type: 'boolean', default: false },
  },
});

if (values.now && values['dry-run']) throw new Error('Pass --now or --dry-run, not both.');

function printStats(stats: DropStats) {
  console.log(
    `  entrants ${stats.entrants}, matched ${stats.matched}, unmatched ${stats.unmatched}`,
  );
  for (const [pass, pods] of Object.entries(stats.podsPerPass)) {
    console.log(`  ${pass}: ${pods} pod${pods === 1 ? '' : 's'}`);
  }
}

function printSummary(summary: RunSummary) {
  if (summary.drops.length === 0) console.log('No drops due.');
  for (const drop of summary.drops) {
    if (drop.status === 'skipped') {
      console.log(`Drop ${drop.dropId}: skipped (another run has it, or it is done)`);
      continue;
    }
    console.log(`Drop ${drop.dropId} (${drop.scheduledAt.toISOString()}): completed`);
    printStats(drop.stats);
  }
  console.log(`Next drop: ${summary.nextDropAt?.toISOString() ?? 'none'}`);
}

const now = new Date();

try {
  if (values['dry-run']) {
    const plan = await admin.transaction(async (tx) => {
      await tx.execute(sql`set transaction read only`);
      return planDropAt(tx, now);
    });
    console.log(`Dry run at ${now.toISOString()} (nothing written):`);
    printStats(plan.stats);
    const sizes = new Map<number, number>();
    for (const pod of plan.pods) {
      sizes.set(pod.memberIds.length, (sizes.get(pod.memberIds.length) ?? 0) + 1);
    }
    for (const [size, count] of [...sizes].sort((a, b) => a[0] - b[0])) {
      console.log(`  pods of ${size}: ${count}`);
    }
  } else {
    printSummary(values.now ? await runDropNow(now) : await runDueDrops(now));
  }
} finally {
  await admin.$client.end();
}
