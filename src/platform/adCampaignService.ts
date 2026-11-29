import { ENTERPRISE_APP_CONFIG, type AdProviderId } from './appConfig';
import {
  getAndroidNativeBridge,
  hasEntitlement,
  type EntitlementState,
} from './entitlements';
import { trackEvent } from './telemetry';

export type AdPlacementId = 'lobby_banner' | 'academy_footer' | 'post_game_card';

export interface AdCampaignCreative {
  id: string;
  placement: AdPlacementId;
  badge: string;
  headline: string;
  body: string;
  ctaLabel: string;
  actionType: 'upgrade-pro' | 'external-url' | 'open-academy';
  targetUrl?: string;
  minCooldownMs: number;
}

export const DEFAULT_HOUSE_CAMPAIGNS: readonly AdCampaignCreative[] = [
  {
    id: 'house-pro-lobby',
    placement: 'lobby_banner',
    badge: 'CHESSNOVA PRO',
    headline: 'Go Ad-Free & Unlock Deep Cloud Coaching',
    body: 'Upgrade anytime to remove sponsor cards, unlock unlimited game archives, and support open-source development.',
    ctaLabel: 'View Plans',
    actionType: 'upgrade-pro',
    minCooldownMs: 30_000,
  },
  {
    id: 'house-pro-postgame',
    placement: 'post_game_card',
    badge: 'SPONSOR SLOT',
    headline: 'Ready for Faster Mastery? Try ChessNova Pro',
    body: 'Zero distractions between matches plus complete move-pacing analytics and repertoire packs.',
    ctaLabel: 'Explore Pro',
    actionType: 'upgrade-pro',
    minCooldownMs: 15_000,
  },
  {
    id: 'house-academy-footer',
    placement: 'academy_footer',
    badge: 'PARTNER READY',
    headline: 'Open Source Chess Platform · Campaign Slot Ready',
    body: 'Configure AdMob, AdSense, or direct house sponsors via VITE_AD_PROVIDER without touching core board UX.',
    ctaLabel: 'Ad Settings',
    actionType: 'upgrade-pro',
    minCooldownMs: 30_000,
  },
];

const lastShownAtByPlacement = new Map<AdPlacementId, number>();

export function resetAdCooldowns(): void {
  lastShownAtByPlacement.clear();
}

export interface AdDisplayDecision {
  allowed: boolean;
  reason:
    | 'allowed'
    | 'entitled-ad-free'
    | 'disabled-by-config'
    | 'active-board-protected'
    | 'cooldown';
  provider: AdProviderId;
}

/**
 * Evaluates whether an ad placement may be shown without violating UX or Pro entitlements.
 */
export function evaluateAdPlacement(params: {
  placement: AdPlacementId;
  entitlement: EntitlementState;
  isBoardActivelyPlaying?: boolean;
  adsEnabledOverride?: boolean;
  providerOverride?: AdProviderId;
  nowMs?: number;
  enforceCooldown?: boolean;
}): AdDisplayDecision {
  const provider = params.providerOverride ?? ENTERPRISE_APP_CONFIG.adProvider;
  const adsEnabled =
    (params.adsEnabledOverride ?? ENTERPRISE_APP_CONFIG.adsEnabled) &&
    params.entitlement.adsPreviewEnabled;

  if (hasEntitlement(params.entitlement, 'ad_free')) {
    return { allowed: false, reason: 'entitled-ad-free', provider };
  }
  if (!adsEnabled || provider === 'none') {
    return { allowed: false, reason: 'disabled-by-config', provider };
  }
  if (params.isBoardActivelyPlaying && params.placement !== 'post_game_card') {
    // Never interrupt active board focus over the 3D canvas
    return { allowed: false, reason: 'active-board-protected', provider };
  }

  if (params.enforceCooldown) {
    const campaign = getCampaignForPlacement(params.placement);
    const now = params.nowMs ?? Date.now();
    const prev = lastShownAtByPlacement.get(params.placement) ?? 0;
    if (campaign && now - prev < campaign.minCooldownMs) {
      return { allowed: false, reason: 'cooldown', provider };
    }
  }

  return { allowed: true, reason: 'allowed', provider };
}

export function getCampaignForPlacement(
  placement: AdPlacementId,
  campaigns: readonly AdCampaignCreative[] = DEFAULT_HOUSE_CAMPAIGNS
): AdCampaignCreative | null {
  return campaigns.find((c) => c.placement === placement) ?? null;
}

export function recordCampaignImpression(
  campaign: AdCampaignCreative,
  provider: AdProviderId,
  consent: EntitlementState['adsConsent']
): void {
  lastShownAtByPlacement.set(campaign.placement, Date.now());
  if (provider === 'android-native') {
    getAndroidNativeBridge()?.requestAdPlacement?.(campaign.placement);
  }
  trackEvent('ad_impression', {
    campaignId: campaign.id,
    placement: campaign.placement,
    provider,
    consent,
  });
}

export function recordCampaignClick(
  campaign: AdCampaignCreative,
  provider: AdProviderId
): void {
  trackEvent('ad_click', {
    campaignId: campaign.id,
    placement: campaign.placement,
    provider,
    actionType: campaign.actionType,
  });
}
