export const MIN_SEARCH = 2;
export const SEARCH_DEBOUNCE_MS = 300;

/**
 * Makes what someone typed safe to put into a database filter. Characters that have a meaning in the filter
 * language (commas, brackets, quotes, wildcards, backslashes) become spaces, and the result is trimmed and kept short.
 */
export function cleanSearch(input: string): string {
  return input.replace(/[,()%*\\"':;]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}
