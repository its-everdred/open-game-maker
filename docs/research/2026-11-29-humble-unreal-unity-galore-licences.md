# Humble "Ultimate Unreal and Unity Assets Galore and More": licences and AI use (2026-11-29)

Kevin asked (2026-11-29): "look through the licenses of these sub packs and see how AI friendly … can we use them as
starting points and add on or adjust, make them low poly etc".
Sources: the Humble page's embedded data (tiers, items, MSRP, store links), Fab's public listing API
(`fab.com/i/listings/<uid>`: formats, licence tiers, `isAiForbidden`), Unity Asset Store pages, and the licence texts
linked below. Nothing was bought, downloaded or logged into.

## Summary

| Question | Unity copies (24 items) | Fab copies, NoAI flag set (37 items) | Fab copies, no NoAI flag (2: Sherwood, Modular Medieval Houses) |
|---|---|---|---|
| (a) Modify, re-mesh to low poly, restyle, kitbash, ship in our games | **Yes**, inside a product with substantial original content; the asset can't be a substantial portion of it (EULA 2.2.1(a), (e)) | **Yes** ("Modify and adjust the assets in order to incorporate them into your Projects"; any engine) | **Yes** |
| (b) Send files to AI services (image-gen references, img2img, AI 3D-to-sprite) | **No** without the Provider's (Hivemind's) or Unity's express consent: EULA 2.2.1.1(g) bans use "as inputs for artificial intelligence or machine learning model programs" | **No** for us: the EULA bans NoAI content as "training inputs" to generative AI, the Terms of Service say "inputs", and our rule treats NoAI as no-mock | **Yes** under the Fab Standard licence. But the files are Unreal-only, so we'd need an Unreal export on the PC |
| (c) Redistribution | Only "as incorporated and embedded" in the product. No standalone files, and players can't be enabled to redistribute them (2.2.1(b), 2.2.1.1(b)) | No standalone resale or free redistribution; sharing with collaborators on the Project is allowed | Same as the NoAI Fab row |
| Verdict | modify-only | modify-only | AI-friendly (Fab copy only) |

