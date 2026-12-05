# Complete double-sided 雞中翼 (mid-wing) GLB

This note is for planning how to put a real 3D mid-wing into 燒雞翼 (`BBQChickenWings`). The model is intended to live at `public/models/midwing-complete/midwing-complete.glb`. It is **not wired into the game yet**. The live mid-wing is still the procedural mesh in `src/game/scene/wing.ts`.

Use this document with Antigravity to estimate the integration work. Do not treat the residuals as already fixed.

## 中文摘要

- 來源：[Tripo 模型](https://studio.tripo3d.ai/3d-model/423d653c-e4bb-4a49-bc35-59aad8584e18)。原圖是兩隻中翼（左皮膚、右肉面），Tripo 出嚟嘅背面無紋理。而家合成咗一隻完整雙面、封閉實心網格嘅鮮雞中翼。
- 目標檔案：`public/models/midwing-complete/midwing-complete.glb`（約 505 KB，13,936 triangles，標準 glTF 2.0，無 meshopt / Draco）。
- 遊戲程式未改。而家 `src/game/scene/wing.ts` 仍然係程式生成嘅中翼。
- 厚度已加：Y 約 0.175（早前太扁嗰版約 0.107）。係一隻實心 paddle，不是分開嘅 rim 殼。正面／背面／側視／3/4 已經冇穿窿黑縫。
- 切斷面同關節仲係貼圖圓片，未雕刻出花生形截面同皺關節。側邊 UV 可能仲有少少橫紋。
- 模型長度約 0.40（X 軸）。而家程式版總長約 0.29（`halfLen = 0.145`）。接入時要縮放，唔好當兩個一樣大。
- 產品用詞只可以用：雞中翼／鮮雞中翼／醃製中翼。唔好寫成翼尖、翼槌或者普通「雞翼」當專名。

## Files in this drop

| Path | What it is |
| --- | --- |
| `public/models/midwing-complete/midwing-complete.glb` | The model to load. Standard un-compressed GLB with embedded PBR maps. |
| `public/models/midwing-complete/previews/turnaround-front.png` | Dorsal / skin side. |
| `public/models/midwing-complete/previews/turnaround-back.png` | Ventral / flesh underside. |
| `public/models/midwing-complete/previews/turnaround-three-quarter.png` | 3/4 view. |
| `public/models/midwing-complete/previews/turnaround-side.png` | Side profile — use this for thickness. |
| `public/models/midwing-complete/previews/residuals/turnaround-cut-end.png` | Cut-end close-up. Still a textured disk, not a carved peanut. **Do not treat as a finished sculpt.** |
| `public/models/midwing-complete/previews/residuals/turnaround-knuckle.png` | Knuckle close-up. Still a flat/blurred textured cap. **Do not treat as a finished sculpt.** |
| `docs/midwing-complete.md` | This brief. |

If the GLB or preview PNGs are not on this branch yet, they are ready locally and should be uploaded next (GitHub sign-in required for the binary upload).

## Source

- Tripo Studio (image-to-model, H3.5, 4K PBR): https://studio.tripo3d.ai/3d-model/423d653c-e4bb-4a49-bc35-59aad8584e18
- Input photo: two raw mid-wings on white. Left piece is the skin / dorsal side. Right piece is the fleshy ventral underside.
- Tripo built two separate pieces whose unseen backs had little or no texture. This GLB is a single closed mid-wing with both sides textured, rebuilt as a solid thin volume (not a boolean of the raw high-triangle islands).

## Model specs

- One watertight mesh: **13,936 triangles**, **6,970 vertices**, **504,964 bytes**.
- Standard glTF 2.0 GLB. Three.js `GLTFLoader` should load it without a meshopt or Draco decoder.
- Embedded PBR maps.
- Axis: **Y-up**. Length along **X**. Thickness along **Y**. Width along **Z**.
- Ends: **cut face at −X**, **knuckle at +X**.
- World extents (authoring units, unscaled): about **[0.400, 0.175, 0.212]**.
- Textures:
  - Dorsal: raw skin from the Tripo input photo.
  - Ventral: raw flesh underside from the same photo.
  - Cut end (intended): drawn raw peanut cut (`04-cut-end`) with two ivory cortical bone rings in fibrous pink meat. Currently applied as a bridged disk, not a carved cavity.
  - Knuckle (intended): raw joint tips from the input photo. Do **not** use the cooked / honey-glazed knuckle drawing on this raw 鮮雞中翼. Currently a flat textured cap, not a wrinkled sculpt.
- Look: raw 鮮雞中翼, not cooked.

## Scale vs the current procedural wing

Current `makeMidWingGeo()` in `src/game/scene/wing.ts` uses `halfLen = 0.145`, so the live in-game length is about **0.29** along X.

This GLB is about **0.40** along X. On import, scale it to the live sim (roughly `0.29 / 0.40 ≈ 0.725` on all axes, then confirm against fork, bag, and board). Do not assume 1:1.

`assemblePileWing()` currently scales the procedural mesh by `0.46` for the pile. Whatever replacement you use should keep pile / bag / board proportions consistent.

## How the game uses the mid-wing today

These are the hooks to read before changing anything:

- `src/game/scene/wing.ts`
  - `makeMidWingGeo()` — procedural mid-wing (`BufferGeometry`, vertex colors, no GLB).
  - `assembleMidWing()` — group used for the playable wing.
  - `assemblePileWing()` — smaller pile / bag wing.
  - `paintMidWing()` — **per-vertex cook / char / heat**. It recolors vertices and slightly morphs positions as the wing cooks. This is the main integration risk: a static PBR GLB will not automatically pick up that cook ramp.
- `src/game/scene/stall.ts` — imports `assembleMidWing`, `makeMidWingGeo`, `paintMidWing` and owns `this.wingGeo`.

This drop does **not** change those files. Leave the procedural path working until there is an estimated, reviewed plan.

## Product and anatomy constraints

- Mid-wing only. No wing tip, no drumette.
- Flat, meaty, dual-lobe / peanut paddle with a mid-groove between two parallel bones (ulna thicker than radius).
- Cut end is a peanut / figure-8 face with **exactly two** ivory cortical bone rings flush in fibrous pink meat. Not ham-ring concentric circles, not PVC hollow tubes, not four bones.
- Knuckle is a wrinkled joint, not a smooth rubber ball.
- Product words only: **雞中翼** / **鮮雞中翼** / **醃製中翼**.
- Do not rebuild it as a sausage, brick, or loaf.

## Known residuals (honest)

The front, back, side, and 3/4 previews are the current look. Good enough to plan integration, not a finished hero mesh.

1. **Silhouette-driven solid loft**, not a full retopo of the original Tripo sculpt.
2. **Thickness.** Earlier revisions were too flat (Y ≈ 0.107). Current Y ≈ 0.175. Keep this meaty paddle; do not flatten it again.
3. **End caps are not carved.** Cut bones and knuckle are textured disks. A head-on cut should still show a clear peanut with two bone rings as geometry, and the knuckle should read as a raw wrinkled joint.
4. **Edge UVs** can show some horizontal banding on the side blend.
5. **Cooking is unsolved.** The live wing cooks by vertex color and morph in `paintMidWing()`. This GLB is a raw PBR mesh. Integration needs a plan for raw → cooked → char without inventing a cooked texture that fights the product look.
6. **Not in the running game.** Do not silently replace `makeMidWingGeo()` until the scale, fork skewer, pile, and cook path are estimated and reviewed.

## Suggested questions for the estimate (not a prescription)

- Load `midwing-complete.glb` with `GLTFLoader` and swap it into `assembleMidWing` / the pile, or keep the procedural mesh behind a flag until the look is approved.
- Uniform-scale to the current ~0.29 length and keep Y-up, cut at −X, knuckle at +X.
- Decide how cooking, charring, glaze, and fork piercing work on a textured mesh instead of vertex-colored geo.
- Leave product copy and mid-wing anatomy as above.
