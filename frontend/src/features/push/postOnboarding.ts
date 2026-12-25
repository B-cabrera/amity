// set when this launch finishes onboarding, so Home first asks about notifications
let justOnboarded = false;

export const markJustOnboarded = () => {
  justOnboarded = true;
};

export const wasJustOnboarded = () => justOnboarded;

export const clearJustOnboarded = () => {
  justOnboarded = false;
};
