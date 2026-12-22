import type { z } from 'zod';
import { refreshSessionSchema, requestOtpSchema, verifyOtpSchema } from './auth.schema.ts';
import type { SessionResponse } from './auth.schema.ts';
import { editProfileSchema, setAvatarSchema } from './user.schema.ts';
import type { ProfileResponse, UploadUrlResponse } from './user.schema.ts';
import {
  saveAboutSchema,
  saveInterestsSchema,
  saveLocationSchema,
  saveTraitsSchema,
} from './onboarding.schema.ts';
import type { CatalogResponse } from './onboarding.schema.ts';
import { sendMessageSchema } from './pods.schema.ts';
import type { HomeResponse, Message, MessagesPage } from './pods.schema.ts';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

declare const responseType: unique symbol;

export type Endpoint<Response = unknown> = {
  method: HttpMethod;
  path: `/${string}`;
  body?: z.ZodType;
  protected: boolean;
  readonly [responseType]?: Response;
};

const endpoint =
  <Response = void>() =>
  <const E extends Omit<Endpoint, typeof responseType>>(definition: E) =>
    definition as E & Endpoint<Response>;

export type ResponseOf<E> = E extends Endpoint<infer Response> ? Response : never;

export type BodyOf<E> = E extends { body: infer Schema extends z.ZodType }
  ? z.input<Schema>
  : undefined;

export type ParsedBodyOf<E> = E extends { body: infer Schema extends z.ZodType }
  ? z.output<Schema>
  : undefined;

type PathParamNames<Path extends string> = Path extends `${string}:${infer Name}/${infer Rest}`
  ? Name | PathParamNames<`/${Rest}`>
  : Path extends `${string}:${infer Name}`
    ? Name
    : never;

export type PathParams<E extends Endpoint> = Record<PathParamNames<E['path']>, string | number>;

/**
 * Fills in an endpoint's `:params` (and an optional query string) for one request:
 * `call(withPath(api.conversations.listMessages, { conversationId }, { before }))`.
 */
export function withPath<E extends Endpoint>(
  endpoint: E,
  params: PathParams<E>,
  query: Record<string, string | number | undefined> = {},
): E {
  const path = endpoint.path.replace(/:(\w+)/g, (_, name: string) => {
    const value = (params as Record<string, string | number | undefined>)[name];
    if (value === undefined) throw new Error(`Missing path param ${name} for ${endpoint.path}`);
    return encodeURIComponent(String(value));
  });
  const search = new URLSearchParams(
    Object.entries(query).flatMap(([key, value]) =>
      value === undefined ? [] : [[key, String(value)] as [string, string]],
    ),
  ).toString();

  return { ...endpoint, path: (search ? `${path}?${search}` : path) as E['path'] };
}

export const API_PREFIX = '/api';

export const api = {
  auth: {
    requestOtp: endpoint()({
      method: 'POST',
      path: '/auth/otp',
      body: requestOtpSchema,
      protected: false,
    }),
    verifyOtp: endpoint<SessionResponse>()({
      method: 'POST',
      path: '/auth/verify',
      body: verifyOtpSchema,
      protected: false,
    }),
    refreshSession: endpoint<SessionResponse>()({
      method: 'POST',
      path: '/auth/refresh',
      body: refreshSessionSchema,
      protected: false,
    }),
    logOut: endpoint()({
      method: 'POST',
      path: '/auth/logout',
      protected: true,
    }),
  },
  me: {
    getProfile: endpoint<ProfileResponse>()({
      method: 'GET',
      path: '/me/profile',
      protected: true,
    }),
    editProfile: endpoint<ProfileResponse>()({
      method: 'PATCH',
      path: '/me/profile',
      body: editProfileSchema,
      protected: true,
    }),
    getAvatarUploadUrl: endpoint<UploadUrlResponse>()({
      method: 'GET',
      path: '/me/avatar/upload-url',
      protected: true,
    }),
    setAvatar: endpoint<ProfileResponse>()({
      method: 'PUT',
      path: '/me/avatar',
      body: setAvatarSchema,
      protected: true,
    }),
    saveAbout: endpoint<ProfileResponse>()({
      method: 'PUT',
      path: '/me/about',
      body: saveAboutSchema,
      protected: true,
    }),
    saveInterests: endpoint<ProfileResponse>()({
      method: 'PUT',
      path: '/me/interests',
      body: saveInterestsSchema,
      protected: true,
    }),
    saveTraits: endpoint<ProfileResponse>()({
      method: 'PUT',
      path: '/me/traits',
      body: saveTraitsSchema,
      protected: true,
    }),
    /** The last onboarding step: completes the profile. */
    saveLocation: endpoint<ProfileResponse>()({
      method: 'PUT',
      path: '/me/location',
      body: saveLocationSchema,
      protected: true,
    }),
    /** The current pod, the next drop and whether the last drop placed the caller. */
    getHome: endpoint<HomeResponse>()({
      method: 'GET',
      path: '/me/home',
      protected: true,
    }),
  },
  conversations: {
    /** Query: `before` (a message id) for older pages. Members only; others get 404. */
    listMessages: endpoint<MessagesPage>()({
      method: 'GET',
      path: '/conversations/:conversationId/messages',
      protected: true,
    }),
    /** Idempotent per clientId: a retry returns the message already saved. */
    sendMessage: endpoint<Message>()({
      method: 'POST',
      path: '/conversations/:conversationId/messages',
      body: sendMessageSchema,
      protected: true,
    }),
  },
  catalog: {
    get: endpoint<CatalogResponse>()({
      method: 'GET',
      path: '/catalog',
      protected: true,
    }),
  },
} as const;
