/** The group a user is matched as. Self-describers pick one of these too. */
export const GENDERS = ['woman', 'man', 'nonbinary'] as const;
export type Gender = (typeof GENDERS)[number];

/** Never shown to other users; only used to keep pods' energy compatible. */
export const ENERGY_LEVELS = ['outgoing', 'in_between', 'warm_up'] as const;
export type EnergyLevel = (typeof ENERGY_LEVELS)[number];
