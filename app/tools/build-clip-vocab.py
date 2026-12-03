"""Build public/models/clip-vocab.json: CLIP text embeddings for the household vocabulary.
Run once (needs: pip install onnxruntime tokenizers numpy). Inputs are CLIP ViT-B/32 (MIT) text model + tokenizer
from https://huggingface.co/Xenova/clip-vit-base-patch32. The browser only ships the vision model plus this file."""
import base64, json, sys, numpy as np, onnxruntime as ort
from tokenizers import Tokenizer
CLIP = sys.argv[1] if len(sys.argv) > 1 else '/tmp/clip'
HERE = __file__.rsplit('/', 1)[0]
OUT = HERE + '/../public/models/clip-vocab.json'
tok = Tokenizer.from_file(f'{CLIP}/tokenizer.json')
tok.enable_padding(length=77, pad_id=0); tok.enable_truncation(77)
so = ort.SessionOptions(); so.log_severity_level = 4
sess = ort.InferenceSession(f'{CLIP}/onnx/text_model_int8.onnx', so, providers=['CPUExecutionProvider'])
print([i.name for i in sess.get_inputs()], [o.name for o in sess.get_outputs()])

entries = []
seen = set()
for line in open(HERE + '/clip-vocab.txt'):
    line = line.strip()
    if not line or line.startswith('#'): continue
    parts = line.split('|')
    g, name = parts[0], parts[1]
    prompt = parts[2] if len(parts) > 2 else name.lower()
    if name.lower() in seen: continue
    seen.add(name.lower()); entries.append((g, name, prompt))
# Everyday ImageNet categories widen the vocabulary (animals, tools, appliances, instruments, ...).
for l in open(HERE + '/../public/models/synset.txt'):
    l = l.strip()
    if not l: continue
    raw = l.split(' ', 1)[1]
    name = raw.split(',')[0].strip()
    if name.lower() in seen: continue
    seen.add(name.lower()); entries.append(('item', name[:1].upper() + name[1:], name.lower()))
TEMPLATES = ['a photo of a {}.', 'a close-up photo of a {}.', 'a photo of a {}, an item kept at home.', 'a product photo of a {}.']
def enc(texts):
    ids = np.array([e.ids for e in tok.encode_batch(texts)], dtype=np.int64)
    out = []
    for i in range(0, len(ids), 32):
        o = sess.run(None, {sess.get_inputs()[0].name: ids[i:i+32]})
        out.append(o[0] if o[0].ndim == 2 and o[0].shape[1] == 512 else next(x for x in o if x.ndim == 2 and x.shape[1] == 512))
    e = np.concatenate(out); return e / np.linalg.norm(e, axis=1, keepdims=True)
embs = []
for t in TEMPLATES:
    embs.append(enc([t.format(p) for _, _, p in entries]))
E = np.mean(embs, axis=0); E /= np.linalg.norm(E, axis=1, keepdims=True)
scale = float(np.abs(E).max()) / 127
q = np.round(E / scale).astype(np.int8)
json.dump({'n': [n for _, n, _ in entries], 'g': [g for g, _, _ in entries], 'dim': int(E.shape[1]), 'scale': scale, 'data': base64.b64encode(q.tobytes()).decode()}, open(OUT, 'w'), separators=(',', ':'))
print(len(entries), 'terms ->', OUT)
