/** What a new pod's members answer before the chat unlocks. */
export type IntroPromptInput = {
  /** 1-based matcher pass that formed the pod. */
  pass: number;
  /** Slugs of interests every member picked. */
  commonInterests: string[];
};

const GENERIC_INTRO = "What's something you're excited about lately?";

/** Generic for now; interest- and category-based prompts replace this. */
export function introPromptFor(_pod: IntroPromptInput): string {
  return GENERIC_INTRO;
}
