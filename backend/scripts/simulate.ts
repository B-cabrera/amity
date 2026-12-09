import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { configs, type ConfigName } from '../src/matching/config.ts';
import {
  agesCompatible,
  distanceKm,
  energiesCompatible,
  gendersCompatible,
  match,
} from '../src/matching/matcher.ts';
import type { Entrant, MatchConfig } from '../src/matching/types.ts';
import { createRng, generateEntrants, loadInterests } from './simulation/generate.ts';

const { values } = parseArgs({
  options: {
    users: { type: 'string', default: '50,100,300,1000' },
    config: { type: 'string', default: 'all' },
    seeds: { type: 'string', default: '5' },
    nudge: { type: 'string', default: '0' },
    spread: { type: 'string', default: '3' },
    'pod-min': { type: 'string' },
    'pod-target': { type: 'string' },
    'pod-max': { type: 'string' },
    energy: { type: 'string', default: 'on' },
  },
});

const sizes = values.users.split(',').map(Number);
const configNames = (
  values.config === 'all' ? Object.keys(configs) : [values.config]
) as ConfigName[];
const seedCount = Number(values.seeds);
const generateOptions = { nudge: Number(values.nudge), spread: Number(values.spread) };

for (const name of configNames) {
  if (!(name in configs)) throw new Error(`Unknown config "${name}"`);
}

const interests = loadInterests(fileURLToPath(new URL('../../docs/INTERESTS.md', import.meta.url)));

type Reason = 'distance' | 'gender' | 'age' | 'no overlap' | 'taken / balance';

/** The first filter that leaves an unmatched user with nobody in the whole drop. */
function diagnose(user: Entrant, all: Entrant[], config: MatchConfig): Reason {
  let others = all.filter((o) => o !== user && distanceKm(user, o) <= config.maxDistanceKm);
  if (!others.length) return 'distance';
  others = others.filter((o) => gendersCompatible(user, o));
  if (!others.length) return 'gender';
  others = others.filter((o) => agesCompatible([user.age, o.age], config));
  if (!others.length) return 'age';
  if (!config.passes.some((p) => p.overlap.kind === 'none')) {
    others = others.filter((o) => [...user.categories].some((c) => o.categories.has(c)));
    if (!others.length) return 'no overlap';
  }
  return 'taken / balance';
}

const pct = (n: number, total: number) => `${((100 * n) / total).toFixed(0)}%`;

for (const name of configNames) {
  const base = configs[name];
  const config: MatchConfig = {
    ...base,
    energyFilter: values.energy !== 'off',
    podSize: {
      min: Number(values['pod-min'] ?? base.podSize.min),
      target: Number(values['pod-target'] ?? base.podSize.target),
      max: Number(values['pod-max'] ?? base.podSize.max),
    },
  };
  for (const size of sizes) {
    let matched = 0;
    let podCount = 0;
    let commonInterestSum = 0;
    let downgraded = 0;
    let mixedEnergy = 0;
    let ms = 0;
    const byPass = new Map(config.passes.map((p) => [p.name, 0]));
    const bySize = new Map<number, number>();
    const reasons = new Map<Reason, number>();

    for (let seed = 1; seed <= seedCount; seed++) {
      const entrants = generateEntrants(size, interests, createRng(seed), generateOptions);
      const start = performance.now();
      const { pods, unmatched } = match(entrants, config);
      ms += performance.now() - start;

      for (const pod of pods) {
        matched += pod.members.length;
        commonInterestSum += pod.commonInterests.length;
        const formedOnInterests =
          config.passes.find((p) => p.name === pod.pass)?.overlap.kind === 'interests';
        if (formedOnInterests && pod.commonInterests.length === 0) downgraded++;
        if (!energiesCompatible(pod.members)) mixedEnergy++;
        byPass.set(pod.pass, byPass.get(pod.pass)! + 1);
        bySize.set(pod.members.length, (bySize.get(pod.members.length) ?? 0) + 1);
      }
      podCount += pods.length;
      for (const u of unmatched) {
        const reason = diagnose(u, entrants, config);
        reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
      }
    }

    const total = size * seedCount;
    const unmatchedTotal = total - matched;
    const reasonText = [...reasons]
      .sort((a, b) => b[1] - a[1])
      .map(([r, n]) => `${r} ${pct(n, total)}`)
      .join(', ');

    const { min, target, max } = config.podSize;
    console.log(
      `\nusers=${size}  config=${name}  pod=${min}/${target}/${max}  energy=${values.energy}  nudge=${generateOptions.nudge}  spread=${generateOptions.spread}  (avg of ${seedCount} seeds)`,
    );
    console.log(`  matched:    ${pct(matched, total)}`);
    console.log(
      `  unmatched:  ${pct(unmatchedTotal, total)}${reasonText ? ` (${reasonText})` : ''}`,
    );
    console.log(
      `  pods/pass:  ${[...byPass].map(([p, n]) => `${p} ${(n / seedCount).toFixed(1)}`).join(' · ')}`,
    );
    console.log(
      `  pod sizes:  ${[...bySize]
        .sort((a, b) => a[0] - b[0])
        .map(([s, n]) => `${s}: ${pct(n, podCount)}`)
        .join(' · ')}`,
    );
    console.log(
      `  avg common interests per pod: ${(commonInterestSum / (podCount || 1)).toFixed(1)}`,
    );
    console.log(
      `  interest pods that lost their interest headline to fill: ${pct(downgraded, podCount || 1)}`,
    );
    console.log(`  pods mixing outgoing + warm-up: ${pct(mixedEnergy, podCount || 1)}`);
    console.log(`  matcher time: ${(ms / seedCount).toFixed(0)} ms per drop`);
  }
}
