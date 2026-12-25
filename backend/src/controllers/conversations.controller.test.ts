import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import {
  ErrorCode,
  type ConversationsResponse,
  type Message,
  type MessagesPage,
} from '@amity/validation';
import { createApp } from '../app.ts';
import * as conversationsRepo from '../repos/conversations.repo.ts';
import * as messagesRepo from '../repos/messages.repo.ts';
import { AmityError } from '../util/AmityError.ts';
import { signedInAs } from '../../test/fakes.ts';

vi.mock('../db/supabase.ts');
vi.mock('../repos/conversations.repo.ts');
vi.mock('../repos/messages.repo.ts');

const app = createApp();
const conversationId = '6f1c2d3e-0000-4000-8000-000000000001';
const clientId = '0b9d5a3e-8f3c-4b5e-9a39-0f1f2f3f4f5f';
const callerAuth = { user: { id: 'caller' }, accessToken: 'token-abc' };

const get = (path: string) => request(app).get(path).set('Authorization', 'Bearer token-abc');
const post = (path: string, body: object) =>
  request(app).post(path).set('Authorization', 'Bearer token-abc').send(body);

const messagesPath = (id = conversationId) => `/api/conversations/${id}/messages`;
const notAMember = () => new AmityError(404, 'Conversation not found.');
const introRequired = () =>
  new AmityError(403, 'Post your intro to join the chat.', ErrorCode.IntroRequired);
const saved: Message = {
  id: 8,
  conversationId,
  senderId: 'caller',
  kind: 'user',
  body: 'hi',
  clientId,
  createdAt: '2026-12-21T12:00:08.000Z',
};

describe('GET /api/conversations', () => {
  it('returns the caller’s chats', async () => {
    const chats: ConversationsResponse = {
      conversations: [
        {
          id: conversationId,
          kind: 'direct',
          members: [],
          lastMessage: saved,
          createdAt: '2026-12-21T02:00:00.000Z',
        },
      ],
    };
    signedInAs('caller');
    vi.mocked(conversationsRepo.listConversations).mockResolvedValue(chats);

    const res = await get('/api/conversations');

    expect(res.status).toBe(200);
    expect(res.body).toEqual(chats);
    expect(conversationsRepo.listConversations).toHaveBeenCalledWith(callerAuth);
  });

  it('answers 401 without a session', async () => {
    expect((await request(app).get('/api/conversations')).status).toBe(401);
  });
});

describe('GET /api/conversations/:conversationId/messages', () => {
  const page: MessagesPage = { messages: [saved], nextBefore: 8 };

  it('returns the first page for the caller', async () => {
    signedInAs('caller');
    vi.mocked(messagesRepo.listMessages).mockResolvedValue(page);

    const res = await get(messagesPath());

    expect(res.status).toBe(200);
    expect(res.body).toEqual(page);
    expect(messagesRepo.listMessages).toHaveBeenCalledWith(callerAuth, conversationId, undefined);
  });

  it('passes `before` along as a number', async () => {
    signedInAs('caller');
    vi.mocked(messagesRepo.listMessages).mockResolvedValue(page);

    const res = await get(`${messagesPath()}?before=120`);

    expect(res.status).toBe(200);
    expect(messagesRepo.listMessages).toHaveBeenCalledWith(callerAuth, conversationId, 120);
  });

  it.each([
    ['text', 'abc'],
    ['empty', ''],
    ['zero', '0'],
    ['negative', '-4'],
    ['a fraction', '1.5'],
    ['too large for a message id', '1e30'],
    ['repeated', '1&before=2'],
  ])('rejects a `before` that is %s', async (_name, before) => {
    signedInAs('caller');

    const res = await get(`${messagesPath()}?before=${before}`);

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('before must be a message id.');
    expect(messagesRepo.listMessages).not.toHaveBeenCalled();
  });

  it('answers 404 for an id that is not a UUID, without asking the database', async () => {
    signedInAs('caller');

    const res = await get(messagesPath('not-a-uuid'));

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: 'Conversation not found.' });
    expect(messagesRepo.listMessages).not.toHaveBeenCalled();
  });

  it('answers 404 when the caller is not in the conversation', async () => {
    signedInAs('caller');
    vi.mocked(messagesRepo.listMessages).mockRejectedValue(notAMember());

    const res = await get(messagesPath());

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: 'Conversation not found.' });
  });

  it('answers 403 with the intro_required code while the caller has not posted their intro', async () => {
    signedInAs('caller');
    vi.mocked(messagesRepo.listMessages).mockRejectedValue(introRequired());

    const res = await get(messagesPath());

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      message: 'Post your intro to join the chat.',
      code: 'intro_required',
    });
  });

  it('needs a signed-in caller', async () => {
    const res = await request(app).get(messagesPath());

    expect(res.status).toBe(401);
    expect(messagesRepo.listMessages).not.toHaveBeenCalled();
  });
});

