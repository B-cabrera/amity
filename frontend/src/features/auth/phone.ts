const US_NUMBER_DIGITS = 10;

/** Formats a US number as it is typed, e.g. "(202) 555-0123". */
export function formatUsPhoneInput(text: string) {
  const digits = text.replace(/\D/g, '').replace(/^1/, '');

  // never drop what was typed or pasted: a number that isn't US-shaped is left for validation to reject
  const hasForeignCountryCode = /^\+(?!\s*1)/.test(text.trim());
  if (hasForeignCountryCode || digits.length > US_NUMBER_DIGITS) return text;

  const areaCode = digits.slice(0, 3);
  const exchange = digits.slice(3, 6);
  const line = digits.slice(6);

  // separators only appear before a digit, so backspace always has a digit to remove
  if (!areaCode) return '';
  if (!exchange) return `(${areaCode}`;
  if (!line) return `(${areaCode}) ${exchange}`;
  return `(${areaCode}) ${exchange}-${line}`;
}
