// Unit checks for how a name is built from the category guess and the text read off the photo.
//   node e2e/compose.mjs
import ts from 'typescript';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import assert from 'assert';

const lib = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/lib/');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'compose-'));
for (const f of ['brands', 'suggest']) {
  const src = fs.readFileSync(lib + f + '.ts', 'utf8')
    .replace("import { classifyLocal, localMlSupported } from './ml';", 'const classifyLocal = 0, localMlSupported = false;')
    .replace("import { readText, type OcrLine } from './ocr';", 'const readText = 0;')
    .replace("from './brands'", "from './brands.mjs'");
  fs.writeFileSync(path.join(out, f + '.mjs'), ts.transpileModule(src, { compilerOptions: { module: 99, target: 99 } }).outputText);
}
const { composeName } = await import(path.join(out, 'suggest.mjs'));
const L = (text, confidence) => ({ text, confidence });
const name = (c, lines) => composeName(c, lines)?.name ?? null;

assert.equal(name('Loudspeaker', [L('DJl', 8), L('OSMO ACTION 4', 95)]), 'DJI OSMO Action 4', 'faint big logo + model line');
assert.equal(name(null, [L('Sony WH-1000XM5', 88)]), 'Sony WH-1000XM5', 'brand and model on one line');
assert.equal(name('Samoyed', [L('Beets', 40), L('xx', 20)]), 'Samoyed', 'noise that resembles a brand is ignored');
assert.equal(name('Samoyed', [L('Ring', 35)]), 'Samoyed', 'a common word read faintly is not a brand');
assert.equal(name('Mug', [L('hello world', 90)]), 'Mug', 'category wins when no brand');
assert.equal(name(null, [L('Winter clothes', 82)]), 'Winter clothes', 'a clear label becomes the name');
assert.equal(name(null, [L('xq', 30)]), null, 'unreadable text gives no name');
assert.equal(name('Camera', [L('Canon', 90)]), 'Canon Camera', 'brand alone borrows the category');
assert.equal(name('Headphone', [L('Sennhelser HD 450', 85)]), 'Sennheiser HD 450', 'one wrong letter is forgiven when the read is clear');
console.log('PASS 9 naming checks');
