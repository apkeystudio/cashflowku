export const MAX_LABEL_LENGTH = 40;

export function normalizeLabel(value?: string | null): string {
  return (value ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_LABEL_LENGTH)
    .trimEnd();
}
