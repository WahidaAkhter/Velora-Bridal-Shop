import { MANNEQUIN_REFERENCE } from './MannequinReference';

const anchors = {
  head: MANNEQUIN_REFERENCE.head.center,
  earrings: MANNEQUIN_REFERENCE.head.faceCenter,
  neck: MANNEQUIN_REFERENCE.neck.center,
  shoulders: MANNEQUIN_REFERENCE.shoulders.center,
  shoulder: MANNEQUIN_REFERENCE.shoulders.center,
  leftShoulder: MANNEQUIN_REFERENCE.shoulders.left,
  rightShoulder: MANNEQUIN_REFERENCE.shoulders.right,
  chest: MANNEQUIN_REFERENCE.chest.center,
  waist: MANNEQUIN_REFERENCE.waist.center,
  hip: MANNEQUIN_REFERENCE.waist.center,
  hips: MANNEQUIN_REFERENCE.hips.center,
  back: [0, 1.24, -0.165],
  arms: MANNEQUIN_REFERENCE.arms.center,
  leftArm: MANNEQUIN_REFERENCE.arms.left,
  rightArm: MANNEQUIN_REFERENCE.arms.right
};

export const getMannequinAnchor = (name) => anchors[name] || [0, 0, 0];
export const MANNEQUIN_ANCHOR_NAMES = Object.freeze(Object.keys(anchors));
