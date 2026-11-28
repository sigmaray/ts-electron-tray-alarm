const test = require('node:test');
const assert = require('node:assert/strict');
const { centeredWindowBounds } = require('../../dist/window-bounds.js');

test('centers the preferred window size inside a large work area', () => {
  assert.deepEqual(centeredWindowBounds(
    { x: 0, y: 24, width: 1920, height: 1056 },
    { width: 800, height: 900 },
  ), { x: 560, y: 102, width: 800, height: 900 });
});

test('fits the window to a small work area without placing it outside the display', () => {
  assert.deepEqual(centeredWindowBounds(
    { x: -1280, y: 40, width: 640, height: 480 },
    { width: 800, height: 900 },
  ), { x: -1280, y: 40, width: 640, height: 480 });
});
