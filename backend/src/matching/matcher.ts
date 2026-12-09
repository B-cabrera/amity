import type { Entrant, MatchConfig, MatchResult, Pass, Pod } from './types.ts';

export function maxAgeGap(youngestAge: number, config: MatchConfig): number {
  let gap = config.ageGaps[0].maxGap;
  for (const rule of config.ageGaps) {
    if (youngestAge >= rule.minYoungestAge) gap = rule.maxGap;
  }
  return gap;
}

export function distanceKm(a: Entrant, b: Entrant): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function isExcluded(a: Entrant, b: Entrant): boolean {
  return a.excluded.has(b.id) || b.excluded.has(a.id);
}

export function gendersCompatible(a: Entrant, b: Entrant): boolean {
  return a.openTo.has(b.gender) && b.openTo.has(a.gender);
}

export function agesCompatible(ages: number[], config: MatchConfig): boolean {
  const youngest = Math.min(...ages);
  return Math.max(...ages) - youngest <= maxAgeGap(youngest, config);
}

/** Filters that depend only on the two people, not on the rest of the pod. */
export function pairAllowed(a: Entrant, b: Entrant, config: MatchConfig): boolean {
  return (
    !isExcluded(a, b) &&
    gendersCompatible(a, b) &&
    agesCompatible([a.age, b.age], config) &&
    distanceKm(a, b) <= config.maxDistanceKm
  );
}

function intersect<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): Set<T> {
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  return new Set([...small].filter((x) => large.has(x)));
}

export function pairScore(a: Entrant, b: Entrant, config: MatchConfig): number {
  const { perInterest, perCategory, categoryCap, perTrait } = config.score;
  return (
    perInterest * intersect(a.interests, b.interests).size +
    perCategory * Math.min(categoryCap, intersect(a.categories, b.categories).size) +
    perTrait * intersect(a.traits, b.traits).size
  );
}

/** Like with like: "outgoing" and "warm_up" never share a pod; "in_between" goes with either. */
export function energiesCompatible(members: Entrant[]): boolean {
  return !(
    members.some((m) => m.energy === 'outgoing') && members.some((m) => m.energy === 'warm_up')
  );
}

/** Zero or at least two men, and zero or at least two women. Nonbinary members are exempt. */
export function isBalanced(members: Entrant[]): boolean {
  const men = members.filter((m) => m.gender === 'man').length;
  const women = members.filter((m) => m.gender === 'woman').length;
  return men !== 1 && women !== 1;
}

function slotsNeededToBalance(members: Entrant[]): number {
  const men = members.filter((m) => m.gender === 'man').length;
  const women = members.filter((m) => m.gender === 'woman').length;
  return (men === 1 ? 1 : 0) + (women === 1 ? 1 : 0);
}

class PodBuilder {
  members: Entrant[];
  commonInterests: Set<string>;
  commonCategories: Set<string>;

  constructor(
    seed: Entrant,
    private pass: Pass,
    private config: MatchConfig,
    private allowed: (a: Entrant, b: Entrant) => boolean,
  ) {
    this.members = [seed];
    this.commonInterests = new Set(seed.interests);
    this.commonCategories = new Set(seed.categories);
  }

  fits(c: Entrant): boolean {
    if (this.members.includes(c)) return false;
    if (!this.members.every((m) => this.allowed(m, c))) return false;
    if (!agesCompatible([...this.members.map((m) => m.age), c.age], this.config)) return false;

    const { overlap } = this.pass;
    if (
      (overlap.kind === 'interests' &&
        intersect(this.commonInterests, c.interests).size < overlap.min) ||
      (overlap.kind === 'category' && intersect(this.commonCategories, c.categories).size === 0)
    ) {
      return false;
    }

    const next = [...this.members, c];
    if (this.config.energyFilter && overlap.kind !== 'none' && !energiesCompatible(next)) {
      return false;
    }
    return slotsNeededToBalance(next) <= this.config.podSize.max - next.length;
  }

  add(c: Entrant): void {
    this.members.push(c);
    this.commonInterests = intersect(this.commonInterests, c.interests);
    this.commonCategories = intersect(this.commonCategories, c.categories);
  }

  wantsMore(): boolean {
    const { target, max } = this.config.podSize;
    if (this.members.length >= max) return false;
    return this.members.length < target || !isBalanced(this.members);
  }

  /** If one man or one woman is left alone, drop them (never the seed) when the pod stays viable. */
  repairBalance(): void {
    for (const gender of ['man', 'woman'] as const) {
      const ofGender = this.members.filter((m) => m.gender === gender);
      if (ofGender.length === 1 && ofGender[0] !== this.members[0]) {
        this.members = this.members.filter((m) => m !== ofGender[0]);
      }
    }
    this.commonInterests = this.members.reduce<Set<string>>(
      (acc, m) => intersect(acc, m.interests),
      new Set(this.members[0].interests),
    );
    this.commonCategories = this.members.reduce<Set<string>>(
      (acc, m) => intersect(acc, m.categories),
      new Set(this.members[0].categories),
    );
  }

  isViable(): boolean {
    return this.members.length >= this.config.podSize.min && isBalanced(this.members);
  }
}

/**
 * In overlap passes, candidates must share at least one key (interest or category) with
 * the seed, so an inverted index avoids scanning the whole pool per seed.
 */
function overlapKeys(e: Entrant, pass: Pass): ReadonlySet<string> {
  return pass.overlap.kind === 'category' ? e.categories : e.interests;
}

