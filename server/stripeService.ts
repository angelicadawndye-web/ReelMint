import Stripe from 'stripe';
import type { StripePayoutAccount } from '../src/types/drama.ts';

function getStripeClient(): Stripe | null {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey || !secretKey.startsWith('sk_')) {
    return null;
  }
  return new Stripe(secretKey);
}

export function isStripeConfigured(): boolean {
  return getStripeClient() !== null;
}

export async function connectStripeAccount(params: {
  email: string;
  country: string;
  bankLast4: string;
  appUrl: string;
}): Promise<StripePayoutAccount> {
  const stripe = getStripeClient();
  const cleanEmail = params.email.trim();
  const cleanCountry = params.country.trim().toUpperCase() || 'US';
  const cleanBankLast4 =
    params.bankLast4.replace(/\D/g, '').slice(-4).padStart(4, '4') || '4242';

  if (stripe) {
    const account = await stripe.accounts.create({
      type: 'express',
      country: cleanCountry,
      email: cleanEmail,
      capabilities: {
        transfers: { requested: true },
      },
      business_type: 'individual',
    });

    const returnBase = params.appUrl.replace(/\/$/, '');
    const accountLink = await stripe.accountLinks.create({
      account: account.id,
      refresh_url: `${returnBase}/?stripe_refresh=1`,
      return_url: `${returnBase}/?stripe_connected=1`,
      type: 'account_onboarding',
    });

    return {
      connected: true,
      mode: 'live',
      accountId: account.id,
      email: cleanEmail,
      country: cleanCountry,
      bankLast4: cleanBankLast4,
      onboardingComplete: Boolean(account.payouts_enabled),
      onboardingUrl: accountLink.url,
      connectedAt: new Date().toISOString(),
    };
  }

  return {
    connected: true,
    mode: 'sandbox',
    accountId: `acct_sandbox_${Date.now().toString(36)}`,
    email: cleanEmail,
    country: cleanCountry,
    bankLast4: cleanBankLast4,
    onboardingComplete: true,
    connectedAt: new Date().toISOString(),
  };
}

export async function createCheckoutOrUnlock(params: {
  seriesTitle: string;
  episodeNumber: number;
  amountCents: number;
  appUrl: string;
}): Promise<{
  mode: 'live' | 'sandbox';
  checkoutUrl?: string;
  referenceId: string;
}> {
  const stripe = getStripeClient();
  if (stripe) {
    const returnBase = params.appUrl.replace(/\/$/, '');
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [
        {
          price_data: {
            currency: 'usd',
            product_data: {
              name: `${params.seriesTitle} — Episode ${params.episodeNumber} Unlock`,
              description: 'Full access to episode playback and AI voiceover',
            },
            unit_amount: params.amountCents,
          },
          quantity: 1,
        },
      ],
      success_url: `${returnBase}/?checkout=success`,
      cancel_url: `${returnBase}/?checkout=cancelled`,
    });

    return {
      mode: 'live',
      checkoutUrl: session.url ?? undefined,
      referenceId: session.id,
    };
  }

  return {
    mode: 'sandbox',
    referenceId: `cs_sandbox_${Date.now().toString(36)}`,
  };
}

export async function executeStripePayout(params: {
  account: StripePayoutAccount;
  netDepositCents: number;
  speed: 'standard' | 'instant';
}): Promise<{
  mode: 'live' | 'sandbox';
  stripeReferenceId: string;
  status: 'Paid Out' | 'Processing';
}> {
  const stripe = getStripeClient();

  if (stripe && params.account.mode === 'live' && params.account.accountId) {
    const transfer = await stripe.transfers.create({
      amount: params.netDepositCents,
      currency: 'usd',
      destination: params.account.accountId,
      description: `ReelMint Creator Cash-Out (${params.speed})`,
    });

    return {
      mode: 'live',
      stripeReferenceId: transfer.id,
      status: params.speed === 'instant' ? 'Paid Out' : 'Processing',
    };
  }

  return {
    mode: 'sandbox',
    stripeReferenceId: `po_sandbox_${Date.now().toString(36)}`,
    status: 'Paid Out',
  };
}
