import fs from 'node:fs';
import path from 'node:path';
import type {
  DramaSeries,
  MonetizationLedgerEntry,
  StripePayoutAccount,
} from '../src/types/drama.ts';
import {
  SEED_DRAMAS,
  SEED_LEDGER,
  SEED_STRIPE_ACCOUNT,
} from '../src/data/seedDramas.ts';

export interface PersistedStudioDb {
  dramas: DramaSeries[];
  ledger: MonetizationLedgerEntry[];
  stripeAccount: StripePayoutAccount;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const AUDIO_DIR = path.join(DATA_DIR, 'audio');
const DB_PATH = path.join(DATA_DIR, 'studio-db.json');

function ensureDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(AUDIO_DIR)) {
    fs.mkdirSync(AUDIO_DIR, { recursive: true });
  }
}

export function loadStudioDb(): PersistedStudioDb {
  ensureDirs();
  if (!fs.existsSync(DB_PATH)) {
    const initial: PersistedStudioDb = {
      dramas: structuredClone(SEED_DRAMAS),
      ledger: structuredClone(SEED_LEDGER),
      stripeAccount: structuredClone(SEED_STRIPE_ACCOUNT),
    };
    saveStudioDb(initial);
    return initial;
  }

  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedStudioDb>;
    return {
      dramas: Array.isArray(parsed.dramas)
        ? parsed.dramas
        : structuredClone(SEED_DRAMAS),
      ledger: Array.isArray(parsed.ledger)
        ? parsed.ledger
        : structuredClone(SEED_LEDGER),
      stripeAccount: parsed.stripeAccount ?? structuredClone(SEED_STRIPE_ACCOUNT),
    };
  } catch {
    const fallback: PersistedStudioDb = {
      dramas: structuredClone(SEED_DRAMAS),
      ledger: structuredClone(SEED_LEDGER),
      stripeAccount: structuredClone(SEED_STRIPE_ACCOUNT),
    };
    saveStudioDb(fallback);
    return fallback;
  }
}

export function saveStudioDb(db: PersistedStudioDb): void {
  ensureDirs();
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

function safeAudioPath(episodeId: string): string {
  const sanitized = episodeId.replace(/[^a-zA-Z0-9_-]/g, '');
  const resolved = path.resolve(AUDIO_DIR, `${sanitized}.wav`);
  if (!resolved.startsWith(AUDIO_DIR + path.sep)) {
    throw new Error('Invalid episode audio path.');
  }
  return resolved;
}

export function getCachedEpisodeAudio(episodeId: string): string | null {
  ensureDirs();
  const filePath = safeAudioPath(episodeId);
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const buf = fs.readFileSync(filePath);
  return buf.toString('base64');
}

export function saveEpisodeAudio(episodeId: string, base64Wav: string): void {
  ensureDirs();
  const filePath = safeAudioPath(episodeId);
  const buf = Buffer.from(base64Wav, 'base64');
  fs.writeFileSync(filePath, buf);
}
