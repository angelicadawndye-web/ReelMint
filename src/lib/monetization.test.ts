import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCashoutBreakdown,
  calculateCreatorNetCents,
  calculateViralSurgeEarnings,
  computePortfolioMetrics,
  formatCompactViews,
  formatUsd,
  validateCashoutRequest,
} from './monetization';
import { SEED_DRAMAS, SEED_LEDGER } from '../data/seedDramas';

test('calculateCreatorNetCents splits 85% to creator and 15% platform fee', () => {
  const result = calculateCreatorNetCents(200);
  assert.equal(result.grossCents, 200);
  assert.equal(result.netCreatorCents, 170);
  assert.equal(result.platformFeeCents, 30);
});

test('calculateCashoutBreakdown applies 0% fee for standard and 1.5% for instant', () => {
  const standard = calculateCashoutBreakdown(5000, 'standard');
  assert.equal(standard.feeCents, 0);
  assert.equal(standard.netDepositCents, 5000);

  const instant = calculateCashoutBreakdown(10000, 'instant');
  assert.equal(instant.feeCents, 150);
  assert.equal(instant.netDepositCents, 9850);
});

test('validateCashoutRequest enforces connection, minimum $10, and balance ceiling', () => {
  assert.equal(validateCashoutRequest(2500, 5000, false).valid, false);
  assert.equal(validateCashoutRequest(999, 5000, true).valid, false);
  assert.equal(validateCashoutRequest(5001, 5000, true).valid, false);
  assert.equal(validateCashoutRequest(0, 5000, true).valid, false);
  assert.deepEqual(validateCashoutRequest(2500, 5000, true), { valid: true });
});

test('calculateViralSurgeEarnings computes ad RPM plus organic episode unlocks', () => {
  const surge = calculateViralSurgeEarnings(10000, 199, 3);
  assert.equal(surge.adRevenueCents, 4200);
  assert.equal(surge.estimatedUnlocks, 14);
  assert.equal(surge.unlockGrossCents, 2786);
  assert.equal(surge.unlockCreatorNetCents, 2368);
  assert.equal(surge.totalCreatorNetCents, 6568);
});

test('computePortfolioMetrics aggregates available balance accurately after payouts', () => {
  const metrics = computePortfolioMetrics(SEED_DRAMAS, SEED_LEDGER);
  assert.equal(
    metrics.availableBalanceCents,
    metrics.totalCreatorNetCents - metrics.totalPaidOutCents,
  );
  assert.ok(metrics.availableBalanceCents > 1000);
  assert.ok(metrics.totalViews > 0);
});

test('formatUsd and formatCompactViews format amounts deterministically', () => {
  assert.equal(formatUsd(14280), '$142.80');
  assert.equal(formatUsd(-2500), '-$25.00');
  assert.equal(formatCompactViews(142500), '142.5K');
  assert.equal(formatCompactViews(1250000), '1.3M');
});
