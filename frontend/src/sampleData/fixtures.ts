import type { CatalogResponse, Podmate, ProfileResponse } from '@amity/validation';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const SELF_ID = id(1);

/** A short version of the real catalog, with the same slugs. */
export const CATALOG: CatalogResponse = {
  categories: [
    {
      slug: 'outdoors',
      name: 'Outdoors',
      emoji: '🌲',
      interests: [
        { slug: 'hiking', name: 'Hiking' },
        { slug: 'camping', name: 'Camping' },
        { slug: 'rock-climbing', name: 'Rock climbing' },
        { slug: 'kayaking', name: 'Kayaking' },
        { slug: 'skiing', name: 'Skiing' },
      ],
    },
    {
      slug: 'food-drink',
      name: 'Food & Drink',
      emoji: '☕',
      interests: [
        { slug: 'coffee', name: 'Coffee' },
        { slug: 'brunch', name: 'Brunch' },
        { slug: 'cooking', name: 'Cooking' },
        { slug: 'trying-new-restaurants', name: 'Trying new restaurants' },
        { slug: 'farmers-markets', name: 'Farmers markets' },
      ],
    },
    {
      slug: 'games',
      name: 'Games',
      emoji: '🎲',
      interests: [
        { slug: 'board-games', name: 'Board games' },
        { slug: 'video-games', name: 'Video games' },
        { slug: 'chess', name: 'Chess' },
        { slug: 'escape-rooms', name: 'Escape rooms' },
      ],
    },
    {
      slug: 'music',
      name: 'Music',
      emoji: '🎵',
      interests: [
        { slug: 'live-concerts', name: 'Live concerts' },
        { slug: 'hip-hop', name: 'Hip-hop' },
        { slug: 'k-pop', name: 'K-pop' },
        { slug: 'playing-an-instrument', name: 'Playing an instrument' },
      ],
    },
    {
      slug: 'going-out',
      name: 'Going Out',
      emoji: '🎉',
      interests: [
        { slug: 'trivia-nights', name: 'Trivia nights' },
        { slug: 'comedy-shows', name: 'Comedy shows' },
        { slug: 'karaoke', name: 'Karaoke' },
        { slug: 'museums', name: 'Museums' },
      ],
    },
  ],
  traits: [
    { slug: 'planner', name: 'Planner' },
    { slug: 'spontaneous', name: 'Spontaneous' },
    { slug: 'night-owl', name: 'Night owl' },
    { slug: 'early-bird', name: 'Early bird' },
    { slug: 'homebody', name: 'Homebody' },
    { slug: 'funny', name: 'Funny' },
    { slug: 'good-listener', name: 'Good listener' },
    { slug: 'creative', name: 'Creative' },
    { slug: 'chill', name: 'Chill' },
  ],
};

export const NEW_PROFILE: ProfileResponse = {
  id: SELF_ID,
  firstName: null,
  bio: null,
  avatar: null,
  birthdate: null,
  gender: null,
  genderSelfDescribed: null,
  interests: [],
  energy: null,
  traits: [],
  location: null,
  onboardingStep: 'photo',
  profileComplete: false,
};

export const FINISHED_PROFILE: ProfileResponse = {
  ...NEW_PROFILE,
  firstName: 'Sam',
  bio: 'Always up for a new trail.',
  birthdate: '1998-04-12',
  gender: 'nonbinary',
  interests: ['hiking', 'coffee', 'trivia-nights'],
  energy: 'in_between',
  traits: ['planner', 'funny'],
  location: { kind: 'neighborhood', neighborhood: 'ballard' },
  onboardingStep: null,
  profileComplete: true,
};

const podmate = (
  n: number,
  firstName: string,
  age: number,
  bio: string | null,
  interests: string[],
  traits: string[],
): Podmate => ({ id: id(n), firstName, avatar: null, age, bio, interests, traits });

export const MAYA = podmate(
  11,
  'Maya',
  27,
  'New here and collecting coffee shops.',
  ['brunch', 'live-concerts'],
  ['spontaneous', 'funny'],
);
export const THEO = podmate(
  12,
  'Theo',
  29,
  'Will explain board game rules if you let me.',
  ['board-games', 'cooking'],
  ['planner', 'good-listener'],
);
export const PRIYA = podmate(
  13,
  'Priya',
  26,
  null,
  ['rock-climbing', 'museums'],
  ['early-bird', 'creative'],
);
export const JORDAN = podmate(
  14,
  'Jordan',
  31,
  'Karaoke is a sport.',
  ['karaoke', 'hip-hop'],
  ['night-owl', 'chill'],
);

export const INTRO_PROMPT = "What's something you're excited about lately?";

export const INTROS: [Podmate, string][] = [
  [MAYA, "Finally trying every coffee shop on my list. I'm at 14 of 40!"],
  [THEO, 'I just got a new board game and need people to play it with.'],
  [PRIYA, 'I sent my first outdoor climb last weekend and I cannot stop talking about it.'],
];

/** The chat after everyone's intro, oldest first; null is the daily prompt. */
export const CHAT: [Podmate | 'self' | null, string][] = [
  [MAYA, 'Okay Theo, which game?'],
  [THEO, 'One about birds. It is much more intense than it sounds.'],
  ['self', "I'm in for the bird game."],
  [PRIYA, 'Same! Is Saturday good for people?'],
  [null, "What's on your calendar this weekend?"],
  [MAYA, 'Saturday morning works for me. Coffee first?'],
  [THEO, 'Coffee, then birds. Perfect.'],
];

export const REPLIES: [Podmate, string][] = [
  [MAYA, 'Love that!'],
  [THEO, 'Count me in.'],
  [PRIYA, 'Ha, same here.'],
];
