/**
 * Runs the pod lifecycle job against the database in backend/.env: ends pods that are due
 * (dissolve or close, with the reveal) and posts daily prompts. Meant for a cron every ~5 minutes.
 *
 *   pnpm lifecycle            run it
 *   pnpm lifecycle --dry-run  print what it would do, in a read-only transaction; writes nothing
 */
import { parseArgs } from 'node:util';
import { admin } from '../src/db/index.ts';
import { runLifecycle, type LifecycleOutcome } from '../src/pods/lifecycle.ts';

const { values } = parseArgs({
  options: { 'dry-run': { type: 'boolean', default: false } },
});
const dryRun = values['dry-run'];

function printOutcome(outcome: LifecycleOutcome) {
  if (outcome.status === 'skipped') {
    console.log('Skipped: another lifecycle run holds the lock.');
    return;
  }
  const verb = dryRun ? 'Would end' : 'Ended';
  if (outcome.ended.length === 0) console.log(`${verb} no pods.`);
  for (const pod of outcome.ended) {
    const how = pod.status === 'dissolved' ? `dissolved (${pod.reason})` : 'closed';
    const groups = pod.groups.length > 0 ? `, groups of ${pod.groups.join(', ')}` : '';
    console.log(`${verb} pod ${pod.podId}: ${how}, ${pod.connections} connection(s)${groups}`);
  }
  const prompted = dryRun ? 'Would post' : 'Posted';
  console.log(`${prompted} ${outcome.prompts.length} daily prompt(s).`);
  for (const prompt of outcome.prompts) console.log(`  pod ${prompt.podId}: ${prompt.body}`);
}

const now = new Date();

try {
  if (dryRun) console.log(`Dry run at ${now.toISOString()} (nothing written):`);
  printOutcome(await runLifecycle(now, admin, { dryRun }));
} finally {
  await admin.$client.end();
}
