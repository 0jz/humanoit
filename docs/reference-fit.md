# Fit a body to reference photos

Open **References** on an editable MetaHuman body. Add front, side and back photos of the same pose. Use the side view to check depth. Check the floor, scale and lens on each photo first. A camera you have set stays fixed during fitting. For best results keep the arms clear of the torso and use the same camera height across views.

1. Under **Body → Params**, pin measurements you want to keep. Auto Align can refine measurements labelled **Auto** on the next run. Moving one of those sliders makes it a manual pin. Older projects keep every saved measurement target as a pin because the file does not identify its source. **Clear pins** releases manual targets.
2. Enable **Apply Humanoit sculpt** under **Body → Sculpt** for the full contour pass. **Body profile** separates waist position, lumbar arch, upper thigh position, the seat transition, shoulder position and attachment, and the nape. A pinned measurement constrains the underlying Creator body. Sculpt can still change the visible contour and the final tape reading.
3. Choose **Body + pose** and click **Auto Align**. The fitter checks all usable body views even when a single photo fills the viewport. Choose **Body only** to keep the current pose. Use **Outline** on its own to inspect the current registration without fitting.
4. Read **Fit details** before refining. Each percentage measures the overlap of projected body and photo masks divided by their union. Green dots are within 4 mm at model scale. Red dots fall outside the photo, blue dots inside. Grey dots lack a reliable edge. The millimetres describe projected gaps. Clothing, cropped limbs and camera differences limit their accuracy.
5. Click a colored dot for the controls that affect that region, or drag along the comparison line for a proposed change. The white dots preview the new contour. Adjust the sliders to see the effect in every view. Values show changes from the current body. **Apply** creates one undo step. **Discard** leaves the project unchanged. A loss of more than 0.2 percentage points in any checked view or broken foot support blocks the preview from being applied.

Check the shoulders from above and inspect seated or deeply bent poses before rigging. A hand pointing into the camera can obscure the neck. Use **Body → Sculpt → Landmark offsets → Palm thickness** with an unoccluded reference when judging hand depth.

## Fitting a standing character drawing

Choose **Anime** in the viewport or under **Body → Params** on an editable MetaHuman character. The body controls are shared across preview styles. The additional proportions and local contours change the rest mesh after the underlying Creator measurements, even with **Apply Humanoit sculpt** off. Proportions also move joint centres. Creator targets stay pinned, but the final dimensions can change.

1. Add full-length drawings on plain light backgrounds. Leave margins around the figure. Use a left-facing profile and a straight front or back view with visible space between the arms and waist.
2. Enable **Anime face rig** to use the illustrated head in the preview and the outline measurements. This is an authored face that follows the fitted head scale and head joint. The fitter does not infer a new identity from the drawings. Use **Pose face** to edit gaze, lids, brows, smile, purse and jaw.
3. In **References**, choose **Body + pose** and click **Auto Align**. The fitter estimates one standing body and stance across the views. **Body only** keeps the joint angles and gestures, so start with a similar stance. The drawing solver measures horizontal sections, refines the projected outlines and checks foot support and folded rest triangles. Hand and foot passes use smaller regions so a better torso cannot hide a worse hand.
4. **Calibrate drawing views** allows the fitter to register a sheet and estimate separate Side and Back cameras. A little pitch or perspective can explain a second foot or a hidden toe. These are estimates. Turn calibration off to hold the current framing. An existing manually adjusted camera is preserved. Use default orthographic views when making the initial measurements.
5. For a standing character with a different arm position in profile, use **Side arm pose** or **Shared pose** on the Side image to compare. The alternate arm and finger rotations belong to that reference alone. The shared pose remains in the main viewport and exports. When posing, animating or using fitted garments the editor shows the shared pose.
6. Check **Fit details**. The percentages measure projected foreground intersection divided by union. Compare whole views, body regions, hands and fingers separately. A dash means that region could not be measured reliably. Two dimensions cannot specify hidden depth, finger contacts, individual toe lines or the exact back curvature behind the arm. Inspect the intermediate angles and new poses too.
7. Refine **Body → Params → Proportions** or **Local contours**. Under **Back & shoulders**, the controls shape the spine, shoulder blades, lower ribs and lumbar curve. Automatic depth estimates use cross sections of the mesh, constrained by visible silhouettes. **Reset section** clears the selected group. **Reset proportions** clears proportions and local contours. Use **Undo** to revert a whole fit, including its pose and calibration.

## Preview settings

Open **Viewport settings → Render pipeline** or **Style → Scene**. Both show the same list as the controls below the preview. Click **Settings** or the sliders icon beside the active pipeline. Changes preview immediately. **Apply** creates one undo step. **Cancel** or Escape discards the draft. Each pipeline retains its own project settings. A fresh preset inherits the current preview settings and supplies its own face. Opening a saved project restores that project’s settings.

- **Realistic** uses the studio materials and the Creator portrait. Adjust exposure and the gains for the scene lights.
- **Anime** uses a directional studio light, a softer counterlight, separate shadow bands, face and back shading, highlights and line controls. Set light direction and height independently of the camera. **Line weight** changes the outer contours. **Inner lines** adjusts the ear folds and fabric border.
- **Clay**, **Wire** and **Rig** inspect the underlying Creator mesh and skeleton. They have separate material, edge and joint controls.

The illustrated portrait and shader are preview features. Native GLB and OBJ export use the underlying Creator head. The shaped body remains editable when switching pipelines.

### Checking Anime shading

1. Orbit above the brow and below the chin with the light fixed. The contour should stay on the skull and ear silhouettes. Leave **Inner lines** unchanged and reduce **Line weight** to identify stray contour strokes. A surface nearly parallel to the view may be inside the face, such as the bridge of the nose.
2. Hold the camera still and sweep **Light direction** left and right. The broad cheek and shoulder shadows should move. Local hollows retain a smaller contact shadow. **Face shading** requires the illustrated rig. The face mask ends at the temples so the rear skull receives the studio light.
3. Open the jaw and rotate the head. The throat shadow follows the jaw across the join. Check a three-quarter rear view in both Anime and Clay to distinguish the shoulder-blade shape from the shader. **Back shading** adjusts lighting. **Local contours → Back & shoulders** changes geometry. In extreme bends the illustrated head may shift several centimetres to preserve neck clearance.

The [MeshBites shader walkthrough](https://www.youtube.com/watch?v=mmLk_pSW71c) covers [lighting masks](https://www.youtube.com/watch?v=mmLk_pSW71c&t=1618s), [moving shadows](https://www.youtube.com/watch?v=mmLk_pSW71c&t=1703s) and [face shading](https://www.youtube.com/watch?v=mmLk_pSW71c&t=2077s). Humanoit uses a procedural portrait and projected contours in its WebGL renderer.

### Adding a pipeline

To add a pipeline, register its stable ID, picker value, fields, defaults and preview hook in [preview-pipelines.js](../src/studio/preview-pipelines.js). Connect the resolved settings to its renderer. The same schema drives the picker, dialog and saved settings. Keep live draft overrides separate from the project model and use the same settings in comparison views.
