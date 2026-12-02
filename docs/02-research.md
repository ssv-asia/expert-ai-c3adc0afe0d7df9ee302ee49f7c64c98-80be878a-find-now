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

Confirmed from BoxRay's own site (screenshots supplied by the project owner, 3 images of box-ray.com on a phone):
- Marketing copy: "Snap what goes in: each photo is **cut out on your phone**, so things are easy to spot" (on-device background removal is real and central), "Find it in seconds: search any item and see which box it's in", "Every box at a glance: sorted by where it lives: garage, attic, storage unit", and "**Free for your first five boxes**" (matches the earlier 5-box free tier; the 15 items/month figure is still unverified).
- The marketing site is hosted on Netlify; this says nothing about the app itself.
- Still unverified: UI toolkit/library, exact fonts, animations, pricing beyond $1.99 premium, anything past the three screens shown.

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

## UX teardown: BoxRay (from 3 marketing screenshots)
Only the screens shown on box-ray.com; other screens (add flow, settings, paywall) remain unseen. The screenshots are not stored in this repo (third-party marketing assets, and the repo may become public).

**Boxes home**
- Large uppercase title "BOXES", top-right square icon button (a bracketed "B", likely scan or box code).
- A row of **location filter chips**: All, Garage, Loft, Hall. Selected chip is a solid black pill; others are light outlined pills. A small list/grid toggle sits at the row's right end.
- **Two-column masonry of cut-out product photos with no card, border, shadow or label**: the objects float on white. Photos keep their natural aspect ratios; spacing is tight.
- A **floating, blurred search pill** pinned to the bottom with a search icon, beside a round **black "+" button**. Content scrolls under both.

**Box detail**
- Navigation: back chevron, the **box code (e.g. "A05") centered as the title**, "..." menu top right.
- A large cut-out of the box itself, centered with generous whitespace; below it the box name (e.g. "Odds and ends") in regular weight with the **location in grey** beneath.
- **Tag chips with dashed outlines** (toys, fragile, lego) after an "All" chip in solid black; same list toggle at the right.
- **Three-column masonry of cut-out items** again with no labels; same floating search and "+".

**Search**
- Search field at the top with a clear (x); keyboard up. Results grouped under small grey section labels: **Items** and **Boxes**.
- Each row: small cut-out thumbnail, **title with the matched text highlighted** in grey, a grey subtitle (item note and location, for example "Spare bulb in the box · Hall"), and the **box code right-aligned** (C02). Box rows list their contents in the subtitle.

**Visual language**: strictly monochrome (black, white, greys; no accent colour), a clean geometric sans (similar to Inter), very rounded phone-sized corners, lots of whitespace, imagery as the only decoration.

**Model**: boxes carry a short alphanumeric code (a letter plus a number: A05, C02), boxes are filtered by location (garage, loft, hall), items live in boxes and carry tags. It is a two-level model (location, box, item), not an arbitrary tree.

### What we take from it
1. Cut-outs on white with no card chrome are the signature look. This is why the cut-out step matters to the feel.
2. A floating blurred search bar plus a round "+" is the main navigation, not a tab bar.
3. Short box codes make physical labels and search results quick to read. We should auto-assign codes.
4. Filter chips (location, then tags) replace deep menus.
5. Monochrome: let the user's photos supply all the colour.
6. Our difference remains room-first nesting; the screens above show how to keep it as visually calm as theirs.

## UX teardown: BoxOrganizer (PENDING)
No screenshots yet. Needed to match its nesting, QR label and sharing flows.

## Design library question (PENDING)
We cannot determine either app's UI toolkit from listings. The design goal is clear without it: a simple, native-feeling iOS look (system fonts, SF Symbols, large titles, sheets, native gestures). See `03-tech.md` for how to achieve that in Expo.

## Research log
- Requested sources: box-ray.com, boxorganizer.app and both App Store pages. All four hosts were blocked by the sandbox network policy, so none could be read. Only search-result snippets (above) were used.
- To finish: screenshots from both apps attached in chat, or the page text pasted in.
