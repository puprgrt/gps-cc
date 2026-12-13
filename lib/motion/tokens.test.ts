import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOTION_DURATION,
  TRANSITION_PRESETS,
  ENTRANCE_VARIANTS,
  getMinimalVariants,
  resolveTransition,
  sanitizeMotionMode,
} from './tokens';

test('motion durations match enterprise command center timing standards', () => {
  assert.ok(MOTION_DURATION.micro >= 0.12 && MOTION_DURATION.micro <= 0.18);
  assert.ok(MOTION_DURATION.hover >= 0.15 && MOTION_DURATION.hover <= 0.2);
  assert.ok(MOTION_DURATION.dropdown >= 0.18 && MOTION_DURATION.dropdown <= 0.25);
  assert.ok(MOTION_DURATION.modal >= 0.22 && MOTION_DURATION.modal <= 0.32);
  assert.ok(MOTION_DURATION.morph >= 0.25 && MOTION_DURATION.morph <= 0.4);
  assert.ok(MOTION_DURATION.page >= 0.18 && MOTION_DURATION.page <= 0.28);
});

test('getMinimalVariants collapses displacement and keeps instant opacity', () => {
  const minimal = getMinimalVariants(ENTRANCE_VARIANTS.fadeUp);
  assert.deepEqual(minimal.hidden, { opacity: 0 });
  assert.deepEqual(minimal.visible, {
    opacity: 1,
    transition: TRANSITION_PRESETS.instant,
  });
});

test('resolveTransition returns zero duration when minimal mode is active', () => {
  assert.deepEqual(resolveTransition(TRANSITION_PRESETS.modal, true), TRANSITION_PRESETS.instant);
  assert.equal(resolveTransition(TRANSITION_PRESETS.modal, false), TRANSITION_PRESETS.modal);
});

test('sanitizeMotionMode normalizes unknown values safely', () => {
  assert.equal(sanitizeMotionMode('minimal'), 'minimal');
  assert.equal(sanitizeMotionMode('standard'), 'standard');
  assert.equal(sanitizeMotionMode('invalid'), 'standard');
  assert.equal(sanitizeMotionMode(null), 'standard');
});
