# A fast editable cut from a portrait

Open the actual image. Describe the part, face opening, which ear shows, fringe, bend spacing, front ends and back separately. Pick structural paths before matching color. Use a new private folder outside Git. Start a wall clock before reading the photo when measuring speed. Record first render, last render, number of trials and defects separately.

## First draft

Use the package's Node dependencies. The optional photo step uses Python with MediaPipe Tasks, NumPy, Pillow and already installed local face landmarker and hair segmenter models. No downloads or services. Respect the terms of your inputs. Set H to a private study directory. Use the actual paths supplied for the models.

~~~sh
"$PY" -B scripts/fit/photo-hair.py "$PHOTO" "$FACE" "$HAIR" "$H/scan"
~~~

Open scan/mask.png beside the photo. Check the bangs, pale wisps, shirt and tips. Edit a **copy** of scan/design.json. The scanner estimates lengths, side widths, lift and three sRGB swatches. It guesses crop, bob or layers from length. **Choose family, tuck, part, fringe, wave and root length yourself.** Keep highlights out of the base, check the result under studio lights. If the mask loses the ends, correct ends AND remove or correct bad rows. A cut-off photo provides no end measurement.

Without models, write a small design by hand. For example:

~~~json
{"family":"waves","name":"Chestnut study","part":11,"fringe":"open","tuck":"right","ends":[-246,-235],"backEnd":-249,"wave":13,"period":131,"color":"#503428","rootColor":"#301d17","rootLength":19,"accent":"#946447","front":[[80,-79,83],[0,-106,105],[-130,-122,120]],"profile":[[60,-106,94],[0,-116,90]]}
~~~

Only include measured rows. For a single portrait omit profile and treat the back as inferred. Start with a fresh destination for each attempt.

~~~sh
node scripts/fit/design-hair.mjs "$H/design.json" "$H/v1"
node scripts/fit/preview-hair.mjs "$H/v1/style.hair" "$H/v1/views.png" http://127.0.0.1:5848
~~~

Preview needs the trusted local Humanoit dev:backend URL, Chrome and installed character package. Supply the actual port. It opens a temporary isolated QA editor on a standard character, imports the archive and captures the settled front, oblique and profile. Never use a paired user tab for this script. For a running wizard use the advertised MCP tools below on the correct project. Review the actual target after any head or outfit changes.

## Design controls

- Choose **bob** for a turned-in jaw cut, **straight** for a long fall, **layers** for staggered tips, **waves** or **curls** for periodic variation, **crop** for a short sweep. **ponytail**, **bun** and **braid** are gathered starting structures. Inspect the tie, back and nape independently. A braid suggests woven bundles. Check crossings closely.
- Millimetres from the scalp center. In an upright front photo estimate pixels/mm from the outer eye corners divided by 92. Set the origin at their midpoint about 9 mm above eye level. Positive X goes to viewer right, Y up, Z toward the nose. Independently scale a side image. Use ear position as an approximate depth origin. Align on the target head for precision.
- **part** X −48…48. **fringe** open, wispy, blunt or curtain. **tuck** none, left, right or both, by visible ear in front. **ends** [left Y,right Y] and **backEnd** are signed heights for hanging locks. Use below −75 for loose hair. **lift** 0…40, **spread** −12…40, **forward** −40…50. **wave** amplitude 0…32 and **period** 55…300. All in mm. Gathered and crop cuts have their own routing. **seed** fixes variation.
- **front** rows [Y,left X,right X], **profile** [Y,back Z,front Z], at most 32 per view. Include temples, ears, jaw and lower waves. The fitter moves existing cross sections independently. The report gives signed edge errors in mm, candidate minus target. A missing row costs 50 mm per edge. Zero without rows means unmeasured. These are pre-contact estimates. Check both actual images before accepting. A good outline can hide the wrong direction, an exposed scalp or a closed ear gap.
- Read report.json for exact names. Add **locks** entries with name, width, depth, points and optional pin. Use an existing name to replace one route, or a new name for a tendril. Explicit paths are protected from the outline fit. Use **omit** with exact names to remove unwanted paths. See [path coordinates](author.md). For a crossing supply independent depth changes. For major variation work on paths.locks.json and regenerate using author-hair.mjs. Keep the original design and finished archive. Rebuilding the base changes guide ownership and resets brush work.
- **color**, **rootColor**, **accent** use #RRGGBB. Set **rootLength** 0…100 mm to show regrowth. **gloss** 0…100. Differentiate a shadow from pigment. A material pass cannot fix missing waves.
- Inspect reference and render at the same face scale. Compare center opening, outer contours, individual turns, contact and lengths. Correct one structural cause, rerender, retain the better pair. Keep the final archive private. Current uncatalogued strand-only outputs carry the editor's research-only restriction. Do not override it.

