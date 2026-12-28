// Pure hand-shape classifiers. Input: 21 MediaPipe hand landmarks in 0-1 camera coordinates.

export function isPeaceSign(landmarks) {
  const wrist = landmarks[0];
  const wristDistance = (index) => Math.hypot(landmarks[index].x - wrist.x, landmarks[index].y - wrist.y);
  const indexOpen = wristDistance(8) > wristDistance(6) * 1.12;
  const middleOpen = wristDistance(12) > wristDistance(10) * 1.1;
  const ringFolded = wristDistance(16) < wristDistance(14) * 1.12;
  const pinkyFolded = wristDistance(20) < wristDistance(18) * 1.12;
  return indexOpen && middleOpen && ringFolded && pinkyFolded && landmarkDistance(landmarks, 8, 12) > palmWidth(landmarks) * 0.27;
}

export function isFingerExtended(landmarks, tip, pip) {
  return landmarkDistance(landmarks, tip, 0) > landmarkDistance(landmarks, pip, 0) * 1.12;
}

export function isFingerCurled(landmarks, tip, mcp) {
  return landmarkDistance(landmarks, tip, mcp) < palmWidth(landmarks) * 1.2;
}

export function isPointSign(landmarks) {
  return isFingerExtended(landmarks, 8, 6)
    && isFingerCurled(landmarks, 12, 9)
    && isFingerCurled(landmarks, 16, 13)
    && isFingerCurled(landmarks, 20, 17);
}

export function isRockSign(landmarks) {
  return isFingerExtended(landmarks, 8, 6)
    && isFingerCurled(landmarks, 12, 9)
    && isFingerCurled(landmarks, 16, 13)
    && isFingerExtended(landmarks, 20, 18);
}

export function isThreeFingerSign(landmarks) {
  return isFingerExtended(landmarks, 8, 6)
    && isFingerExtended(landmarks, 12, 10)
    && isFingerExtended(landmarks, 16, 14)
    && isFingerCurled(landmarks, 20, 17);
}

export function isThumbsUp(landmarks) {
  return isFingerCurled(landmarks, 8, 5)
    && isFingerCurled(landmarks, 12, 9)
    && isFingerCurled(landmarks, 16, 13)
    && isFingerCurled(landmarks, 20, 17)
    && landmarkDistance(landmarks, 4, 0) > landmarkDistance(landmarks, 3, 0) * 1.1
    && landmarks[4].y < landmarks[3].y - palmWidth(landmarks) * 0.2;
}

export function classifyInstrumentPose(landmarks) {
  if (isThumbsUp(landmarks)) return "thumb";
  if (isClosedFist(landmarks)) return "fist";
  const extended = [[8, 6], [12, 10], [16, 14], [20, 18]].map(([tip, joint]) => isFingerExtended(landmarks, tip, joint));
  const count = extended.filter(Boolean).length;
  if (count === 1 && extended[0]) return "one";
  if (count === 2 && extended[0] && extended[1]) return "two";
  if (count === 3 && extended[0] && extended[1] && extended[2]) return "three";
  if (count === 4) return "four";
  return "none";
}

export function palmWidth(landmarks) {
  const a = landmarks[5];
  const b = landmarks[17];
  return Math.max(0.025, Math.hypot(a.x - b.x, a.y - b.y));
}

export function landmarkDistance(landmarks, first, second) {
  return Math.hypot(landmarks[first].x - landmarks[second].x, landmarks[first].y - landmarks[second].y);
}

export function isOpenPalm(landmarks) {
  const wrist = landmarks[0];
  const extendedFingers = [[8, 6], [12, 10], [16, 14], [20, 18]].filter(([tip, pip]) => {
    const tipDistance = Math.hypot(landmarks[tip].x - wrist.x, landmarks[tip].y - wrist.y);
    const jointDistance = Math.hypot(landmarks[pip].x - wrist.x, landmarks[pip].y - wrist.y);
    return tipDistance > jointDistance * 1.12;
  }).length;
  const thumbOpen = landmarkDistance(landmarks, 4, 5) > palmWidth(landmarks) * 0.48;
  return extendedFingers >= 3 && thumbOpen && !isThreeFingerSign(landmarks);
}

export function isClosedFist(landmarks) {
  const curledFingers = [[8, 5], [12, 9], [16, 13], [20, 17]].filter(([tip, mcp]) => {
    return landmarkDistance(landmarks, tip, mcp) < palmWidth(landmarks) * 1.12;
  }).length;
  return curledFingers === 4;
}
