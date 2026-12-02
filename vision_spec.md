# Recognition Specification

Purpose: turn a photo into a suggested name (and optionally tags) for a node. Context and options: [docs/03-tech.md](docs/03-tech.md).

## Interface (stable across implementations)
```ts
type Suggestion = {
  name: string;          // e.g. "Blue storage box"
  tags: string[];        // e.g. ["box", "plastic"]
  confidence: number;    // 0..1
};

suggestName(image: { uri: string; width: number; height: number },
            context?: { parentName?: string; parentKind?: string }): Promise<Suggestion>;
```
`context` lets the suggestion fit the place (a "box" inside "Garage shelf").

## Implementations
1. **Stub** – fixed output, for UI work and tests.
2. **Hosted vision API** (MVP, recommended) – the app uploads a downscaled image to our backend function, which calls the model and returns a `Suggestion`. API keys live only on the backend.
3. **On-device model** (later) – `react-native-fast-tflite` or Apple Vision, same interface, offline.

## Behaviour rules
- Suggestions are never auto-saved silently; the user confirms or edits.
- Below a confidence threshold (start at 0.5, tune with real data) show the field empty with the suggestion as a hint.
- Timeout 8 s; on failure fall back to manual naming.
- Downscale to about 1024 px on the long edge before upload.

## Privacy
- Images leave the device only for suggestions (and later sync), with a clear disclosure and a setting to turn it off.
- Backend does not store images or use them for training unless the user opts in.

## Background removal (Build 2)
Separate step after confirmation, producing `cutout_uri`. iOS 17+ Vision foreground mask first; plain photo fallback elsewhere. Never required for a node to be usable.

## Earlier plan, superseded
Fine-tuning a detector to output `Area_Storage_Item` strings is dropped: one detector cannot reliably produce that composite label, and the hierarchy now comes from where the user places the node, not from the model.