## Paired editor

When advertised, use humanoit_design_hair with {"design":{"family":"bob","part":8}} to compute a proposal. Inspect groups and signed residuals. It leaves the project alone. After checkpointing, apply with humanoit_apply_hair_design and the returned proposal token. Re-propose after changes. Capture the actual head triptych and a wider shot for long hair. Only the coordinator writes during a wizard run. Never treat the numerical estimate or the QA mannequin as approval.

### Refine without rebuilding

- **opening** −15…26 mm moves the face-framing sweep sideways and back. **turnIn** −16…36 mm rolls the last section inward on loose hair. Negative values flick the ends outward. Use these before replacing many paths. For a dark bob try opening 15 and turnIn 23. Tune **width** 30…210, **strandDepth**, **frizz** and **tipFullness** 0…100 after checking geometry.
- Explicit lock overrides accept **weight**, **tint**, **rootLength** and **stagger** as in the path guide. Maximum 128 groups total including surviving generated paths. Use short designs in MCP and keep the whole request below 64 KiB. Null residuals mean a missing edge. Check that the shorter side really reaches the row before extending it.
- A live proposal is single use. Send `humanoit_apply_hair_design` with `{"proposal":"P"}` then `humanoit_fit_hair_groups` with `{"revision":"R","groups":["Left frame 1"],"adjust":{"lower":-5,"forward":8}}`. Use the actual returned P, R and names. Omit groups for all. Refresh R after every successful group edit. Width, lower, crests and depth are relative percentages. Crown, part, front, drop and forward are mm. Inspect a stale result before replacing anything. Never pass a wizard revision or a hairstyle-list revision here.
- For New Human use the approved hair-front and hair-side images. Give the coordinator a compact design. The coordinator publishes the settled comparison using `humanoit_wizard_publish` with the current wizardId, revision, nodeId "hair", slot "fit-preview" and capture {}. Read back the matched sheet. Use additional angles only to diagnose. Respect the user's approval, active node and asset terms.

### Measure the settled preview

~~~sh
"$PY" -B scripts/fit/photo-hair.py "$PHOTO" "$FACE" "$HAIR" "$H/check1" --review "$H/v1/design.json" "$H/v1/views.png"
~~~

Inspect both masks. Review review.json for shared and missing rows, left/right errors and tip deltas. Positive means farther right or higher. The scale assumes 92 mm between the outer eye corners, so values are estimates. Compare trials over common rows and report missing coverage. If registration is sound, try the new check1/design.json in a fresh folder. It corrects modest edge and tip errors. It cannot diagnose an incorrect part, hidden locks or a wrong family. Keep the previous candidate when the side view or the interior gets worse.

For Wizard, use the original 2400 × 2400 Hair fit-preview sheet and the design that produced the fitted result. The script measures the approved and fitted front panels. Still inspect the profile pair on the unmodified sheet and show the whole sheet for review.

~~~sh
"$PY" -B scripts/fit/photo-hair.py "$SHEET" "$FACE" "$HAIR" "$H/check-wizard" --wizard "$H/v1/design.json"
~~~

### Check sides before accepting a width match

Trace each outside edge and each edge against the face from temple to eye, cheek and jaw. Check whether many strands change direction together. Compare the same heights on the reference. A low mean over shared rows can hide a visible dent, missing coverage or a bend inside the hair.

- In `review.json` read `warnings` and all four `contours`. Positive radial errors mean farther from the face center on either side. The check samples every 10 mm. At each center it compares the inward offset from the line joining points 40 mm above and below with the same offset in the reference. `excessDipMm` reports the largest extra inward bend. At 3 estimated mm the script flags it for inspection. An incomplete window or missing edge needs manual review. Bangs, asymmetric cuts, different face shapes and mask errors can affect this check.
- For a smooth fall use bob or straight with wave 0…4. Keep actual waves and tucks when present. If the silhouette matches and the opening closes at cheek level, increase **cheek** (−15…18 mm) on the generated frame before changing overall width. The review proposes this adjustment only for an open, untucked straight fall with consistent errors on both sides. For a one-sided defect adjust the named frame paths. Recheck the settled profile and nape.
- If a crease remains inside both contours, compare a diagnostic copy with the front rows omitted. A bend that disappears points to outline fitting. If it remains, inspect the generated paths, ear routing and head contact. Never accept a numerical improvement that introduces a new wave.
- **variation** 0…1 adds seeded strand separation and fuller tips. Generated bobs default to 0.75. Other families and explicit paths default to zero. Set it per path for an override. Adjust it after fixing the shape.

