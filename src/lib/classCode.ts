/** Class codes are 8 characters from an alphabet without look-alikes, shown as XXXX-XXXX. */
export const normalizeCode = (input: string): string => input.toUpperCase().replace(/[^A-Z0-9]/g, '');

export const isPlausibleCode = (input: string): boolean => /^[A-HJ-NP-Z2-9]{8}$/.test(normalizeCode(input));

export const prettyCode = (code: string): string => (code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code);
