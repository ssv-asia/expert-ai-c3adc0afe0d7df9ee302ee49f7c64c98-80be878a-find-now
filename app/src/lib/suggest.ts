import { classifyLocal, localMlSupported } from './ml';
import { makeBase64Thumb } from './photos';
import { getApiKey, getLocalAi } from './settings';

export type Suggestion = {
  name: string;
  tags: string[];
  /** Text read from a handwritten/printed label, if any. */
  labelText?: string;
};

export type SuggestContext = { parentName?: string; kind?: string };

// Fast, inexpensive vision-capable model. Change here to trade speed for quality.
const MODEL = 'claude-haiku-5-5';
const TIMEOUT_MS = 12000;

export class SuggestUnavailable extends Error {}

/**
 * Suggest a name and tags for a photo, and read any handwritten label.
 *
 * V1 (local testing) calls the API directly from the device with a key the user
 * enters in Settings (stored in the Keychain). Before a public release this MUST move
 * behind our own backend function so no key ships to devices. The signature stays the same.
 */
export async function suggestName(imageUri: string, ctx: SuggestContext = {}): Promise<Suggestion> {
  const key = await getApiKey();
  if (!key) {
    // No key: use the free on-device model (web) if the user has switched it on.
    if (localMlSupported && (await getLocalAi())) {
      const hit = await classifyLocal(imageUri);
      if (!hit) throw new SuggestUnavailable('Not sure what this is. Type a name instead.');
      return { name: hit.name, tags: [] };
    }
    throw new SuggestUnavailable(
      localMlSupported
        ? 'Turn on on-device smart features in Settings for automatic names.'
        : 'No API key set. Add one in Settings to enable suggestions.',
    );
  }

  const b64 = await makeBase64Thumb(imageUri, 768);
  const where = ctx.parentName ? ` It is being added inside "${ctx.parentName}".` : '';
  const prompt =
    `You help catalogue a home inventory.${where} Look at the photo and answer with ONLY a JSON object:` +
    ` {"name": short natural name (2-4 words, Title Case) of the main thing or place,` +
    ` "tags": up to 4 short lowercase tags, "labelText": text of any handwritten or printed label on it, or ""}.` +
    ` If the photo shows a box with a handwritten label, use the label text as the name.`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 200,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } },
              { type: 'text', text: prompt },
            ],
          },
        ],
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      if (res.status === 401) throw new SuggestUnavailable('The API key was rejected. Check it in Settings.');
      throw new Error(`Suggestion failed (${res.status}) ${body.slice(0, 120)}`);
    }
    const json = (await res.json()) as { content?: { type: string; text?: string }[] };
    const text = json.content?.find((c) => c.type === 'text')?.text ?? '';
    return parseSuggestion(text);
  } finally {
    clearTimeout(timer);
  }
}

export function parseSuggestion(text: string): Suggestion {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('Could not read the suggestion.');
  const obj = JSON.parse(match[0]) as { name?: unknown; tags?: unknown; labelText?: unknown };
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  const tags = Array.isArray(obj.tags) ? obj.tags.filter((t): t is string => typeof t === 'string').slice(0, 4) : [];
  const labelText = typeof obj.labelText === 'string' ? obj.labelText.trim() : '';
  return { name, tags, labelText: labelText || undefined };
}
