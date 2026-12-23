let openConversationId: string | null = null;

/** The chat on screen, so a push for it doesn't show a banner on top of it. */
export const getOpenConversation = () => openConversationId;

/** Marks a chat as on screen; the returned function clears it if it's still the one open. */
export function setOpenConversation(conversationId: string) {
  openConversationId = conversationId;
  return () => {
    if (openConversationId === conversationId) openConversationId = null;
  };
}
