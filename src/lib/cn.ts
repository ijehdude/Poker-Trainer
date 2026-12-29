/** Join class names, skipping anything falsy. */
export const cn = (...parts: (string | number | false | null | undefined)[]): string =>
  parts.filter(Boolean).join(' ');
