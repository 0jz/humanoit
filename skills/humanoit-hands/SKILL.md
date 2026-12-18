---
name: humanoit-hands
description: Fit or critique Humanoit hand identities, crossed fingers, wrist poses, raised fingernails and skin against a drawing, photograph or motion reference. Diagnose shape, contact, growth direction and shading.
---

# Fit hands to a reference

Use the [shared fitting workflow and comparison CLI](../humanoit-fitting/SKILL.md) to freeze the source view, preserve the project and compare at matched scale. Label anatomical left and right before assigning controls. A crossed left hand can fill the right side of the picture.

For a working example on a loaded MetaHuman, **Hands → Shape → Hand identity → Open crossed hands study** opens a separate project with paired pose, camera and lighting. Applying **Tapered almond** alone keeps the recipient's gesture by default. Use **Include finger pose** only when transferring the gesture.

## Find the first mismatch

1. **Place the wrists and palms.** Mark each wrist axis, thumb web, knuckle row, bend, pad tip and visible nail root. Identify which hand sits in front at each crossing. Compare the gaps between fingers as carefully as the outline. Check a side view for penetration or floating before changing dimensions.
2. **Separate pose from proportions.** If a tip lands correctly but the bend misses, check MCP, PIP and DIP flexion and axial rotation in **Hands → Pose**. If the bend stays misplaced across views, use **Shape → [finger] → PIP position** or **DIP position** to redistribute length. The thumb has one IP joint. Inspect its base, IP and nail axis together. A hidden thumbnail may need thumb roll before any nail edit.
3. **Measure each finger separately.** In **Hands → Measure**, compare both neutral hands and export the CSV if useful. The mirrored grid reads the left side. Guides follow the pose. For long fingers, divide PIP width by shaft width halfway to the DIP. A correct mean can hide a wide index and a narrow ring finger. Compare each ratio with its own reference section perpendicular to the finger, accounting for foreshortening. Investigate unexplained left/right differences in neutral before accepting the projection.
4. **Make a local correction.** Use Shaft width, PIP width, DIP width and joint bias independently. Try **Palm → Outer palm width** for a gap behind a crossing finger when the knuckles already align. Widening the whole palm moves every fingertip. Check the thumb web from both sides after changing its depth.

## Use the editor through MCP

With control permission, call these tools separately. Repeat the measurement for the right hand. Capture also requires viewport permission.

```js
humanoit_measure_extremity({area:'hands',side:'left'})
humanoit_list_controls({ids:['digits.left.indexPipPosition','digits.left.indexJointWidth','digits.left.indexShaftWidth','hand.left.veinPattern']})
humanoit_capture({focus:'handPair',angle:'triptych',width:1536,height:512})
```

Read `digits[].segmentsMm`, `pipWidthMm`, `midShaftWidthMm` and `pipToShaft`. The ratio is unitless. Null means inapplicable or unavailable. `widthMm` samples the distal segment. Use the slider's returned units and locks. Send a small `humanoit_set_controls` batch with each current value as `expected`, then remeasure. Editing `hand.left.*` enables detailed skin on that side. Use the triptych for alternate views and retain the original matched camera for the primary comparison.

## Inspect the nail before polishing it

- Under **Hands → Shape → Nails**, enable **Raised fingernails**. Exit Wireframe. In MCP, `digits.left.fingerPlates` or its right-side equivalent accepts 0 (off) or 100 (on). Plate adjustments require that side enabled. You can enable it and adjust the plate in one batch. Switching off preserves the settings. Check every plate along its own fingertip, in profile and from below. A convincing front outline can hide a sideways tip, hooked extension or lifted root.
- Check finger rotation and cuticle reach first. **Plate width adjustment** resizes the shell independently of the pad. **Side-to-side tilt** rolls the shell around the growth axis. Avoid steering a tip toward an image landmark with tilt. For one overlong thumbnail, use **Thumb → Free edge adjustment**. Its effective extension in mm is max(0, fingerPlateEdge + thumbNailEdge). Cuticle reach keeps the tip fixed. Lengthwise curve affects the entire side.
- Run **Hands → Measure → Check nail overlap** after changing the pose or extension. It checks other plates and skin in this pose only. It skips the plate's own finger. Inspect the attached bed separately at full detail for skin triangles poking through, daylight under the root and a stale painted rim. Recheck in flexion.
- For implementation work, reuse [the bed fitter](../../src/extremities/finger-nail-fit.js). It registers the terminal bone and fits a straight axis through seven fingertip sections using sidewalls and the dorsal crest. Sample triangle interiors for contact. Exercise [plate seating](../../tests/extremities/finger-plate-seat.test.mjs) and [decoded export](../../tests/extremities/finger-nail-export.test.mjs) when changing the mesh or finish.

## Judge the finish under a second light

For photographs, compare skin-only strips across each visible shaft, excluding borders, nails and occluders. Compare brightness and the change in red minus green from screen left to right. If most gradients run backwards, test fill direction and tint before repainting skin. Check shadow width across each bend. In **Hand surface → Detailed skin**, separate joint relief, pale crests, surrounding warmth and sheen. Reject repeated white tendon stripes, dark carved grooves and smoothness that erases the bends. For drawings, preserve intentional simplification, taper, line spacing and shadow shapes.

For motion, inspect changing contacts and the frames between keys. Reserve some visible nail tips for independent tracking checks. A small projection error leaves hidden depth uncertain. Reopen the saved result and compare the matched view and weakest close-up. **Save current** stores a hand identity. **Save project** retains the arms, camera, lights and full scene. Report any remaining visible discrepancy.