All 63 items are by **Hivemind**, who publishes no licence of their own ([hivemind3d.io](https://hivemind3d.io/) has
only a contact page), so the store EULA governs each copy. None of the 63 is restricted (we can modify and ship all of them),
and only 2 are AI-friendly, in the hard-to-use Unreal format.

## Recommendation

**Mostly no.** The licences fit "starting points we adjust and make low poly" when we do the work locally in Blender. They do
not fit any AI step.

- **Low-poly and adjust: allowed, but a poor fit.** Hivemind ships high-poly Nanite meshes with 4K–8K PBR textures (Duskbane
  alone is 14.6 GB). Decimating them gives realistic models with fewer polygons. It doesn't give a stylized low-poly look. We
  already own low-poly packs (KayKit, Quaternius, Synty) that are better starting points.
- **AI: not allowed.** All 24 Unity copies and 37 of the 39 Fab copies can't go to image generation, img2img or
  AI 3D-to-sprite services, and they can't serve as broker mock references. The only exceptions are the two Fab copies
  without NoAI, which ship as Unreal files only.
- **Large overlap with what we bought on Nov 24.** The Humble "World Builder's Mega Bundle" ($25) already gave us 15 of the
  24 Unity packs and Fab keys for 21 of the 39 Fab items. The **$5 and $12 tiers add only one new item**, Modular Castle:
  Castle Building Kit, in Unreal format.
- **The $20 tier adds 20 new products.** 9 come as Unity copies, the usable FBX + PNG. 6 of those 9 are medieval
  (Bandit Village, Fantasy Village, Medieval Town Megapack, Modular Medieval Town, Modular Medieval Houses, a haunted-house
  barn kit); the others are industrial or post-apocalyptic. The other 11 new products are Unreal-only (Dungeon Builder:
  top-down RPG kit, Mountain Temple, Wild West, Desert Town, Warzone and others). We'd have to export them through Unreal
  on the PC render studio, and every one of them is NoAI.
- **Buy at $20 only if** Kevin wants more 3D medieval town and village kits for the local Blender, HD-2D or pixel-finish
  pipeline at about $1 per new usable pack. Don't buy it for AI-assisted restyling. That would need written consent from
  Hivemind for the Unity copies (2.2.1.1(g) allows it with "express consent from the Provider"), plus a non-NoAI source
  for the Fab copies. Asking Hivemind is cheap (their [contact page](https://hivemind3d.io/contact/)). It is Kevin's call
  because it means writing to a vendor.

## Price, tiers, end date

[Bundle page](https://www.humblebundle.com/software/ultimate-unreal-unity-assets-galore-more-encore-software) (shown as
"Holiday Encore 2026: Ultimate Unreal and Unity Assets Galore and More"). Started 2026-11-28 17:00Z. **Ends 2026-12-01
17:00 UTC (09:00 Pacific)**. Minimum $5. Keys redeem on Fab (Professional keys) and through one Unity voucher code. Part of
the payment can go to Make-A-Wish.

| Tier | Price | Items (cumulative) | Humble MSRP total | New to us |
|---|---|---|---|---|
| 1 | $5 | 2 | $159.98 | 1 (Modular Castle: Castle Building Kit, Unreal) |
| 2 | $12 | 5 | $359.95 | 1 (the tier adds Medieval Furniture Props, Ultimate Animal Bundle and Glimvale, which we already hold) |
| 3 | $20 | 63 (39 Fab keys + 24 Unity packs on one voucher) | $6,529.37 | 20 products: 9 as Unity FBX copies, 11 Unreal-only |

## Licences

- **Fab Standard Licence** ([EULA summary](https://www.fab.com/eula),
  [licences and pricing](https://dev.epicgames.com/documentation/en-us/fab/licenses-and-pricing-in-fab)). You may "Modify
  and adjust the assets in order to incorporate them into your Projects" and "Use the assets with any compatible tools
  (usage is not limited to Unreal Engine)". You may not "Resell or redistribute the asset for free on a standalone basis".
  Personal and Professional grant the same rights. No credit is required.
- **Fab NoAI flag** (`isAiForbidden: true` on 37 of the 39 listings; false only on
  [Sherwood](https://www.fab.com/listings/720ccb75-32a9-4130-acab-532239760d22) and
  [Modular Houses](https://www.fab.com/listings/e1ee25c0-a4ac-4b54-ab2d-88717571f959)). Fab staff confirmed on 2026-10-13
  ([forum](https://forums.unrealengine.com/t/noai-content-inputs-or-training-inputs/2838630)) that the EULA governs: NoAI
  content may not be used "(a) in datasets utilized by Generative AI Programs, (b) in the development of Generative AI
  Programs, (c) as training inputs to Generative AI Programs". Tools that "solely operate on the original content, generate
  tags to classify content, or generate instructions to arrange existing content" fall outside that definition. Fab's
  Terms of Service still say "inputs", and staff didn't rule on reference images or img2img. We keep our stricter reading
  (CLAUDE.md: "Fab NoAI … ban AI reference use"), so these are no-mock.
- **Unity Asset Store EULA** ([terms](https://unity.com/legal/as-terms), last updated 2024-12-04).
  - 2.2.1 grants incorporation "together with substantial, original content … such that the Asset does not comprise a
    substantial portion of the Licensed Product". It allows distribution "as incorporated and embedded", and (e) allows
    modifying the assets for that use.
  - 2.2.1.1(g) and Terms of Service 3.8(v) forbid AI training "without the express consent from the Provider and/or
    Unity". They also forbid using assets "for data sets, in the creation process, or as inputs for artificial intelligence
    or machine learning model programs, whether for commercial or non-commercial purposes".
  - Unity's [support article](https://support.unity.com/hc/en-us/articles/16455448218516-Can-I-use-assets-to-train-AI-models)
    (2025-08-13) names uploads to third-party systems such as Stable Diffusion or Midjourney.
  - Use in other engines is fine ([Unity support](https://support.unity.com/hc/en-us/articles/34387186019988-Can-I-use-assets-from-the-Asset-Store-with-other-engines)).
- **Format.** 35 of the 39 Fab listings are Unreal-only. Four also list Unity: Destroyed Buildings, Post-Apocalyptic Town,
  Abandoned Factory and Stylized Nature. The Unity voucher gives us .unitypackage files (FBX + PNG), which our intake
  already reads; that is how the Nov 24 Hivemind packs came in. The Realistic Fire and Gun VFX are Unity VFX Graph systems,
  so only their textures are portable.

## Rights at intake (CLAUDE.md rules)

The broker refuses a pack ref whose effective rights (`collection.card.json` `rights.uses`, else `pack.json`
`usage_rights`) lack `style-reference`, and intake leaves `style-reference` out for NoAI and Hivemind packs. The Nov 24
Hivemind cards (for example `assets-local/packs/hivemind-glimvale/collection.card.json`) set the pattern, so each new item
would get:

| Copy | `rights.uses` | audience | redistribution | processing | style-reference (mocks) |
|---|---|---|---|---|---|
| Unity copy (all 24) | in-game, placeholder, derive-layout, vision-input* | private | in-build | local-only | **no**: the broker refuses it |
| Fab copy with NoAI (37) | in-game, placeholder, derive-layout, vision-input | private | in-build | local-only | **no** |
| Fab copy without NoAI (Sherwood, Modular Medieval Houses) | the above + style-reference (Kevin confirms) | private | in-build | local-only for the Unreal source; derived renders may go to mocks | **yes**, if Kevin confirms. Note his 2026-11-26 decision on the Hivemind cards was "no style-reference" for the whole family |

\* **Flag: `vision-input` on Unity copies.** Unity's 2.2.1.1(g) bans use "as inputs for artificial intelligence or
machine learning model programs". Unlike Fab's clause, it isn't limited to generative AI, so a local vision tagger
arguably counts too. Our Nov 24 Hivemind cards already grant `vision-input` ("local tagging models only"). Either drop it
from Unity-sourced packs and tag by code and filename only, or include local tagging in a consent request to Hivemind.
Kevin should decide this before the tagging pass runs on those packs.

Other limits for every copy:
- **Players and other creators.** No raw-asset download in a web build and no exposing the packs in a creator-facing
  asset browser that lets others reuse them in their own games. Unity 2.2.1.1(b) bars letting users distribute the
  assets, and 2.2.1.1(c) requires authorization when a product's primary purpose is user-generated content. That matters
  for Open Game Maker itself, so `audience: private` stays.
- **What ships.** Meshes and textures embedded in a game build are allowed. Baked sprites and decimated GLBs are the safer
  shape for a web build.

## Items

"Ours" means: the Unity copy came with the Nov 24 World Builder's Mega Bundle voucher and is downloaded or partly intaken
as `hivemind-*`, or the Fab key from that bundle is held but unredeemed. NoAI is Fab's `isAiForbidden`. Unity copies fall
under EULA 2.2.1.1(g) instead.

| Tier | Item | Publisher | Store | MSRP | Format | NoAI | Ours? | Verdict |
|---|---|---|---|---|---|---|---|---|
| $5 | Modular Wooden Buildings (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/da4eef5a-f6b1-4ae3-8258-34fc51915e27) | $99.99 | Unreal only (.uasset) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $5 | Modular Castle: Castle Building Kit (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/c3fe20b3-8abf-411f-b286-1cda698d66db) | $59.99 | Unreal only (.uasset) | yes | **new** | modify-only |
| $12 | Medieval Furniture Props (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/aa584fda-82a3-4f6f-8675-e2f8fab14daf) | $59.99 | Unreal only (.uasset) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $12 | Ultimate Animal Bundle (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/5c4ba704-9daa-45ec-98ae-3c5648ab1365) | $59.99 | Unreal only (.uasset) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $12 | Glimvale: Modular Stylized Medieval Open World (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/587858fc-892c-4594-a5e0-3d243b00531d) | $79.99 | Unreal only (.uasset) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $20 | Castle Forge: Modular Medieval Castle (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/8b55ff8e-9d1c-43d8-9078-6aa03a4ffcd7) | $159.99 | Unreal only (.uasset) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $20 | Crownfall: Modular Cathedral Megapack (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/ef310a60-0412-41fa-822a-ba4e719f6c90) | $119.99 | Unreal only (.uasset) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $20 | Modular Haunted House Building Kit (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/0dfd4113-17c5-4441-a0c7-4bb3ddb9d18a) | $99.99 | Unreal only (.uasset) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $20 | Dungeon Builder: Modular Top Down RPG Environment Kit (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/10cbf8dd-ef59-48f8-bbea-606a2b66774d) | $119.99 | Unreal only (.uasset) | yes | **new** | modify-only |
| $20 | Wildlands: Stylized Nature (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/8882a0b9-1520-4c11-90ad-a2260ba81405) | $79.99 | Unreal only (.uasset) | yes | **new** | modify-only |
| $20 | Wildwood: Stylized Forest (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/f75e47f5-2efb-42d3-8e35-b520649d15bb) | $89.99 | Unreal only (.uasset) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $20 | Modular Ancient Ruins: Temple & Dungeon Builder (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/54093109-eab2-42ff-a0e6-7851f6e3234b) | $79.99 | Unreal only (.uasset) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $20 | Bunker Builder: Modular Bunker Building Kit (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/e41cae71-f7a9-4640-a2a4-b6aa40d65a00) | $119.99 | Unreal only (.uasset) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $20 | Realistic Fire VFX (Unity) | Hivemind | Unity Asset Store (no link on Humble page) | $39.99 | .unitypackage (Unity VFX Graph; textures only portable) | n/a (EULA 2.2.1.1(g)) | owned (Nov 24 Unity voucher) | modify-only |
| $20 | Realistic Gun VFX (Unity) | Hivemind | Unity Asset Store (no link on Humble page) | $49.99 | .unitypackage (Unity VFX Graph; textures only portable) | n/a (EULA 2.2.1.1(g)) | owned (Nov 24 Unity voucher) | modify-only |
| $20 | Duskbane: Modular Medieval Castle (Unity) | Hivemind | Unity Asset Store (no link on Humble page) | $79.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | owned (Nov 24 Unity voucher) | modify-only |
| $20 | Modular Industrial Factory Megapack (Unity) | Hivemind | Unity Asset Store (no link on Humble page) | $59.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | **new** | modify-only |
| $20 | Dungeon Forge: Modular Dungeon Building Kit (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/e1e4ccd9-0b33-4d39-b32b-f8245eb55396) | $159.99 | Unreal only (.uasset) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $20 | Duskbane: Modular Medieval Castle (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/45cbe62a-55c5-4f9c-8f6c-19486ca663c0) | $159.99 | Unreal only (.uasset) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $20 | Mountain Temple: Japanese Shrine / Temple (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/b50950cd-12c9-4a31-b083-dc7e1f4174c8) | $69.99 | Unreal only (.uasset) | yes | **new** | modify-only |
| $20 | Sherwood: Modular Medieval Town / Camp (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/720ccb75-32a9-4130-acab-532239760d22) | $179.99 | Unreal only (.uasset) | no | Fab key held (Nov 24, unredeemed) | AI-friendly (Fab copy) |
| $20 | Modular Warehouse (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/f7ce6f51-7138-4b1b-ae32-c05c8437c7ae) | $139.99 | Unreal only (.uasset) | yes | **new** | modify-only |
| $20 | Modular Castle & Dungeon Megapack (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/580d5f13-5e27-4f99-8b6b-a2223874d7cc) | $159.99 | Unreal only (.uasset) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $20 | Modular Castle & Dungeon Megapack (Unity) | Hivemind | [Unity Asset Store](https://assetstore.unity.com/packages/slug/271318) | $139.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | owned (Nov 24 Unity voucher) | modify-only |
| $20 | VillaForge: Modular House / Villa Building Kit (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/1456dbb8-4e88-4d18-acad-4b91d6709dc4) | $69.99 | Unreal only (.uasset) | yes | **new** | modify-only |
| $20 | Deadlight Alley: Modular Street Building Kit (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/4caf4582-f2f2-4fdc-914d-da26b6e66d9b) | $59.99 | Unreal only (.uasset) | yes | **new** | modify-only |
| $20 | Sherwood: Modular Medieval Town / Camp (Unity) | Hivemind | [Unity Asset Store](https://assetstore.unity.com/packages/3d/environments/fantasy/modular-medieval-town-medieval-town-medieval-village-modular-tow-327089) | $89.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | owned (Nov 24 Unity voucher) | modify-only |
| $20 | Modular Sci-Fi Outpost (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/15f9685d-89e8-411d-99e2-fc22e0567147) | $159.99 | Unreal only (.uasset) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $20 | Modular Sci-Fi Outpost (Unity) | Hivemind | [Unity Asset Store](https://assetstore.unity.com/packages/3d/environments/industrial/modular-sci-fi-outpost-sci-fi-outpost-sci-fi-base-sci-fi-outpost-335830) | $79.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | owned (Nov 24 Unity voucher) | modify-only |
| $20 | Stylized Nature (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/cea534a5-0440-426c-a372-d86c474276d2) | $139.99 | Unreal (+Unity on Fab) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $20 | Stylized Nature (Unity) | Hivemind | [Unity Asset Store](https://assetstore.unity.com/packages/3d/environments/fantasy/stylized-nature-nature-forest-stylized-forest-forest-pack-nature-268121) | $59.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | owned (Nov 24 Unity voucher) | modify-only |
| $20 | Modular Medieval Town / Docks (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/9bec871e-2d9b-4261-aa26-868d4300f81a) | $159.99 | Unreal only (.uasset) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $20 | Modular Medieval Town / Docks (Unity) | Hivemind | [Unity Asset Store](https://assetstore.unity.com/packages/3d/environments/fantasy/modular-medieval-town-docks-medieval-town-medieval-village-town--271319) | $79.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | owned (Nov 24 Unity voucher) | modify-only |
| $20 | Modular Medieval Village / Bandit Village (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/76716e34-0fe4-403c-8b77-cdd7935c668e) | $199.99 | Unreal only (.uasset) | yes | **new** | modify-only |
| $20 | Modular Medieval Village / Bandit Village (Unity) | Hivemind | [Unity Asset Store](https://assetstore.unity.com/packages/3d/environments/industrial/modular-medieval-bandit-village-medieval-village-bandit-village--288444) | $99.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | **new** | modify-only |
| $20 | Modular Post Apocalyptic Town (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/93f5de8b-20a7-49f6-934e-43da8f0db458) | $159.99 | Unreal (+Unity on Fab) | yes | **new** | modify-only |
| $20 | Modular Post Apocalyptic Town (Unity) | Hivemind | Unity Asset Store (no link on Humble page) | $79.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | **new** | modify-only |
| $20 | Modular Destroyed Buildings (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/2d532309-f049-4d61-80e8-e8fa63688d35) | $159.99 | Unreal (+Unity on Fab) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $20 | Modular Destroyed Buildings (Unity) | Hivemind | [Unity Asset Store](https://assetstore.unity.com/packages/3d/environments/fantasy/modular-destroyed-buildings-modular-house-houses-modular-buildin-288447) | $79.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | owned (Nov 24 Unity voucher) | modify-only |
| $20 | Modular Medieval Town Megapack (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/7564ffa6-ab7b-4f1a-a551-0b7983cedc41) | $199.99 | Unreal only (.uasset) | yes | **new** | modify-only |
| $20 | Modular Medieval Town Megapack (Unity) | Hivemind | [Unity Asset Store](https://assetstore.unity.com/packages/3d/environments/fantasy/modular-medieval-town-medieval-town-264852) | $99.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | **new** | modify-only |
| $20 | Modular Dungeon: Dark Halls (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/0ff28c1f-790d-4a1b-92be-04617439270b) | $159.99 | Unreal only (.uasset) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $20 | Modular Dungeon: Dark Halls (Unity) | Hivemind | [Unity Asset Store](https://assetstore.unity.com/packages/3d/environments/dungeons/modular-dungeon-dungeon-building-kit-dungeon-dungeons-catacomb-t-264856) | $79.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | owned (Nov 24 Unity voucher) | modify-only |
| $20 | Modular Medieval Fantasy Village (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/51440323-edc3-404d-97ed-dfe8f82664f4) | $159.99 | Unreal only (.uasset) | yes | **new** | modify-only |
| $20 | Modular Medieval Fantasy Village (Unity) | Hivemind | [Unity Asset Store](https://assetstore.unity.com/packages/3d/environments/fantasy/modular-medieval-village-village-medieval-village-medieval-town--288445) | $99.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | **new** | modify-only |
| $20 | Modular Haunted House (Unity) | Hivemind | [Unity Asset Store](https://assetstore.unity.com/packages/slug/312973) | $79.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | **new** | modify-only |
| $20 | Modular Haunted House (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/2a9c0bc9-cd05-4bdd-8936-69f816d4b15f) | $159.99 | Unreal only (.uasset) | yes | **new** | modify-only |
| $20 | Modular Dark Fantasy Graveyard / Cemetery (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/a91e07d8-8535-4afd-9125-e8ba9ffdc71a) | $99.99 | Unreal only (.uasset) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $20 | Modular Dark Fantasy Graveyard / Cemetery (Unity) | Hivemind | [Unity Asset Store](https://assetstore.unity.com/packages/3d/environments/fantasy/modular-dark-fantasy-graveyard-cemetery-horror-cemetery-horror-g-300192) | $49.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | owned (Nov 24 Unity voucher) | modify-only |
| $20 | Modular Wild West Town (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/fb4efabf-d40f-4de8-b355-f7e3dd4e6609) | $159.99 | Unreal only (.uasset) | yes | **new** | modify-only |
| $20 | Modular Warzone / Battlefield Megapack (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/7911c18c-4fe5-4d23-8b31-782697f308cf) | $139.99 | Unreal only (.uasset) | yes | **new** | modify-only |
| $20 | Native American Village (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/1f2589eb-6279-4991-a3c3-b593b77598f8) | $79.99 | Unreal only (.uasset) | yes | **new** | modify-only |
| $20 | Modular Dungeon: Temple Of Cthulhu (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/3d9bf3c0-60a4-43e3-8e80-7519ca0fa1f0) | $99.99 | Unreal only (.uasset) | yes | Fab key held (Nov 24, unredeemed) | modify-only |
| $20 | Modular Dungeon: Temple Of Cthulhu (Unity) | Hivemind | [Unity Asset Store](https://assetstore.unity.com/packages/3d/environments/dungeons/modular-dungeon-temple-of-cthulhu-dungeon-modular-dungeon-temple-306635) | $59.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | owned (Nov 24 Unity voucher) | modify-only |
| $20 | Modular Medieval Houses (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/e1ee25c0-a4ac-4b54-ab2d-88717571f959) | $119.99 | Unreal only (.uasset) | no | **new** | AI-friendly (Fab copy) |
| $20 | Modular Medieval Houses (Unity) | Hivemind | [Unity Asset Store](https://assetstore.unity.com/packages/3d/props/modular-houses-modular-medieval-houses-house-fantasy-houses-pref-333982) | $59.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | **new** | modify-only |
| $20 | Modular Desert Town (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/164ac866-0791-455a-b4cd-d3501990b6d6) | $119.99 | Unreal only (.uasset) | yes | **new** | modify-only |
| $20 | Abandoned Factory (Unreal Engine) | Hivemind | [Fab](https://www.fab.com/listings/7add140e-278b-4582-92b7-5401f3f5c3f7) | $99.99 | Unreal (+Unity on Fab) | yes | **new** | modify-only |
| $20 | Abandoned Factory (Unity) | Hivemind | [Unity Asset Store](https://assetstore.unity.com/packages/3d/environments/sci-fi/abandoned-factory-factory-warehouse-industrial-factory-industria-268120) | $49.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | **new** | modify-only |
| $20 | Modular Medieval Town (Unity) | Hivemind | [Unity Asset Store](https://assetstore.unity.com/packages/3d/environments/fantasy/modular-medieval-town-medieval-town-medieval-village-295251) | $79.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | **new** | modify-only |
| $20 | Medieval Furniture Props (Unity) | Hivemind | [Unity Asset Store](https://assetstore.unity.com/packages/3d/props/furniture/medieval-furniture-props-gothic-props-victorian-props-medieval-f-333978) | $29.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | owned (Nov 24 Unity voucher) | modify-only |
| $20 | Modular Wooden Buildings (Unity) | Hivemind | [Unity Asset Store](https://assetstore.unity.com/packages/3d/props/modular-wooden-buildings-modular-house-houses-modular-building-328816) | $49.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | owned (Nov 24 Unity voucher) | modify-only |
| $20 | Glimvale: Modular Stylized Medieval Open World (Unity Asset Store Key) | Hivemind | [Unity Asset Store](https://assetstore.unity.com/packages/3d/environments/fantasy/glimvale-stylized-fantasy-open-world-modular-medieval-town-medie-314617) | $39.99 | .unitypackage (FBX+PNG) | n/a (EULA 2.2.1.1(g)) | owned (Nov 24 Unity voucher) | modify-only |
