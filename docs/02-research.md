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

## UX teardown: BoxOrganizer (from 6 App Store screenshots, German storefront, 4.5 stars, iPhone and iPad)
Not stored in this repo (third-party assets). Marketing copy is English.

**Positioning**: "Never dig through boxes again. Label it, snap it, find it in seconds." Headlines use a bold serif; the in-app text is a humanist sans.

**Home ("BoxOrganizer")** (dark mode shown): top bar with camera and info icons on the left, bell and an initials avatar on the right; large title; a toolbar of **sort/list options, a "Search your Inventory" field, and a square "+" button**; a **"My Projects"** list. Each project row has a **coloured dot**, a name (Emma's Garage, Home, Summer…), "last modified yesterday at 11:29 PM", a **people icon when shared**, and a "..." menu.

**Project contents** (light mode, warm beige page, white rounded card): same toolbar plus a **history (clock) button**; a "Content" list where boxes and items are mixed. Rows show a thumbnail (a photo, a coloured icon tile, or a default cardboard-box icon), a bold name, a "last modified" line and "...". Boxes nest inside boxes.

**"Organize by room, move or season"**: projects are free-form groupings, like a basement or Christmas decorations.

**Edit Project sheet** (modal, "Update" in the top right): a large coloured circle; a **Cloud | Local** toggle per project; an Identification card with the name and a **row of colour swatches**; a **Tags** card with a dashed "+" button; **Attributes** with "Add Attribute".

**Item detail**: full-bleed photo header with a circular back button and share (people) and history icons; the name; a **#tag chip**; then **attribute cards**: "Amount" with a − / 1 / + stepper, "Note" free text. Marketing says "Photos, dates, notes. Purchase dates, quantities, tags and more", so attributes are typed fields (number, text, date).

**Print a label for every box**: a Printer screen with a label preview, then **Document Settings: Layout (Single, presumably also sheets), Size (Big, others), Additional Copies**, and a Print button. "Scan its QR code later to see what's inside."

**Search**: its own screen with a field and filter button, a black wide **"Search whole inventory"** button (so search is scoped to the current place by default), a Results card (box icon or photo thumbnail, name, last modified, chevron) and "3 elements found".

**Works offline, no account needed. Sign in only when you want sync and sharing.**

**Visual language**: warm beige and white in light mode, near-black with dark-grey cards in dark mode, black text, blue for text actions, colour reserved for project dots and swatches, 12 to 16 px rounded cards. Row-list driven, not photo-grid driven.

### What we take from it
1. **Local-first with optional sign-in** matches our architecture; per-project Cloud/Local is a good model for sync later.
2. **Typed custom attributes** (amount, note, purchase date, and user-defined) are a strong feature for insurance and moving use. Our current model only has quantity and notes.
3. **Search scoped to here, with a "whole inventory" switch.**
4. **Per-label print settings** (layout, size, copies), not only a fixed label.
5. **History log** of changes and "last modified" on every row.
6. **Colour-coded projects** and a clear "shared" indicator.
7. Sort options on every list.

### Feature matrix (what each app is known to do, vs ours)
| Capability | BoxRay | BoxOrganizer | Find Now v1 |
|---|---|---|---|
| Photo of each box and item | yes | yes | yes |
| On-device background removal | yes (site: "cut out on your phone") | not shown | not yet (UI ready) |
| Handwritten label scan | yes (site) | no | yes (with API key) |
| QR labels, print, scan | QR scanning mentioned | yes, print settings | yes (basic print) |
| Nesting | box in location | boxes in boxes | any depth |
| Tags and search | yes | yes | yes |
| Quantity | not shown | yes (Amount) | yes |
| Typed custom attributes | no | yes | no (planned) |
| Sharing and sync | yes (Android: cloud backup) | optional, per project | file-based only |
| Offline, no account | yes | yes | yes |
| History log | not shown | yes | no (planned) |
| Colour-coded groups | no | yes | no (planned) |
| Free tier | first 5 boxes (site) | free with subscription tiers | fully free in v1 |

## Design library question (PENDING)
We cannot determine either app's UI toolkit from listings. The design goal is clear without it: a simple, native-feeling iOS look (system fonts, SF Symbols, large titles, sheets, native gestures). See `03-tech.md` for how to achieve that in Expo.

## Research log
- Requested sources: box-ray.com, boxorganizer.app and both App Store pages. All four hosts were blocked by the sandbox network policy, so none could be read. Only search-result snippets (above) were used.
- To finish: screenshots from both apps attached in chat, or the page text pasted in.

---

## Public-listing case study (supplied, 2026-12-03)

Provenance: written from the public App Store listings and supplied by the project owner. I did not re-check it. **[V]** verified from the listing, **[I]** inferred, **[G]** gap (needs code or the developer). No binaries or traffic were inspected, and none should be: decrypting App Store binaries breaks FairPlay and Apple's terms.

### BoxRay (id 1632693450) [V]
- Seller Young-Ghee Hong, Productivity, 4+, 53.4 MB, free with in-app purchases, iOS 16.4+, visionOS listed.
- Photograph boxes and contents; on-device cut-outs; suggested names; search by name or tag showing box and location; share a box by email invite (view and add).
- Pricing: free tier of 5 boxes and 15 auto-names per month. Premium $1.99 per month or $14.99 per year (7-day trial on yearly).
- History: 1.0 (2022), 1.1 subscription (2024), 1.2 (2025), **3.3 full rebuild (Oct 2025)** with on-device cut-outs, sharing, cross-item search, email-code sign-in; 3.3.2 fixed double-tap on the shutter saving twice; 3.3.3 added **CSV export** and wider cut-out support.
- Privacy label: linked purchases, email, photos, user ID, product interaction; analytics user ID unlinked. So it has accounts, entitlements, a backend for shared content, and analytics. [I] likely native Swift/SwiftUI; cut-outs probably Apple Vision subject lifting; quota enforcement location unknown [G].

### BoxOrganizer (id 1558366385) [V]
- BO24 UG, Germany. Site spelling is **boxorganizer** (not "organiser"). Free with in-app purchases, iOS 15.1+, English and German, Chinese interface added 2021.
- Projects with custom attributes; boxes that nest; add items manually or by scanning; **printable codes in single, grid and row layouts**; tags; sharing; search by name, tag or attribute, or scan a code. Data local; shared projects backed up to the cloud; anonymous usage data (switch-off available).
- Pricing: BO+ Starter $2.99 per month or $24.99 per year, Smart $5.99 or $49.99, Pro $9.99 or $89.99, tiered by features and item count.
- History signals: v0.3 fixed **images disappearing after an update or iCloud restore** (backup must carry photos); 2.1.2 "data migration fix" (schemas change; migrate carefully).

### What we take from it
| Finding | Our status |
|---|---|
| Nested boxes, tags, search with location | Done |
| Printable codes: single, grid, row | Sizes and copies done; **layouts to add** |
| Custom attributes per project | **Building**: typed fields per top-level place |
| CSV export with a stable schema | Export done; **document the schema** |
| Backups must keep photos | **Building**: bundle with photos as real files |
| Double-tap on shutter saved twice (BoxRay bug) | **Check capture for a double-submit guard** |
| On-device cut-outs and suggested names | **Building** in-browser models (web); Apple Vision later (iOS) |
| Accounts, email invites, paid tiers | **Deliberately not in v1** (zero running cost) |

### Decisions (owner, 2026-12-03)
- **Zero running cost.** Everything on the device. Any later cloud goes through the user's own storage account.
- **Naming suggestions:** an in-browser model of 1 to 10 MB (or a free API). Chosen: a small on-device classifier bundled with the app. The paid API key option is removed from the default path.
- **Cut-outs on web:** in-browser model, loaded on demand.
- **Storage format:** a plain-text database (JSON) as the portable backup and sync format, with photos stored as ordinary image files beside it. SQLite stays the fast local working store.
- **Attributes:** typed fields (text, number, date, yes/no) defined once per top-level place.
