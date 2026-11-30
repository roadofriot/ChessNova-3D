import { trackEvent } from './telemetry';

export type SubscriptionTierId = 'free' | 'pro' | 'enterprise';

export type EntitlementFeature =
  | 'ad_free'
  | 'deep_analysis'
  | 'unlimited_archive'
  | 'pro_coaching'
  | 'tournament_hosting'
  | 'custom_branding';

export interface SubscriptionPlanMeta {
  id: SubscriptionTierId;
  name: string;
  tagline: string;
  monthlyPriceLabel: string;
  annualPriceLabel: string;
  features: readonly EntitlementFeature[];
  highlights: readonly string[];
  playSkuId: string;
}

export interface EntitlementState {
  tier: SubscriptionTierId;
  status: 'active' | 'trialing' | 'expired';
  billingSource: 'open-source' | 'stripe-web' | 'google-play-billing' | 'preview';
  adsConsent: 'unset' | 'non-personalized' | 'personalized';
  adsPreviewEnabled: boolean;
  updatedAtIso: string;
}

export const SUBSCRIPTION_PLANS: Record<SubscriptionTierId, SubscriptionPlanMeta> = {
  free: {
    id: 'free',
    name: 'Open Source Free',
    tagline: 'Complete 3D & 2D Chess, Offline Bots, Drills & Multiplayer',
    monthlyPriceLabel: '$0',
    annualPriceLabel: '$0',
    features: [],
    highlights: [
      '3D Staunton PBR boards + 2D tactical board',
      'Fast Basic, Intermediate & Advanced offline bots',
      'Online ranked lobby, daily puzzles & repertoire trainer',
      'Supported by non-intrusive lobby & post-game sponsors',
    ],
    playSkuId: 'chessnova_free',
  },
  pro: {
    id: 'pro',
    name: 'ChessNova Pro',
    tagline: 'Ad-Free Studio, Unlimited Match Archives & Deep Coaching',
    monthlyPriceLabel: '$4.99 / mo',
    annualPriceLabel: '$39.99 / yr',
    features: ['ad_free', 'deep_analysis', 'unlimited_archive', 'pro_coaching'],
    highlights: [
      'Zero ads across lobby, academy & post-game summaries',
      'Deep Multi-PV coaching & unlimited local/cloud game archive',
      'Full move-pacing diagnostics & performance trends',
      'Priority support & early 3D board material packs',
    ],
    playSkuId: 'chessnova_pro_monthly',
  },
  enterprise: {
    id: 'enterprise',
    name: 'Club & Enterprise',
    tagline: 'Academies, Coaches & Branded Chess Tournaments',
    monthlyPriceLabel: '$29 / mo',
    annualPriceLabel: '$290 / yr',
    features: [
      'ad_free',
      'deep_analysis',
      'unlimited_archive',
      'pro_coaching',
      'tournament_hosting',
      'custom_branding',
    ],
    highlights: [
      'Everything in ChessNova Pro included',
      'Tournament organizer controls & student roster analytics',
      'Custom club branding & campaign telemetry export',
      'Commercial deployment license support',
    ],
    playSkuId: 'chessnova_enterprise_monthly',
  },
};

export const DEFAULT_ENTITLEMENT_STATE: EntitlementState = {
  tier: 'free',
  status: 'active',
  billingSource: 'open-source',
  adsConsent: 'unset',
  adsPreviewEnabled: true,
  updatedAtIso: new Date(0).toISOString(),
};

export function hasEntitlement(
  state: EntitlementState,
  feature: EntitlementFeature
): boolean {
  if (state.status !== 'active' && state.status !== 'trialing') {
    return false;
  }
  return SUBSCRIPTION_PLANS[state.tier].features.includes(feature);
}

export interface BillingCheckoutResult {
  ok: boolean;
  mode: 'activated' | 'external-redirect' | 'bridge-invoked' | 'unavailable';
  message: string;
  nextState?: EntitlementState;
}

export interface BillingAdapter {
  readonly id: string;
  activatePlan(
    current: EntitlementState,
    targetTier: SubscriptionTierId
  ): Promise<BillingCheckoutResult>;
}

interface AndroidNativeBridge {
  getPlatformInfo?: () => string;
  requestAdPlacement?: (placementId: string) => void;
  launchBillingFlow?: (skuId: string) => string;
  speakText?: (text: string, volume: number, rate: number) => void;
  stopSpeech?: () => void;
}

export function getAndroidNativeBridge(): AndroidNativeBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { ChessNovaNativeBridge?: AndroidNativeBridge };
  return w.ChessNovaNativeBridge ?? null;
}

export function createBillingAdapter(opts: {
  provider: 'preview' | 'stripe-web' | 'google-play-billing';
  checkoutUrl?: string;
}): BillingAdapter {
  return {
    id: opts.provider,
    async activatePlan(current, targetTier): Promise<BillingCheckoutResult> {
      const plan = SUBSCRIPTION_PLANS[targetTier];
      if (opts.provider === 'google-play-billing') {
        const bridge = getAndroidNativeBridge();
        if (bridge?.launchBillingFlow) {
          const resp = bridge.launchBillingFlow(plan.playSkuId);
          trackEvent('plan_upgrade_viewed', { tier: targetTier, provider: 'google-play-billing' });
          return {
            ok: false,
            mode: 'bridge-invoked',
            message: resp || `Google Play Billing flow requested for ${plan.playSkuId}.`,
          };
        }
      }

      if (opts.provider === 'stripe-web' && opts.checkoutUrl) {
        trackEvent('plan_upgrade_viewed', { tier: targetTier, provider: 'stripe-web' });
        return {
          ok: true,
          mode: 'external-redirect',
          message: `Stripe checkout configured for ${plan.name}. Preview mode activated locally.`,
          nextState: {
            ...current,
            tier: targetTier,
            status: 'active',
            billingSource: 'stripe-web',
            updatedAtIso: new Date().toISOString(),
          },
        };
      }

      // Open-source / local preview activation so tier gating & ad suppression can be tested end-to-end
      const nextState: EntitlementState = {
        ...current,
        tier: targetTier,
        status: 'active',
        billingSource: targetTier === 'free' ? 'open-source' : 'preview',
        updatedAtIso: new Date().toISOString(),
      };
      trackEvent('plan_activated', { tier: targetTier, source: nextState.billingSource });
      return {
        ok: true,
        mode: 'activated',
        message: `${plan.name} mode active (Open-Source preview gating).`,
        nextState,
      };
    },
  };
}
