> Historical notes from the earlier procedural prototype. The current viewer loads velora-mannequin-faceless.glb and registered GLB garments. See the internship report for the latest asset checks. Earlier claims about missing files refer to the prior prototype.

# 3D fitting system diagnostic

## Audit

- The only 3D source asset is `public/models/female-fashion-base.glb`; there are no gown or accessory GLB/GLTF meshes in the repository.
- The skinned base measures approximately 0.973 × 1.592 × 0.380 metres. Its raw bounds center is offset about 0.100 metres along depth.
- The viewer previously enlarged the character five times while leaving authored preview garments in a different coordinate space. Anchors were literal values repeated inside builders, so waist and neckline attachments drifted relative to the character.
- The face cover was placed over the original face. Camera changes were also dependencies of the full scene construction, causing unnecessary remounts.
- The catalog has 300 entries, but they currently resolve to a small set of generic procedural silhouettes. Those are previews, not individually modeled gowns.

## Changes

- Established a metres-based mannequin reference frame (+Y up, +Z front), body-origin correction, and named landmarks.
- Added a common fitting engine that translates proxy authoring coordinates once, applies per-item position/rotation/scale adjustments, and records a validation result.
- Separated gown and accessory fit registries and added an accessory attachment registry.
- Added developer-only bounds, landmark, and attachment overlays and status reporting. Proxies are reported as warnings; the validator does not claim garment fit from a bounding box.
- Kept the studio's existing 60/40 viewer and styling panel arrangement; camera controls now operate independently from garment construction.
- Converted legacy saved positions to metres when loading and identify units in share links.

## Validation status and limits

The base GLB is a usable rigged mannequin, but the source face is covered with a featureless fitting shell and no hair model is supplied. The garment/accessory entries resolve to procedural proxies and therefore remain warnings. A bounds check can detect missing or degenerate geometry; it cannot certify body intersections, seam alignment, drape, collision-free fitting, material detail, or pose deformation. Production validation requires actual gown/accessory GLBs fitted and weighted to this reference mannequin and checked from front, back, side, and three-quarter views.
