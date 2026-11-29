const NBSP = "\u00A0";
const NARROW_NBSP = "\u202F";

/**
 * Keeps short Russian service words and numeric units from hanging at line ends.
 * Line selection itself remains CSS-owned through text-wrap: balance/pretty.
 */
export function typesetRussian(value: string) {
  return value
    .replace(/(\d)\s+(?=[%₽°])/gu, `$1${NARROW_NBSP}`)
    .replace(/(\d)\s+(?=(?:п\.\s*п\.|сек|мин|ч|дн)\b)/giu, `$1${NARROW_NBSP}`)
    .replace(
      /(^|[\s(«„])([А-ЯЁа-яё]{1,2}|без|для|его|её|над|она|они|под|при|про|это)\s+(?=[А-ЯЁа-яё0-9])/giu,
      (_match, prefix: string, word: string) => `${prefix}${word}${NBSP}`,
    );
}
