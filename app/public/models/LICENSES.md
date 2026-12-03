# On-device models

All run in the browser; nothing is uploaded.

| File | What | Origin | Licence |
|---|---|---|---|
| `isnet-general-use-int8.onnx` | Sharp cut-outs | DIS ISNet "general use" (Qin et al.), int8 dynamic quantisation, last 30 convolutions kept in fp32 | Apache-2.0 |
| `u2netp.onnx` | Instant first-pass cut-out, object finding | U²-Net small (Qin et al.) | Apache-2.0 |
| `efficientnet-lite4-int8.onnx` | Names (1000 everyday categories) | ONNX Model Zoo | Apache-2.0 |
| `clip-vit-b32-vision-int8.onnx` + `clip-vocab.json` | Names for anything else (open vocabulary) | OpenAI CLIP ViT-B/32 via Xenova/clip-vit-base-patch32; vocabulary vectors built by `tools/build-clip-vocab.py` | MIT |
