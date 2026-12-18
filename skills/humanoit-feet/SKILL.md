---
name: humanoit-feet
description: Match or review editable Humanoit foot identities, toes, toenails, insteps, plantar contact and lifted or moving feet against photos, drawings or reconstruction guides. Use humanoit-clothing for shoes, hosiery and accessories.
---

# Fit a foot that holds up through motion

Use the [shared fitting workflow and comparison CLI](../humanoit-fitting/SKILL.md) to protect the project, lock the view and compare original and render privately. Reject any visible miss in the requested style. In a drawing, protect the designed toe rhythm, taper and shadow shapes. In a photograph, inspect skin transitions, contact and nail edges at source scale. Never add photographic detail that contradicts the drawing.

## Find the right problem first

1. Establish anatomical left/right, floor, shoe pitch, weight-bearing areas, camera and shin angle. Include the whole visible shin in the first overlay. A tight foot crop can hide an impossible stance. Register overlapping crops as one view. Use reliable reconstruction depth only where the original supports it. Exclude straps, rings, shoe beds, fused toes and invented ripples. Keep the reference stance separate from the neutral foot.
2. Mark ankle edges, heel tangent, arch, ball, five toe tips, web valleys, nail centers and root-to-tip axes. Compare signed outline offsets at several heights. Track both edges separately. If both move together, adjust position before width. A toe that looks short may need only a sideways shift. Align camera and pose before changing anatomy.
3. Freeze the matched view. Check **Feet → Shape → Edit side**, then **Instep**, **Toe tips** and **Profile**. With an active reference, those buttons focus the feet instead of changing angle. Preserve the reference view and inspect other angles separately. Check the sole and rear too. Label unseen depth as inferred.

## Measure and change one cause

On a loaded MetaHuman body use **Feet → Measure** or call MCP with control access. Repeat for the other side to detect unintended changes.

```js
humanoit_measure_extremity({area:"feet", side:"left"})
humanoit_list_controls({ids:["digits.left.indextoeHeading","digits.left.indextoeTipHeading"]})
```

The report gives rest dimensions in millimetres. Check axial span, maximum width, width at the ball and first-to-fifth MTP span in `overall`. Each of five `digits` has chain length and distal section width and depth. A null section is unavailable. Rest measurements cannot establish posed gaps, pressure or nail seating.

Use exact IDs, units, steps and locks from the live catalog. Send one small `humanoit_set_controls` batch with each last value as `expected`. Remeasure and render the same pose. If a control changes a neighbor or the opposite side, isolate that dependency before adding compensating edits. Check surface edits in Studio shading. On short feet, sole rounding, toe row offset and instep projection can reach safety limits before the slider ends. If an extra step has no visible effect, compare a lower setting and inspect the profile before changing adjacent controls.

| Visible miss | First discriminating test and correction |
| --- | --- |
| Toes look like evenly spaced cylinders | Restore individual widths. Use `toePacking` for identity, `toeGather` for gesture. `toeSpacing` adds spacing in mm. Compare each gap at base, joint and tip. Check contact again after relief. |
| Big toe points correctly but bends wrong at the end | Separate `bigtoeHeading` from `bigtoeTipHeading`. Inspect the inner prominence, tip bias and resting roll. Match unequal margins when present. |
| Dark second joint or a shelf along one side | Temporarily isolate accessories and shadows. Inspect the profile under a moved key. Test `indextoeJointHeight`, `indextoeJointShift`, `indextoeJointTilt` and bend. Raising the entire joint can puff the profile. Check adjacent toe influence. |
| Nail center matches but plate floats or catches glare | Inspect profile during curl. Fit toe rotation first, then root, side margins, arch, seat and free edge. Enable **Nails → Raised nail plates** or set `digits.left.toePlates` (or right) to 100 in the same MCP batch as the adjustments. Setting 0 hides the plates and preserves the settings. Wireframe, hosiery and closed shoes hide the plates. Check the rigid plate and moving fold separately for triangular flaps, red outlines and clipped corners. |
| Matched outlines but wide dark seams | Hold geometry fixed. Vary the key, then isolate `foot.left.toeOcclusion` and `foot.left.nailOcclusion`. Compare width and location of each shadow. Stop rotating toes when nail axes worsen and the gap silhouette already matches. |
| Striped instep or painted veins | Isolate tendon geometry, relief and pigment in turn. Reverse the key to identify doubled ridges. Compare shin, ankle, instep, joint and nail highlights separately. Foot-wide averages can hide opposite errors. |

## Prove support, lift and reuse

- **Lift** changes the display only. Capture before switching to Measure, which cancels Lift. It previews resting curl. Reduced motion can skip intermediate frames. Record or replay the transition for inspection. Check both sides from planted through mid-lift, full lift and return. A fourth toe can cross only in transit. Sample densely around the first failure. Check web folds and neighboring triangles, including the final displaced surface. If smoothing thins a curled toe, localize correction to the fold and recheck clearance.
- In supported motion, enable **Resting toes → Relax in motion**. The list identifies toes held by manual poses, including explicit zero bends. When the intent is to replace those poses, **Free toe bends** clears manual bends, curl and lift on the listed feet in one undoable edit. Animation keys still win. On a fresh foot, turn off **Include toe pose** before applying a preset to avoid importing its locks.
- Check load acceptance, heel rise, toe pivot, deep curl and crossover from the side and rear before long bakes. Keep the knee over plausible support. Compare ankle height, heel spread, contact patch, sliding and rebound at identical frames. Separate neighboring toe pressure from ground contact. A pressure readout alone cannot show compression. Inspect [leg dynamics](../../src/dynamics/engine.js) and [plantar contact](../../src/extremities/foot-contact.js) separately.
- **For custom motion or solver work only**, track zoom and footwear independently. Downweight occluded landmarks. Solve both legs against a shared pelvis over the loaded heel or ball. For proportional spacing, measure each posed surface gap, scale from the untouched baseline, distribute offsets along the local transverse axis and blend through the welded web. Remeasure and back off at crossings. These are prototype methods, outside the stock slider workflow.
- For a requested trim, define the first visible event and verify the decoded first frame on the active origin. A literal timestamp can still show an unwanted shoe exit. For looping motion compare pose, camera, contact and velocity at the seam. Keep the loaded ball planted through a return to a raised heel. Check partial lifts for clipping and preserve saved settings. If the user asks for playback, hand over the working scene promptly.
- Save through **Feet → Shape → Foot identity**. **Include toe pose** defaults on. Turn it off to preserve a recipient's gesture. Resting curl still transfers. Supporting joints, global skin, jewelry and lighting stay separate. Check [identity round trips](../../tests/extremities/foot-presets.test.mjs), reload the actual project and retest the weakest pose. For accessories follow the [clothing skill](../humanoit-clothing/SKILL.md) and check attachment through motion.

Return matched views, the worst detail and the support or lift phase most likely to fail. Report remaining discrepancies and missing evidence explicitly. Passing measurements alone never establish likeness.
