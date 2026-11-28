import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import type {
  DramaTrope,
  MonetizationLedgerEntry,
  StudioStateResponse,
} from './src/types/drama.ts';
import {
  calculateCashoutBreakdown,
  calculateCreatorNetCents,
  calculateViralSurgeEarnings,
  computePortfolioMetrics,
  validateCashoutRequest,
} from './src/lib/monetization.ts';
import {
  getCachedEpisodeAudio,
  loadStudioDb,
  saveEpisodeAudio,
  saveStudioDb,
} from './server/store.ts';
import {
  generateViralDramaScript,
  synthesizeEpisodeVoiceover,
} from './server/geminiDrama.ts';
import {
  connectStripeAccount,
  createCheckoutOrUnlock,
  executeStripePayout,
  isStripeConfigured,
} from './server/stripeService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_TROPES: DramaTrope[] = [
  'Secret Billionaire',
  'CEO Contract Marriage',
  'Heirloom Betrayal',
  'Second-Chance Rivalry',
  'Penthouse Thriller',
];

function buildStateResponse(): StudioStateResponse {
  const db = loadStudioDb();
  const dramasWithAudioFlag = db.dramas.map((drama) => ({
    ...drama,
    episodes: drama.episodes.map((ep) => ({
      ...ep,
      hasAudioGenerated: Boolean(getCachedEpisodeAudio(ep.id)),
    })),
  }));
  const metrics = computePortfolioMetrics(dramasWithAudioFlag, db.ledger);
  return {
    dramas: dramasWithAudioFlag,
    ledger: db.ledger,
    stripeAccount: db.stripeAccount,
    stripeConfigured: isStripeConfigured(),
    metrics,
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, stripeConfigured: isStripeConfigured() });
  });

  app.get('/api/studio/state', (_req, res) => {
    res.json(buildStateResponse());
  });

  app.post('/api/dramas/generate', async (req, res) => {
    try {
      const body = req.body as {
        premise?: unknown;
        trope?: unknown;
        tone?: unknown;
        episodePriceCents?: unknown;
      };

      const premise =
        typeof body.premise === 'string' ? body.premise.trim() : '';
      if (premise.length < 10) {
        res.status(400).json({
          error:
            'Please enter a drama premise of at least 10 characters so the AI showrunner can build your episodes.',
        });
        return;
      }

      const trope = ALLOWED_TROPES.includes(body.trope as DramaTrope)
        ? (body.trope as DramaTrope)
        : 'Secret Billionaire';
      const tone =
        typeof body.tone === 'string' && body.tone.trim().length > 0
          ? body.tone.trim().slice(0, 80)
          : 'High-stakes romantic suspense';
      const rawPrice = Number(body.episodePriceCents);
      const episodePriceCents =
        Number.isFinite(rawPrice) && rawPrice >= 99 && rawPrice <= 999
          ? Math.round(rawPrice)
          : 199;

      const newSeries = await generateViralDramaScript({
        premise,
        trope,
        tone,
        episodePriceCents,
      });

      const db = loadStudioDb();
      db.dramas.unshift(newSeries);
      saveStudioDb(db);

      res.status(201).json({
        series: newSeries,
        state: buildStateResponse(),
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to generate short drama.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/dramas/:seriesId/episodes/:episodeId/audio', async (req, res) => {
    try {
      const { seriesId, episodeId } = req.params;
      const db = loadStudioDb();
      const series = db.dramas.find((d) => d.id === seriesId);
      if (!series) {
        res.status(404).json({ error: 'Drama series not found.' });
        return;
      }
      const episode = series.episodes.find((e) => e.id === episodeId);
      if (!episode) {
        res.status(404).json({ error: 'Episode not found.' });
        return;
      }

      const cached = getCachedEpisodeAudio(episode.id);
      if (cached) {
        res.json({ audioBase64: cached, cached: true });
        return;
      }

      const audioBase64 = await synthesizeEpisodeVoiceover(series, episode);
      saveEpisodeAudio(episode.id, audioBase64);
      res.json({ audioBase64, cached: false });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to synthesize episode voiceover.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/dramas/:seriesId/episodes/:episodeId/unlock', async (req, res) => {
    try {
      const { seriesId, episodeId } = req.params;
      const db = loadStudioDb();
      const series = db.dramas.find((d) => d.id === seriesId);
      if (!series) {
        res.status(404).json({ error: 'Drama series not found.' });
        return;
      }
      const episode = series.episodes.find((e) => e.id === episodeId);
      if (!episode) {
        res.status(404).json({ error: 'Episode not found.' });
        return;
      }

      const appUrl =
        process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
      const checkout = await createCheckoutOrUnlock({
        seriesTitle: series.title,
        episodeNumber: episode.episodeNumber,
        amountCents: series.episodePriceCents,
        appUrl,
      });

      const split = calculateCreatorNetCents(series.episodePriceCents);
      episode.unlocked = true;
      episode.unlockCount += 1;
      episode.views += 1;
      series.views += 1;
      series.grossRevenueCents += split.grossCents;
      series.creatorNetCents += split.netCreatorCents;

      const ledgerEntry: MonetizationLedgerEntry = {
        id: `led-${Date.now()}`,
        type: 'episode_unlock',
        seriesId: series.id,
        seriesTitle: series.title,
        description: `Episode ${episode.episodeNumber} Unlock · ${episode.title}`,
        grossCents: split.grossCents,
        feeCents: split.platformFeeCents,
        netCents: split.netCreatorCents,
        status: 'Settled',
        stripeReferenceId: checkout.referenceId,
        createdAt: new Date().toISOString(),
      };
      db.ledger.unshift(ledgerEntry);
      saveStudioDb(db);

      res.json({
        checkout,
        state: buildStateResponse(),
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to unlock episode.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/dramas/:seriesId/tip', (req, res) => {
    const { seriesId } = req.params;
    const body = req.body as { amountCents?: unknown };
    const amountCents = Math.round(Number(body.amountCents));
    if (!Number.isFinite(amountCents) || amountCents < 100 || amountCents > 50000) {
      res
        .status(400)
        .json({ error: 'Tip amount must be between $1.00 and $500.00.' });
      return;
    }

    const db = loadStudioDb();
    const series = db.dramas.find((d) => d.id === seriesId);
    if (!series) {
      res.status(404).json({ error: 'Drama series not found.' });
      return;
    }

    const split = calculateCreatorNetCents(amountCents);
    series.grossRevenueCents += split.grossCents;
    series.creatorNetCents += split.netCreatorCents;

    db.ledger.unshift({
      id: `led-${Date.now()}`,
      type: 'fan_tip',
      seriesId: series.id,
      seriesTitle: series.title,
      description: `Viewer Super-Tip on ${series.title}`,
      grossCents: split.grossCents,
      feeCents: split.platformFeeCents,
      netCents: split.netCreatorCents,
      status: 'Settled',
      createdAt: new Date().toISOString(),
    });
    saveStudioDb(db);

    res.json({ state: buildStateResponse() });
  });

  app.post('/api/dramas/:seriesId/simulate-viral', (req, res) => {
    const { seriesId } = req.params;
    const body = req.body as { viewsAdded?: unknown };
    const viewsAdded = Math.min(
      100000,
      Math.max(1000, Math.round(Number(body.viewsAdded) || 10000)),
    );

    const db = loadStudioDb();
    const series = db.dramas.find((d) => d.id === seriesId);
    if (!series) {
      res.status(404).json({ error: 'Drama series not found.' });
      return;
    }

    const paidEpisodes = series.episodes.filter(
      (ep) => ep.episodeNumber > series.freeEpisodesCount,
    );
    const surge = calculateViralSurgeEarnings(
      viewsAdded,
      series.episodePriceCents,
      paidEpisodes.length,
    );

    series.views += surge.viewsAdded;
    if (series.episodes[0]) {
      series.episodes[0].views += surge.viewsAdded;
    }
    if (paidEpisodes.length > 0 && surge.estimatedUnlocks > 0) {
      paidEpisodes[0].unlockCount += surge.estimatedUnlocks;
      paidEpisodes[0].views += surge.estimatedUnlocks * 3;
    }

    series.grossRevenueCents += surge.adRevenueCents + surge.unlockGrossCents;
    series.creatorNetCents += surge.totalCreatorNetCents;

    const now = new Date().toISOString();
    db.ledger.unshift({
      id: `led-rpm-${Date.now()}`,
      type: 'viral_ad_rpm',
      seriesId: series.id,
      seriesTitle: series.title,
      description: `Viral Reel Surge (+${(surge.viewsAdded / 1000).toFixed(0)}K views · $4.20 RPM)`,
      grossCents: surge.adRevenueCents,
      feeCents: 0,
      netCents: surge.adRevenueCents,
      status: 'Settled',
      createdAt: now,
    });

    if (surge.estimatedUnlocks > 0) {
      db.ledger.unshift({
        id: `led-unlk-${Date.now() + 1}`,
        type: 'episode_unlock',
        seriesId: series.id,
        seriesTitle: series.title,
        description: `${surge.estimatedUnlocks} Organic Episode Unlocks from Surge`,
        grossCents: surge.unlockGrossCents,
        feeCents: surge.unlockGrossCents - surge.unlockCreatorNetCents,
        netCents: surge.unlockCreatorNetCents,
        status: 'Settled',
        createdAt: now,
      });
    }

    saveStudioDb(db);
    res.json({ surge, state: buildStateResponse() });
  });

  app.patch('/api/dramas/:seriesId/pricing', (req, res) => {
    const { seriesId } = req.params;
    const body = req.body as { episodePriceCents?: unknown };
    const priceCents = Math.round(Number(body.episodePriceCents));
    if (!Number.isFinite(priceCents) || priceCents < 99 || priceCents > 999) {
      res
        .status(400)
        .json({ error: 'Episode price must be between $0.99 and $9.99.' });
      return;
    }

    const db = loadStudioDb();
    const series = db.dramas.find((d) => d.id === seriesId);
    if (!series) {
      res.status(404).json({ error: 'Drama series not found.' });
      return;
    }
    series.episodePriceCents = priceCents;
    saveStudioDb(db);

    res.json({ state: buildStateResponse() });
  });

  app.post('/api/stripe/connect', async (req, res) => {
    try {
      const body = req.body as {
        email?: unknown;
        country?: unknown;
        bankLast4?: unknown;
      };
      const email = typeof body.email === 'string' ? body.email.trim() : '';
      if (!email || !email.includes('@')) {
        res.status(400).json({ error: 'Enter a valid payout email address.' });
        return;
      }

      const country =
        typeof body.country === 'string' ? body.country.trim() : 'US';
      const bankLast4 =
        typeof body.bankLast4 === 'string' ? body.bankLast4.trim() : '4242';
      const appUrl =
        process.env.APP_URL || `${req.protocol}://${req.get('host')}`;

      const account = await connectStripeAccount({
        email,
        country,
        bankLast4,
        appUrl,
      });

      const db = loadStudioDb();
      db.stripeAccount = account;
      saveStudioDb(db);

      res.json({ stripeAccount: account, state: buildStateResponse() });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to connect Stripe payout account.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/stripe/cashout', async (req, res) => {
    try {
      const body = req.body as {
        amountCents?: unknown;
        speed?: unknown;
      };
      const amountCents = Math.round(Number(body.amountCents));
      const speed = body.speed === 'instant' ? 'instant' : 'standard';

      const db = loadStudioDb();
      const metrics = computePortfolioMetrics(db.dramas, db.ledger);
      const validation = validateCashoutRequest(
        amountCents,
        metrics.availableBalanceCents,
        db.stripeAccount.connected,
      );

      if (!validation.valid) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const breakdown = calculateCashoutBreakdown(amountCents, speed);
      const payoutResult = await executeStripePayout({
        account: db.stripeAccount,
        netDepositCents: breakdown.netDepositCents,
        speed,
      });

      const entry: MonetizationLedgerEntry = {
        id: `led-po-${Date.now()}`,
        type: 'stripe_cashout',
        description: `Stripe ${speed === 'instant' ? 'Instant' : 'Standard'} Cash-Out (Bank •••• ${db.stripeAccount.bankLast4})`,
        grossCents: -breakdown.grossCents,
        feeCents: breakdown.feeCents,
        netCents: -breakdown.netDepositCents,
        status: payoutResult.status,
        stripeReferenceId: payoutResult.stripeReferenceId,
        createdAt: new Date().toISOString(),
      };

      db.ledger.unshift(entry);
      saveStudioDb(db);

      res.json({
        payout: entry,
        breakdown,
        state: buildStateResponse(),
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Stripe cash-out failed.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`ReelMint Studio server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
