# Competitor Research: BoxRay and BoxOrganizer

## Research status – read first
- Collected from public search snippets only (App Store listings, BoxRay site, Android listing, third-party articles).
- **Not done:** hands-on use of either app, screenshots, UI/UX teardown, identification of design libraries. The research environment could not reach the App Store or image hosts.
- Everything under "UX teardown" is **pending**. Do not treat it as findings. To complete it, attach screenshots of both apps (App Store pages or in-app) to the project chat.

## BoxRay ("BoX-Ray")
Sources: [App Store](https://apps.apple.com/us/app/box-ray/id1632693450), [official site](https://box-ray.com/download), [Android listing](https://apkpure.com/box-ray-home-storage-and-moving-organizer/com.boxray.android).

Verified from listings:
- Assign each item to a box; record each box's location (home or storage unit); track rooms, closets, separate storage units.
- Custom tags and built-in search.
- Share lists with family, roommates or movers.
- QR scanning is mentioned; the site also pitches AI scanning of **handwritten box labels**, then listing contents.
- Android: cloud backup and device sync, search by name, location or tag.
- Pricing: free with "BoxRay Premium" $1.99 in-app purchase.
- Developer on iOS: Young-Ghee Hong. Very few ratings (about five, 5.0 average), so no meaningful public review corpus.

Claimed by the project owner, **not verified**: very visual UI, items shown without backgrounds, fast recognition, a tactile feel. Earlier project docs also claimed a free tier of 5 boxes / 15 auto-named items per month and automatic background removal; **no source found for either**.

## BoxOrganizer
Source: [App Store](https://apps.apple.com/us/app/boxorganizer-inventory/id1558366385).

Verified from listings and reviews:
- Boxes can be nested inside boxes.
- Printable QR labels per box; tags to group items and speed up search.
- Sharing/collaboration with family, friends or colleagues.
- Data stored locally; shared projects backed up in the cloud.
- Free download, subscription tiers by features and item count. Requires iOS 15.1+.
- Reviewers praise simplicity and the QR workflow. Complaints: assorted bugs, unanswered support emails, wish for better multi-user sharing and exports (PDF/Excel).

## Wider field (names only; not studied)
TidyBox, SnapSort AI, Boxify, BoxMap, SnapBox, Boxy, uStor, BoxBuddy, My Storage List. Several advertise AI photo identification and cloud sync, so "AI tagging" alone is not a differentiator.

## Takeaways we can rely on
1. Nesting plus tags plus search plus QR labels is table stakes.
2. Sharing quality and export are known user pain points (opportunity).
3. Both studied apps are **box-first**; none of the listings read as room-first (our wedge).
4. Support responsiveness and stability show up in reviews; plan for it.

## UX teardown (PENDING – needs screenshots)
To fill in per app: home screen, add-item flow, box detail, search, item cards (cut-out vs. rectangular photo), navigation pattern, typography, colour, icon set, motion/haptics, empty states, paywall.

## Design library question (PENDING)
We cannot determine either app's UI toolkit from listings. The design goal is clear without it: a simple, native-feeling iOS look (system fonts, SF Symbols, large titles, sheets, native gestures). See `03-tech.md` for how to achieve that in Expo.

## Research log
- Requested sources: box-ray.com, boxorganizer.app and both App Store pages. All four hosts were blocked by the sandbox network policy, so none could be read. Only search-result snippets (above) were used.
- To finish: screenshots from both apps attached in chat, or the page text pasted in.
