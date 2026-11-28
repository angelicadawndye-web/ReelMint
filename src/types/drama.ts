export type DramaTrope =
  | 'Secret Billionaire'
  | 'CEO Contract Marriage'
  | 'Heirloom Betrayal'
  | 'Second-Chance Rivalry'
  | 'Penthouse Thriller';

export type VoicePersona = 'Kore' | 'Fenrir' | 'Puck' | 'Zephyr' | 'Charon';

export interface DialogueLine {
  id: string;
  speaker: string;
  voiceName: VoicePersona;
  style: string;
  line: string;
  cameraCue: string;
  durationSec: number;
}

export interface DramaEpisode {
  id: string;
  episodeNumber: number;
  title: string;
  hookLine: string;
  cliffhanger: string;
  sceneVisual: string;
  unlocked: boolean;
  unlockCount: number;
  views: number;
  lines: DialogueLine[];
  hasAudioGenerated?: boolean;
}

export interface DramaSeries {
  id: string;
  title: string;
  logline: string;
  trope: DramaTrope;
  tone: string;
  posterUrl: string;
  createdAt: string;
  episodePriceCents: number;
  freeEpisodesCount: number;
  views: number;
  grossRevenueCents: number;
  creatorNetCents: number;
  status: 'Published' | 'Draft';
  leadOneName: string;
  leadOneVoice: VoicePersona;
  leadTwoName: string;
  leadTwoVoice: VoicePersona;
  episodes: DramaEpisode[];
}

export type LedgerEntryType =
  | 'episode_unlock'
  | 'fan_tip'
  | 'viral_ad_rpm'
  | 'stripe_cashout';

export interface MonetizationLedgerEntry {
  id: string;
  type: LedgerEntryType;
  seriesId?: string;
  seriesTitle?: string;
  description: string;
  grossCents: number;
  feeCents: number;
  netCents: number;
  status: 'Settled' | 'Paid Out' | 'Processing';
  stripeReferenceId?: string;
  createdAt: string;
}

export interface StripePayoutAccount {
  connected: boolean;
  mode: 'live' | 'sandbox';
  accountId: string | null;
  email: string;
  country: string;
  bankLast4: string;
  onboardingComplete: boolean;
  onboardingUrl?: string;
  connectedAt?: string;
}

export interface PortfolioMetrics {
  availableBalanceCents: number;
  totalCreatorNetCents: number;
  totalGrossCents: number;
  totalPaidOutCents: number;
  totalViews: number;
  totalUnlocks: number;
  adRevenueCents: number;
  unlockAndTipNetCents: number;
}

export interface StudioStateResponse {
  dramas: DramaSeries[];
  ledger: MonetizationLedgerEntry[];
  stripeAccount: StripePayoutAccount;
  stripeConfigured: boolean;
  metrics: PortfolioMetrics;
}
