> Historical notes from the earlier procedural prototype. The current viewer loads velora-mannequin-faceless.glb and registered GLB garments. See the internship report for the latest asset checks. Earlier claims about missing files refer to the prior prototype.

# Garment and accessory fitting validation

## Mannequin reference

The rigged base mesh bounds are approximately 0.973 m wide, 1.592 m tall, and 0.380 m deep. Coordinates use metres, +Y up, and +Z front. The proxy fit uses named shoulder, chest, waist, hip, neck, head, back, and arm landmarks. Circumferences are not asserted because the source is not a calibrated body scan.

## Built-in gowns

| Gown | Fit profile | Geometry | Status |
| --- | --- | --- | --- |
| Lissy | A-line | Procedural proxy | WARNING — no garment GLB |
| Ward | A-line | Procedural proxy | WARNING — no garment GLB |
| Osha | Ball | Procedural proxy | WARNING — no garment GLB |
| Wendall | A-line | Procedural proxy | WARNING — no garment GLB |

All other catalog gowns currently use generic profile proxies and also require individual production garment GLBs before they can pass fitting validation.

## Accessory inventory

All 13 catalog accessory options remain procedural proxies with an attachment category and a metric default transform. None has a production 3D asset; all remain WARNING:

| Category | Options |
| --- | --- |
| Belts | crystal-belt, mikado-bow |
| Veils | cathedral-veil, fingertip-veil |
| Sleeves | lace-sleeves, opera-gloves |
| Capes | bridal-cape, silk-scarf |
| Overskirts | tulle-overskirt, satin-overskirt |
| Neck | pearl-necklace |
| Jewelry | pearl-drop-earrings |
| Bodice | bridal-corset |

## What the current validator checks

It records item bounds, finite/non-zero geometry, selected attachment metadata, and whether the source is a production asset or a proxy. It does not perform mesh-to-mesh collision, fit garment seams, validate cloth simulation, or guarantee every angle is intersection-free. No asset can receive a production PASS until fitted source meshes and collision/fit checks are available.