describe('POST /api/conversations/:conversationId/messages', () => {
  it('answers 201 with the saved message', async () => {
    signedInAs('caller');
    vi.mocked(messagesRepo.sendMessage).mockResolvedValue({ message: saved, created: true });

    const res = await post(messagesPath(), { body: '  hi ', clientId });

    expect(res.status).toBe(201);
    expect(res.body).toEqual(saved);
    expect(messagesRepo.sendMessage).toHaveBeenCalledWith(callerAuth, conversationId, {
      body: 'hi',
      clientId,
    });
  });

  it('answers 200 with the existing message when the send is a retry', async () => {
    signedInAs('caller');
    vi.mocked(messagesRepo.sendMessage).mockResolvedValue({ message: saved, created: false });

    const res = await post(messagesPath(), { body: 'hi', clientId });

    expect(res.status).toBe(200);
    expect(res.body).toEqual(saved);
  });

  it('answers 403 with the intro_required code while the caller has not posted their intro', async () => {
    signedInAs('caller');
    vi.mocked(messagesRepo.sendMessage).mockRejectedValue(introRequired());

    const res = await post(messagesPath(), { body: 'hi', clientId });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('intro_required');
  });

  it('answers 409 once the pod has ended', async () => {
    signedInAs('caller');
    vi.mocked(messagesRepo.sendMessage).mockRejectedValue(
      new AmityError(409, 'This pod has ended.'),
    );

    const res = await post(messagesPath(), { body: 'hi', clientId });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ message: 'This pod has ended.' });
  });

  it('ignores a sender or kind in the body', async () => {
    signedInAs('caller');
    vi.mocked(messagesRepo.sendMessage).mockResolvedValue({ message: saved, created: true });

    await post(messagesPath(), { body: 'hi', clientId, userId: 'victim', kind: 'system' });

    expect(messagesRepo.sendMessage).toHaveBeenCalledWith(callerAuth, conversationId, {
      body: 'hi',
      clientId,
    });
  });

  it.each([
    ['a blank body', { body: '   ', clientId }],
    ['a missing body', { clientId }],
    ['a body over the limit', { body: 'x'.repeat(1001), clientId }],
    ['a clientId that is not a UUID', { body: 'hi', clientId: 'nope' }],
    ['a missing clientId', { body: 'hi' }],
  ])('rejects %s with 400 before reaching the repo', async (_name, body) => {
    signedInAs('caller');

    const res = await post(messagesPath(), body);

    expect(res.status).toBe(400);
    expect(messagesRepo.sendMessage).not.toHaveBeenCalled();
  });

  it('answers 404 for an id that is not a UUID', async () => {
    signedInAs('caller');

    const res = await post(messagesPath('not-a-uuid'), { body: 'hi', clientId });

    expect(res.status).toBe(404);
    expect(messagesRepo.sendMessage).not.toHaveBeenCalled();
  });

  it('answers 404 when the caller is not a member', async () => {
    signedInAs('caller');
    vi.mocked(messagesRepo.sendMessage).mockRejectedValue(notAMember());

    const res = await post(messagesPath(), { body: 'hi', clientId });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: 'Conversation not found.' });
  });
});
