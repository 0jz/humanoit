---
name: humanoit-body
description: Fit editable Humanoit anatomy to photos, drawings, measurements or a 3D proxy. Use for proportions, body blends, torso relief, shoulder and back shape, limb contours and separating pose errors from identity.
---

# Match an editable body

Begin with [reference comparison and section measurements](../humanoit-fitting/SKILL.md). Use [illustrated characters](../humanoit-anime/SKILL.md) for drawing registration and stylized rendering. For a scan, follow [mesh preparation and registration](../humanoit-tripo/SKILL.md). Check combined-fit `reverseGaps` before applying. Arms folded into the torso can look close to the scan in the forward direction while leaving its entire reach uncovered.

## Establish one body across views

1. Pick the primary frame. Hold out a second view or pose. A three-quarter view provides a check on volume but cannot supply a true side contour. Label inferred depths. Hide hair and clothing to inspect the underlying form.
2. In **References**, choose **Body + pose → Auto Align** for compatible views, **Pose only** with Photos to preserve established anatomy, or **Body only** when pose is already correct. Check floor contact, pelvis tilt, shoulder line and wrist positions before changing limb lengths. Lock framing for comparisons.
3. On an editable Creator body, try **Body → Params → Regional identity** before adding blend layers. It can disappear with a file, prior or active layers. Preserve existing layers. Choose **Body → Blend** regions before setting final measurement pins. The first positive weight on a layer captures and releases existing pins.
4. Fit stature and major dimensions in **Body → Params**. Use **Proportions** for broad changes, then **Local contours** for individual sections. Check adjacent sections after each change. **Reset proportions** also clears local contours. Use **Reset section** for a single region.

New proportion edits on a fresh body keep hip width and height independent of low fingers. Older fits and the Anime starter retain their original mapping. If the fingers shift during a hip edit, try **Body → Params → Proportions → Separate hands and hips** on an editable copy. Compare both hands and the hip silhouette before keeping the change. Undo restores the old mapping.

## Choose the correction by the visible error

| Symptom | First controlled test |
| --- | --- |
| Front matches, abdomen projects beyond chest in profile | Compare sternum, upper abdomen and back. Use **Chest forward** for translation, **Rib depth** for thickness, **Upper Torso → Breasts → Projection** for paired front volume, including pectorals. Recheck chest, underbust and waist. |
| Shoulder already wide but too low | In **Local contours → Joint placement**, test **Shoulder cap height** and **Shoulder slope** separately. Compare absolute crest height and both slopes toward neck and arm. Recheck elbows, wrists and **Back & shoulders** with arms raised and lowered. |
| Upper arms look broad but flat | Compare **Arm · Biceps → Depth radius** with inner and outer edges. Check the triceps in profile. If only the lowered pose folds behind the arm, inspect **Pose → Skeleton → Selected joint → Local angles** before reshaping the rest body. |
| Inner thighs cross beneath clothing | Verify stance first. Test **Lower Torso → Glutes → Inner thigh** in small steps. Recheck seat volume, clearance and foot placement in both poses. |
| Abdominal center already deep, transverse rows still soft | Stop increasing **Definition**. Compare clay and final materials under grazing light. Zero tint can leave opaque Studio fabric. A normal map can create shadow without moving the profile. |

## Measure the effect before iterating

For **Back & shoulders**, try Shoulder blade relief, Spinal groove, Lower rib taper or Lumbar fullness independently. Compare the back at several heights. In MCP look up `contour.bladeRelief`, `contour.spineRelief`, `contour.ribSweep` and `contour.lumbarFill` in millimetres. For the chest compare `proportion.ribZ` in mm with `proportion.ribDepth` in percent. These groups require an editable body.

Through MCP, read `humanoit_measurements` and query `humanoit_list_controls` with e.g. `{"ids":["breasts.left.projection","breasts.right.projection"]}`. Use returned units, limits and locks. Send one undoable `humanoit_set_controls` batch with `expected` per change. Compare small opposite probes from the same checkpoint. Body edits can pin measurements and Sculpt edits enable the sculpt stack. Undo between probes. Compare `target`, `fitted` and final `value` in each row’s unit. Posed landmarks are Y-up in mm.

For competing muscle changes, use the [sections CLI](../../scripts/fit/sections.mjs) on corresponding short vertical strips through each row. Match start, direction and physical span. Set `depthAxis` to the outward-positive coordinate. Inspect `valley.pointMm` alongside depth. A peak at the search boundary needs a wider strip. Matching depth alone can leave every crease misplaced.

Reject any visible mismatch even with excellent silhouette overlap. Check skin intersections, stretched or compressed triangles, profile, back and an alternate pose. Restore the requested outfit and inspect again. Distinguish a pose-specific correction, surface treatment and persistent anatomical change in the handoff.
