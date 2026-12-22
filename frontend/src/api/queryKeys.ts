export const queryKeys = {
  me: {
    all: ['me'],
    profile: ['me', 'profile'],
    home: ['me', 'home'],
  },
  catalog: ['catalog'],
  messages: (conversationId: string) => ['conversations', conversationId, 'messages'] as const,
} as const;
