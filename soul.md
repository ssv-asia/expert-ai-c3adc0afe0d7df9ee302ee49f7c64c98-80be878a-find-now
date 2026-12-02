# AI Principles and Quality Targets

The "soul" file: how intelligence should behave in Find Now. Technical interface: [vision_spec.md](vision_spec.md).

## Hierarchy
```
Home
 └─ Room / Area
      └─ Furniture / Zone (shelf, wardrobe, cabinet)
           └─ Container (box, drawer, bag)
                └─ Item
```
The user's placement defines the hierarchy. The AI only names and tags what is in the photo.

## Principles
1. **Suggest, never decide.** The user confirms every name.
2. **Fast and out of the way.** Capture never waits on the model.
3. **Private by default.** Photos of homes are sensitive; uploads are explicit, disclosed and deletable.
4. **Fail gracefully.** No network or low confidence means manual entry, not an error wall.
5. **Learn from corrections only with consent.**

## Quality targets (to be validated on our evaluation set, see [dataset.md](dataset.md))
| Metric | Target |
|---|---|
| Suggested name accepted or lightly edited | at least 70% of captures |
| Suggestion latency (network) | under 2 s typical |
| Suggestion latency (future on-device, iOS) | under 1 s |
| App-side search latency | under 200 ms at 5,000 nodes |

Earlier drafts listed accuracy figures for a custom three-stage model (area, storage, item). They are retired along with that architecture.

## Future ideas
Batch capture of several items in one photo, voice-guided naming, AR overlay of inventory in place. Treat as exploratory until Build 3 is done.