## Curl locks

Identify the first bend, how many turns each visible lock makes, which ends turn in, and which roots stay smooth. Compare the approved front and profile after shoulder contact. Explicit paths override family, wave, period, turnIn and silhouette fitting. Check proposal warnings. Use one of the following routes for a coherent curl.

- **Current project.** Checkpoint. Call `humanoit_list_hairstyles` for `current.revision` and `current.groups`. With file access and playback paused, call `humanoit_curl_hair` with the example below. Use exact group names for a local edit, or omit groups and use zone all, sides, back or fringe. Zones select scalp regions. Unnamed short locks ending above −55 mm are protected by default. Name a short lock explicitly to curl it. The result returns the new `current`, the changed group count and the count with limited resolution.
- **New design.** Set the same `curl` object on the design for `humanoit_design_hair` or design-hair.mjs. The curl pass runs after outline fitting and can change explicit paths. Recheck residuals. The exported paths already include the curl.
- **By hand.** Hair → Edit hairstyle → Curl locks. Choose Section and Lock group, adjust the preset, then Apply curls. Undo before another trial. The older Curl slider varies guides independently.

~~~json
{"expected":"CURRENT_REVISION","zone":"all","curl":{"preset":"hollywood","radius":13,"pitch":126,"start":0.47,"phase":125,"direction":"mirror","tip":0.92,"roll":20,"flatness":0.24,"variation":0.2,"keepLength":true}}
~~~

Presets are blowout, hollywood, beach, ringlets and coils. Radius and pitch are mm. Pitch is guide length per turn. Start is the fraction left smooth, 0–0.94. Phase in degrees sets the end of the turn. Direction is mirror, reverse, left or right. Flatness 0–1 changes a round helix to a planar wave. Tip 0–2 scales the final radius. Roll −35…45 mm turns ends out or in and lifts them. Variation 0–1 offsets whole locks. Keeping length shortens the hanging reach. Fine coils may need shorter locks because the editor samples 24 stations. The tool increases overly tight pitch and reports how many groups it limited.

**Every live call adds another curl.** Undo or restore the checkpoint before comparing settings. List again after any manual edit. Inspect the settled profile for a straight tail, crossing ends or collar clipping. Adjust roll and phase on the back group separately if needed. Keep visual approval with the user.

### Measure curls locally

The browser and MCP curl controls work without external binaries. For image measurements use a trusted local build of the [Apache-2.0 GroomLab core](https://github.com/thekesslereffect/groomlab/tree/596391487a37e20f6216fed06666a637609be96e) (0.55.0). Use private paths outside Git for source, build and output. Read the upstream build and third-party notices. On macOS with CMake, Ninja and a C++17 compiler, build once or reuse an existing matching portable static build.

~~~sh
cmake -G Ninja -S "$SRC" -B "$BUILD" -DCMAKE_BUILD_TYPE=Release -DGROOMLAB_USE_TBB=OFF -DGROOMLAB_BUILD_TESTS=OFF -DGROOMLAB_BUILD_BLENDER_HELPER=OFF -DGROOMLAB_BUILD_PYTHON=OFF -DGROOMLAB_BUILD_CAPI=OFF -DGROOMLAB_BUILD_ALEMBIC=OFF -DGROOMLAB_BUILD_ARNOLD=OFF -DGROOMLAB_BUILD_PROCEDURAL=OFF -DGROOMLAB_BUILD_RENDERMAN=OFF
cmake --build "$BUILD" --target groomlab_core
sh scripts/fit/build-curl-probe.sh "$SRC" "$BUILD" "$H/probe"
"$PY" -B scripts/fit/photo-hair.py "$SHEET" "$FACE" "$HAIR" "$H/check-curl" --wizard "$H/v1/design.json" --curl-probe "$H/probe/curl-probe"
~~~

Use the original Hair fit-preview sheet. With a single portrait or --review triptych only the front is scored. Read curls.json for direction swing, periodic share, image wavelength and warnings. These are estimates from the mask, sensitive to lighting, crop, fine texture and view. Compare the same crops. If supported, curl-trial.json is a separate suggestion retaining the original design. Its settings are bounded heuristics. Test them on a copy. Never apply directly from a score. No automatic suggestion means review the evidence manually. Keep the executable local and do not redistribute a linked binary without reviewing its dependencies.
