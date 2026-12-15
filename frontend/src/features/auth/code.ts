export const CODE_LENGTH = 6;

/** Keeps the digits of typed, pasted or autofilled text, e.g. "123 456". */
export const sanitizeCode = (text: string) => text.replace(/\D/g, '').slice(0, CODE_LENGTH);
