/**
 * World convention: metres, +Y up, +Z toward the mannequin's front.
 * Landmarks are calibrated directly from public/models/velora-mannequin-faceless.glb
 * (standing flush on Y = 0, centered on X = 0).
 */
export const MANNEQUIN_REFERENCE = Object.freeze({
  units: 'metres',
  forwardAxis: '+Z',
  upAxis: '+Y',
  height: 1.592,
  bounds: Object.freeze({ width: 0.973, height: 1.592, depth: 0.380 }),
  boundsCenter: Object.freeze([0, 0.796, 0.000]),
  bodyOriginOffset: Object.freeze([0, 0, 0]),
  center: Object.freeze([0, 0.796, 0]),
  shoulders: Object.freeze({
    center: [0, 1.298, -0.080],
    left: [0.165, 1.298, -0.080],
    right: [-0.165, 1.298, -0.080],
    width: 0.330
  }),
  chest: Object.freeze({ center: [0, 1.150, -0.048], referenceY: 1.150 }),
  waist: Object.freeze({ center: [0, 1.020, -0.043], referenceY: 1.020 }),
  hips: Object.freeze({ center: [0, 0.800, -0.075], referenceY: 0.800 }),
  neck: Object.freeze({ center: [0, 1.358, -0.072], baseY: 1.347, topY: 1.421 }),
  head: Object.freeze({ center: [0, 1.545, -0.075], faceCenter: [0, 1.454, -0.052], topY: 1.592 }),
  arms: Object.freeze({
    center: [0, 1.262, -0.079],
    left: [0.155, 1.262, -0.079],
    right: [-0.155, 1.262, -0.079]
  }),
  feet: Object.freeze({ floorY: 0, ankleY: 0.067 })
});
