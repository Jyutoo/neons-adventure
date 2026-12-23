/* baby-video.js — 模式A 奶娃演出视频的画布裁切与背景键控（无游戏状态依赖）。
   BABY_VIDEO_CROP 绑定 assets/baby-laugh.mp4 原片（592×1280），更换视频须重新标定。 */
(function (root) {
  'use strict';
const BABY_VIDEO_CROP = { x: 48, y: 304, width: 504, height: 696 };
const BABY_CANVAS_WIDTH = 176;
const BABY_CANVAS_HEIGHT = 243;

function keyBabyBackdrop(context, width, height) {
  const frame = context.getImageData(0, 0, width, height);
  const pixels = frame.data;
  const count = width * height;
  const background = new Uint8Array(count);
  const visited = new Uint8Array(count);
  const queue = new Int32Array(count);
  let head = 0;
  let tail = 0;
  // Enclosed belly and teeth stay opaque; only edge-connected or bottom backdrop is dropped.
  const isBackdrop = index => {
    const offset = index * 4;
    return Math.max(255 - pixels[offset], 255 - pixels[offset + 1], 255 - pixels[offset + 2]) <= 70;
  };
  const enqueue = index => {
    if (!visited[index] && isBackdrop(index)) {
      visited[index] = 1;
      queue[tail++] = index;
    }
  };
  for (let startIndex = 0; startIndex < count; startIndex++) {
    if (visited[startIndex] || !isBackdrop(startIndex)) continue;
    const start = tail;
    let minY = height;
    let touchesEdge = false;
    visited[startIndex] = 1;
    queue[tail++] = startIndex;
    while (head < tail) {
      const index = queue[head++];
      const x = index % width;
      const y = (index / width) | 0;
      if (y < minY) minY = y;
      if (x === 0 || x === width - 1 || y === 0 || y === height - 1) touchesEdge = true;
      if (x > 0) enqueue(index - 1);
      if (x < width - 1) enqueue(index + 1);
      if (y > 0) enqueue(index - width);
      if (y < height - 1) enqueue(index + width);
    }
    if (touchesEdge || minY > height * .7) {
      for (let i = start; i < tail; i++) background[queue[i]] = 1;
    }
  }
  for (let index = 0; index < count; index++) {
    const offset = index * 4;
    if (background[index]) {
      pixels[offset + 3] = 0;
      continue;
    }
    const x = index % width;
    const y = (index / width) | 0;
    const touchesBackdrop =
      (x > 0 && background[index - 1]) ||
      (x < width - 1 && background[index + 1]) ||
      (y > 0 && background[index - width]) ||
      (y < height - 1 && background[index + width]);
    if (!touchesBackdrop) continue;
    const distance = 255 - Math.min(pixels[offset], pixels[offset + 1], pixels[offset + 2]);
    pixels[offset + 3] = Math.round(255 * Math.min(1, Math.max(.2, (distance - 5) / 40)));
  }
  context.putImageData(frame, 0, 0);
}

function drawBabyFrame(video, canvas, context) {
  if (video.readyState < 2 || !video.videoWidth) return;
  const { x, y, width, height } = BABY_VIDEO_CROP;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.drawImage(video, x, y, width, height, 0, 0, canvas.width, canvas.height);
  keyBabyBackdrop(context, canvas.width, canvas.height);
}

  const api = { CROP: BABY_VIDEO_CROP, CANVAS_WIDTH: BABY_CANVAS_WIDTH, CANVAS_HEIGHT: BABY_CANVAS_HEIGHT, keyBackdrop: keyBabyBackdrop, drawFrame: drawBabyFrame };
  root.BabyVideo = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
