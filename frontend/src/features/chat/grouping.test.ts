import { describe, expect, it } from 'vitest';
import { groupMessages } from './grouping';
import type { ChatMessage } from './messageCache';

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 21, 12, minutes)).toISOString();

const msg = (
  id: number,
  senderId: string | null,
  minutes: number,
  kind: ChatMessage['kind'] = 'user',
) =>
  ({
    id,
    conversationId: 'c1',
    senderId,
    kind,
    body: '',
    clientId: null,
    createdAt: at(minutes),
  }) as ChatMessage;

const flags = (rows: ReturnType<typeof groupMessages>) =>
  rows.map(
    (r) =>
      `${r.message.id}${r.mine ? 'M' : ''}${r.startsGroup ? 'S' : ''}${r.endsGroup ? 'E' : ''}${r.showTime ? 'T' : ''}`,
  );

describe('groupMessages', () => {
  it('groups consecutive messages from one sender (newest first in, newest first out)', () => {
    // chronological: 1 a, 2 a, 3 me, 4 me, 5 a
    const rows = groupMessages(
      [msg(5, 'a', 4), msg(4, 'me', 3), msg(3, 'me', 2), msg(2, 'a', 1), msg(1, 'a', 0)],
      'me',
    );
    expect(flags(rows)).toEqual(['5SE', '4ME', '3MS', '2E', '1ST']);
  });

  it('splits a group after a long pause and shows a timestamp after a longer one', () => {
    const rows = groupMessages([msg(3, 'a', 60), msg(2, 'a', 10), msg(1, 'a', 0)], 'me');
    expect(flags(rows)).toEqual(['3SET', '2SE', '1SET']);
  });

  it('never groups system messages or marks them mine', () => {
    const rows = groupMessages([msg(3, 'me', 2), msg(2, null, 1, 'system'), msg(1, 'me', 0)], 'me');
    expect(flags(rows)).toEqual(['3MSE', '2SE', '1MSET']);
  });

  it('keeps an intro in its own group and marks my intro mine', () => {
    // chronological: 1 my intro, 2 me, 3 a's intro, 4 a
    const rows = groupMessages(
      [msg(4, 'a', 3), msg(3, 'a', 2, 'intro'), msg(2, 'me', 1), msg(1, 'me', 0, 'intro')],
      'me',
    );
    expect(flags(rows)).toEqual(['4SE', '3SE', '2MSE', '1MSET']);
  });

  it('never groups prompt messages or marks them mine', () => {
    const rows = groupMessages([msg(3, 'a', 2), msg(2, null, 1, 'prompt'), msg(1, 'a', 0)], 'me');
    expect(flags(rows)).toEqual(['3SE', '2SE', '1SET']);
  });

  it('marks nothing mine before the profile loads', () => {
    expect(groupMessages([msg(1, 'me', 0)], undefined)[0].mine).toBe(false);
  });
});
