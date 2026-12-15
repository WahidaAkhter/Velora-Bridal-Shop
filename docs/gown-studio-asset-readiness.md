> Historical notes from the earlier procedural prototype. The current viewer loads velora-mannequin-faceless.glb and registered GLB garments. See the internship report for the latest asset checks. Earlier claims about missing files refer to the prior prototype.

# Gown studio 3D asset readiness

The interactive studio uses the GLB at `public/models/female-fashion-base.glb` for its base character. The viewer applies a fitting material and featureless face cover. It currently has no 3D hair asset. Gown and accessory selections change procedural proxy geometry and colour through the shared metric fitting system.

The repo does not currently contain production gown or accessory GLB/GLTF assets. The catalog in `src/data/gownStudioAssets.js` records which options have procedural preview geometry and their attachment anchors. The current preview meshes respond to selection, but they do not reproduce a particular product's lace map, embroidery, seams, fabric drape or made-to-measure fit. Accessory compatibility is a silhouette rule, not a verified garment pattern check.

## Assets needed for production fitting

- A licensed, production quality adult fashion model with a clean humanoid skeleton, named head, neck, shoulder, upper arm, forearm, waist and hip anchors, and facial/hair materials. The included base GLB should be replaced only after the replacement skeleton and body scale are checked against the studio coordinates.
- One fitted GLB per sellable gown, with material slots for fabric, lace and embellishment; supported colour values; silhouette and size metadata; and a tested waist/body alignment.
- Separate, garment-specific sleeve, veil, belt, overskirt, cape, neckline, jewelry and other accessory models, with an attachment anchor and compatibility list for each.
- For accessories that deform with a pose, skinned meshes bound to the model skeleton. Static geometry is suitable only for rigid pieces that stay at a fixed anchor.

Until those assets are supplied, the studio labels its view as an illustrative 3D preview and keeps the product photography in the catalog as the product reference. No procedural preview is represented as the final boutique garment.
