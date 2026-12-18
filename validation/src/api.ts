import type { z } from 'zod';
import { refreshSessionSchema, requestOtpSchema, verifyOtpSchema } from './auth.schema.ts';
import type { SessionResponse } from './auth.schema.ts';
import { completeProfileSchema, editProfileSchema, setAvatarSchema } from './user.schema.ts';
import type { ProfileResponse, UploadUrlResponse } from './user.schema.ts';
import {
  saveAboutSchema,
  saveInterestsSchema,
  saveLocationSchema,
  saveTraitsSchema,
} from './onboarding.schema.ts';
import type { CatalogResponse } from './onboarding.schema.ts';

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
    completeProfile: endpoint<ProfileResponse>()({
      method: 'PUT',
      path: '/me/profile',
      body: completeProfileSchema,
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
  },
  catalog: {
    get: endpoint<CatalogResponse>()({
      method: 'GET',
      path: '/catalog',
      protected: true,
    }),
  },
} as const;
