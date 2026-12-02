import { LOGO_BRANDS, looksLikeModel, matchBrandEx } from './brands';
import { classifyLocal, localMlSupported } from './ml';
import { readText, type OcrLine } from './ocr';

export type Suggestion = {
  name: string;
  tags: string[];
  /** Text read from a label or the product itself, if any. */
  labelText?: string;
};

export type SuggestContext = { parentName?: string; kind?: string };

export class SuggestUnavailable extends Error {}

const MIN_LINE_CONFIDENCE = 60;

/** ACTION -> Action, but keep short codes (HD, A7) and anything with digits as printed. */
const tidyWord = (w: string) => (/^[A-Z]{5,}$/.test(w) ? w.charAt(0) + w.slice(1).toLowerCase() : w);

/** Combine what the picture looks like (category) with what is printed on it (OCR) into one name. */
export function composeName(category: string | null, lines: OcrLine[]): { name: string; tags: string[]; labelText?: string } | null {
  const good = lines.filter((l) => l.confidence >= MIN_LINE_CONFIDENCE);
  // 1. A known brand on the product (a big logo often reads with low confidence, so be lenient here),
  //    plus the model words next to it: on the same line, or on the line below.
  for (let li = 0; li < lines.length; li++) {
    const l = lines[li];
    const words = l.text.split(/\s+/);
    for (let i = 0; i < words.length; i++) {
      const m = matchBrandEx(words[i]) ?? (i + 1 < words.length ? matchBrandEx(words[i] + words[i + 1]) : null);
      if (!m) continue;
      const brand = m.brand;
      // Trust grows with how clearly the text was read. A faint read only counts for big, distinctive logos;
      // a forgiven letter needs a clear read; very short names (LG, HP, 3M) are too easy to hit by accident.
      const clear = l.confidence >= (m.exact ? 60 : 80);
      const faintLogo = m.exact && LOGO_BRANDS.has(brand) && l.confidence >= 5 && words.length <= 3;
      if (!(clear || faintLogo) || (brand.length < 3 && l.confidence < 70)) continue;
      let rest = words.slice(i + 1).filter(looksLikeModel);
      const next = lines[li + 1];
      if (!rest.length && next && next.confidence >= MIN_LINE_CONFIDENCE) rest = next.text.split(/\s+/).filter(looksLikeModel);
      const model = rest.slice(0, 4).map((w) => tidyWord(w.replace(/[^A-Za-z0-9-]/g, ''))).join(' ');
      const name = [brand, model].filter(Boolean).join(' ') + (!model && category ? ` ${category}` : '');
      return { name, tags: [brand.toLowerCase()], labelText: l.text };
    }
  }
  // 2. No brand: the category model's guess.
  if (category) return { name: category, tags: [category.toLowerCase()] };
  // 3. Nothing recognisable as an object: a clearly printed or handwritten label, if one dominates.
  const label = good.filter((l) => l.confidence >= 75 && /[A-Za-z]{3,}/.test(l.text) && l.text.length <= 32).sort((a, b) => b.confidence - a.confidence)[0];
  if (label) {
    const name = label.text.replace(/[^\p{L}\p{N} '&+.-]/gu, '').trim();
    if (name.length >= 3) return { name: name.charAt(0).toUpperCase() + name.slice(1), tags: [], labelText: label.text };
  }
  return null;
}

/** Name a photo with no account, key or upload: everything runs on the device. */
export async function suggestName(imageUri: string, _ctx: SuggestContext = {}): Promise<Suggestion> {
  if (!localMlSupported) throw new SuggestUnavailable('Automatic names are not available on this device yet. Type a name instead.');
  const [cat, text] = await Promise.allSettled([classifyLocal(imageUri), readText(imageUri)]);
  const category = cat.status === 'fulfilled' ? (cat.value?.name ?? null) : null;
  const lines = text.status === 'fulfilled' ? text.value : [];
  const result = composeName(category, lines);
  if (!result) throw new SuggestUnavailable('Not sure what this is. Type a name instead.');
  return result;
}