function buildIndex(pool: Iterable<Entrant>, pass: Pass): Map<string, Entrant[]> {
  const index = new Map<string, Entrant[]>();
  for (const e of pool) {
    for (const key of overlapKeys(e, pass)) {
      const list = index.get(key);
      if (list) list.push(e);
      else index.set(key, [e]);
    }
  }
  return index;
}

function commonOf(members: Entrant[], key: 'interests' | 'categories' | 'traits'): string[] {
  return [
    ...members.reduce<Set<string>>((acc, m) => intersect(acc, m[key]), new Set(members[0][key])),
  ];
}

/**
 * Leftovers join existing pods with room, alone or as a same-gender pair so a pod never
 * ends up with a lone man or woman. A pod keeps its pass; its common sets can shrink, so
 * pods whose headline survives the join are preferred over higher-scoring ones.
 */
function fillPods(
  pods: Pod[],
  pool: Set<Entrant>,
  config: MatchConfig,
  allowed: (a: Entrant, b: Entrant) => boolean,
): void {
  const fits = (pod: Pod, joiners: Entrant[]): boolean => {
    const members = [...pod.members, ...joiners];
    return (
      members.length <= config.podSize.max &&
      joiners.every((j) => members.every((m) => m === j || allowed(m, j))) &&
      agesCompatible(
        members.map((m) => m.age),
        config,
      ) &&
      isBalanced(members)
    );
  };
  const score = (pod: Pod, joiners: Entrant[]): number =>
    joiners.reduce(
      (sum, j) => sum + pod.members.reduce((s, m) => s + pairScore(m, j, config), 0),
      0,
    );
  const keepsHeadline = (pod: Pod, joiners: Entrant[]): boolean => {
    if (pod.commonInterests.length > 0) {
      return pod.commonInterests.some((i) => joiners.every((j) => j.interests.has(i)));
    }
    if (pod.commonCategories.length > 0) {
      return pod.commonCategories.some((c) => joiners.every((j) => j.categories.has(c)));
    }
    return true;
  };

  for (const user of [...pool].sort((a, b) => b.priority - a.priority)) {
    if (!pool.has(user)) continue;

    let best: { pod: Pod; joiners: Entrant[]; keeps: boolean; score: number } | undefined;
    const consider = (pod: Pod, joiners: Entrant[]) => {
      if (!fits(pod, joiners)) return;
      const keeps = keepsHeadline(pod, joiners);
      const s = score(pod, joiners);
      if (!best || (keeps && !best.keeps) || (keeps === best.keeps && s > best.score)) {
        best = { pod, joiners, keeps, score: s };
      }
    };

    for (const pod of pods) consider(pod, [user]);
    if (!best) {
      for (const partner of pool) {
        if (partner === user || partner.gender !== user.gender) continue;
        for (const pod of pods) consider(pod, [user, partner]);
      }
    }
    if (!best) continue;

    const { pod, joiners } = best;
    pod.members.push(...joiners);
    pod.commonInterests = commonOf(pod.members, 'interests');
    pod.commonCategories = commonOf(pod.members, 'categories');
    pod.commonTraits = commonOf(pod.members, 'traits');
    for (const j of joiners) pool.delete(j);
  }
}

export function match(entrants: Entrant[], config: MatchConfig): MatchResult {
  const pool = new Set(entrants);
  const pods: Pod[] = [];

  const pairCache = new Map<Entrant, Map<Entrant, boolean>>();
  const allowed = (a: Entrant, b: Entrant): boolean => {
    let row = pairCache.get(a);
    if (!row) pairCache.set(a, (row = new Map()));
    let result = row.get(b);
    if (result === undefined) {
      result = pairAllowed(a, b, config);
      row.set(b, result);
    }
    return result;
  };

  for (const pass of config.passes) {
    const index = pass.overlap.kind === 'none' ? undefined : buildIndex(pool, pass);
    // Stable sort: ties keep input order.
    const seeds = [...pool].sort((a, b) => b.priority - a.priority);

    for (const seed of seeds) {
      if (!pool.has(seed)) continue;

      const candidates = new Set<Entrant>();
      if (!index) {
        for (const c of pool) if (c !== seed) candidates.add(c);
      } else {
        for (const key of overlapKeys(seed, pass)) {
          for (const c of index.get(key) ?? []) {
            if (c !== seed && pool.has(c)) candidates.add(c);
          }
        }
      }

      const builder = new PodBuilder(seed, pass, config, allowed);
      while (builder.wantsMore()) {
        let best: Entrant | undefined;
        let bestScore = -Infinity;
        for (const c of candidates) {
          if (!builder.fits(c)) continue;
          const score = builder.members.reduce((sum, m) => sum + pairScore(m, c, config), 0);
          if (score > bestScore) {
            best = c;
            bestScore = score;
          }
        }
        if (!best) break;
        builder.add(best);
      }

      if (!isBalanced(builder.members)) builder.repairBalance();
      if (!builder.isViable()) continue;

      for (const m of builder.members) pool.delete(m);
      pods.push({
        members: builder.members,
        pass: pass.name,
        commonInterests: [...builder.commonInterests],
        commonCategories: [...builder.commonCategories],
        commonTraits: commonOf(builder.members, 'traits'),
      });
    }
  }

  if (config.fillPods) fillPods(pods, pool, config, allowed);

  return { pods, unmatched: [...pool] };
}
