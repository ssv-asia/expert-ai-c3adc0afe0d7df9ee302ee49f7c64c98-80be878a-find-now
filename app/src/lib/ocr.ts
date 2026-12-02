// Native builds: text reading is not wired up yet. The web build has the real version in ocr.web.ts.
export type OcrLine = { text: string; confidence: number };
export async function readText(_url: string): Promise<OcrLine[]> {
  return [];
}
export function warmUpOcr() {}
