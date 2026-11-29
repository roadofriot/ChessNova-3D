import { useEffect, useMemo, useRef } from 'react';
import { Sparkles, ArrowUpRight } from 'lucide-react';
import type { EntitlementState } from '../platform/entitlements';
import {
  evaluateAdPlacement,
  getCampaignForPlacement,
  recordCampaignClick,
  recordCampaignImpression,
  type AdPlacementId,
} from '../platform/adCampaignService';

interface AdCampaignBannerProps {
  placement: AdPlacementId;
  entitlement: EntitlementState;
  onUpgradeClick: () => void;
  className?: string;
}

export function AdCampaignBanner({
  placement,
  entitlement,
  onUpgradeClick,
  className = '',
}: AdCampaignBannerProps) {
  const decision = useMemo(
    () =>
      evaluateAdPlacement({
        placement,
        entitlement,
        isBoardActivelyPlaying: false,
      }),
    [placement, entitlement]
  );

  const campaign = useMemo(() => getCampaignForPlacement(placement), [placement]);
  const impressedKeyRef = useRef<string>('');

  useEffect(() => {
    if (!decision.allowed || !campaign) return;
    const key = `${campaign.id}:${decision.provider}:${entitlement.tier}`;
    if (impressedKeyRef.current === key) return;
    impressedKeyRef.current = key;
    recordCampaignImpression(campaign, decision.provider, entitlement.adsConsent);
  }, [decision.allowed, decision.provider, campaign, entitlement.tier, entitlement.adsConsent]);

  if (!decision.allowed || !campaign) {
    return null;
  }

  const handleAction = () => {
    recordCampaignClick(campaign, decision.provider);
    if (campaign.actionType === 'external-url' && campaign.targetUrl) {
      window.open(campaign.targetUrl, '_blank', 'noopener');
    } else {
      onUpgradeClick();
    }
  };

  return (
    <div
      className={`rounded-lg bg-[#141722] border border-[#D4A359]/25 p-3 flex items-center justify-between gap-3 ${className}`}
      data-ad-placement={placement}
      data-ad-provider={decision.provider}
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center gap-1.5">
          <Sparkles className="w-3 h-3 text-[#D4A359] shrink-0" />
          <span className="text-[9px] font-semibold uppercase tracking-wider text-[#D4A359]">
            {campaign.badge}
          </span>
        </div>
        <div className="text-xs font-medium text-[#F4F1EA] truncate">{campaign.headline}</div>
        <p className="text-[11px] text-[#9C9990] leading-snug line-clamp-2">{campaign.body}</p>
      </div>

      <button
        type="button"
        onClick={handleAction}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#D4A359]/18 hover:bg-[#D4A359]/30 border border-[#D4A359]/45 text-[11px] font-semibold text-[#E8C884] shrink-0 cursor-pointer transition-colors whitespace-nowrap"
      >
        <span>{campaign.ctaLabel}</span>
        <ArrowUpRight className="w-3 h-3" />
      </button>
    </div>
  );
}
