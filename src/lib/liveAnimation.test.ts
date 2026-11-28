import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAtmosphereForTrope,
  getCameraKeyframe,
  getEpisodeTimecode,
  getRevealedWordCount,
  interpolateCameraTransform,
} from './liveAnimation';
import { SEED_DRAMAS } from '../data/seedDramas';

test('getAtmosphereForTrope maps tropes to expected live visual presets', () => {
  assert.equal(getAtmosphereForTrope('Secret Billionaire'), 'rain-bokeh');
  assert.equal(getAtmosphereForTrope('CEO Contract Marriage'), 'architectural-rays');
  assert.equal(getAtmosphereForTrope('Heirloom Betrayal'), 'amber-embers');
  assert.equal(getAtmosphereForTrope('Second-Chance Rivalry'), 'stage-spotlight');
});

test('getCameraKeyframe and interpolateCameraTransform compute smooth transforms', () => {
  const push = getCameraKeyframe('Tight close-up on glass', 0);
  assert.equal(push.motion, 'push-in');
  const startTransform = interpolateCameraTransform(push, 0);
  const endTransform = interpolateCameraTransform(push, 1);
  assert.match(startTransform, /scale\(1\.0200\)/);
  assert.match(endTransform, /scale\(1\.1500\)/);
});

test('getRevealedWordCount reveals words progressively and finishes before beat end', () => {
  const sentence = 'You told the board I walked out on the merger.';
  assert.equal(getRevealedWordCount(sentence, 0), 1);
  const mid = getRevealedWordCount(sentence, 0.4);
  assert.ok(mid > 1 && mid < 10);
  assert.equal(getRevealedWordCount(sentence, 0.8), 10);
  assert.equal(getRevealedWordCount(sentence, 1), 10);
});

test('getEpisodeTimecode formats elapsed and total episode duration', () => {
  const ep = SEED_DRAMAS[0].episodes[0];
  const tcStart = getEpisodeTimecode(ep, 0, 0);
  assert.equal(tcStart.totalSec, 14);
  assert.equal(tcStart.formatted, '00:00 / 00:14');

  const tcMid = getEpisodeTimecode(ep, 1, 0.5);
  assert.equal(tcMid.formatted, '00:07 / 00:14');
});
