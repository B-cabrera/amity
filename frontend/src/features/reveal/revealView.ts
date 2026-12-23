import type {
  ConnectionGroup,
  HomeResponse,
  LinkupAnswer,
  Podmate,
  Reveal,
} from '@amity/validation';

import { ApiError } from '@/api/ApiError';
import { formatDropWeekday } from '@/features/home/countdown';

/** "Sam", "Sam and Ana", "Sam, Ana and Ben". */
export function joinNames(names: string[]) {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** "You and Ana connected!" */
export const connectionTitle = (person: Pick<Podmate, 'firstName'>) =>
  `You and ${person.firstName} connected!`;

/** Members of a group other than the caller, in the order given. */
export const groupOthers = (group: ConnectionGroup, selfId: string) =>
  group.members.filter((member) => member.id !== selfId);

/** "You, Sam and Ana are a group" (the caller first, whatever order the server listed them in). */
export function groupTitle(group: ConnectionGroup, selfId: string) {
  const names = ['You', ...groupOthers(group, selfId).map((member) => member.firstName)];
  return `${joinNames(names)} are a group`;
}

/** The check-in comes first for members who can answer it and haven't. */
export const revealStep = (reveal: Reveal): 'checkin' | 'reveal' =>
  reveal.canCheckIn && reveal.checkinAnswer === null ? 'checkin' : 'reveal';

export const hasConnections = (reveal: Reveal) =>
  reveal.connections.length > 0 || reveal.groups.length > 0;

/** "No connections this time. You're in for Thursday's drop." */
export function noConnectionsCopy(nextDropAt: string | undefined) {
  const drop = nextDropAt ? `${formatDropWeekday(nextDropAt)}'s drop` : 'the next drop';
  return { title: 'No connections this time.', body: `You're in for ${drop}.` };
}

export const CHECKIN_OPTIONS: { answer: LinkupAnswer; label: string }[] = [
  { answer: 'yes', label: 'Yes' },
  { answer: 'planning', label: 'Planning to' },
  { answer: 'no', label: 'No' },
];

/** The check-in answer a reveal or ended pod carries, as saved. */
export const withCheckinAnswer = <T extends { checkinAnswer: LinkupAnswer | null }>(
  value: T,
  answer: LinkupAnswer,
): T => ({ ...value, checkinAnswer: answer });

/** Home with the ended pod's check-in answer filled in (only if it is that pod). */
export function homeWithCheckin(
  home: HomeResponse | undefined,
  podId: string,
  answer: LinkupAnswer,
): HomeResponse | undefined {
  if (!home?.lastPod || home.lastPod.id !== podId) return home;
  return { ...home, lastPod: withCheckinAnswer(home.lastPod, answer) };
}

export type RevealQueryState = 'loading' | 'ready' | 'unavailable' | 'error';

/** The reveal's 404 means "not available (yet, or to you)", which is not a failure to retry blindly. */
export function revealQueryState(query: {
  data: Reveal | undefined;
  isError: boolean;
  error: unknown;
}): RevealQueryState {
  if (query.data) return 'ready';
  if (!query.isError) return 'loading';
  return query.error instanceof ApiError && query.error.status === 404 ? 'unavailable' : 'error';
}
