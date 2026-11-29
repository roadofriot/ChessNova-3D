import { useState } from 'react';
import { Crown, Megaphone, ShieldCheck, Check } from 'lucide-react';
import { ENTERPRISE_APP_CONFIG } from '../platform/appConfig';
import {
  SUBSCRIPTION_PLANS,
  createBillingAdapter,
  getAndroidNativeBridge,
  hasEntitlement,
  type EntitlementState,
  type SubscriptionTierId,
} from '../platform/entitlements';
import { getRecentTelemetryEvents, trackEvent } from '../platform/telemetry';

interface MonetizationPanelProps {
  entitlement: EntitlementState;
  onUpdateEntitlement: (next: EntitlementState) => void;
}

export function MonetizationPanel({
  entitlement,
  onUpdateEntitlement,
}: MonetizationPanelProps) {
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busyTier, setBusyTier] = useState<SubscriptionTierId | null>(null);

  const activePlan = SUBSCRIPTION_PLANS[entitlement.tier];
  const adFree = hasEntitlement(entitlement, 'ad_free');
  const nativeBridge = getAndroidNativeBridge();
  const telemetry = getRecentTelemetryEvents();
  const impressionCount = telemetry.filter((e) => e.name === 'ad_impression').length;
  const clickCount = telemetry.filter((e) => e.name === 'ad_click').length;

  const handleSelectPlan = async (tier: SubscriptionTierId) => {
    setBusyTier(tier);
    setStatusMessage(null);
    try {
      const adapter = createBillingAdapter({
        provider: ENTERPRISE_APP_CONFIG.billingProvider,
        checkoutUrl: ENTERPRISE_APP_CONFIG.checkoutUrl,
      });
      const result = await adapter.activatePlan(entitlement, tier);
      if (result.nextState) {
        onUpdateEntitlement(result.nextState);
      }
      setStatusMessage(result.message);
    } finally {
      setBusyTier(null);
    }
  };

  return (
    <section className="pt-4 border-t border-white/10 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-[#F4F1EA] flex items-center gap-1.5">
            <Crown className="w-3.5 h-3.5 text-[#D4A359]" />
            <span>Plans, Licensing &amp; Ad Readiness</span>
          </h3>
          <p className="text-[11px] text-[#9C9990]">
            Open-source free core with pluggable Pro tiers &amp; campaign slots
          </p>
        </div>
        <span className="px-2 py-0.5 rounded bg-[#D4A359]/18 border border-[#D4A359]/40 text-[10px] font-semibold text-[#E8C884]">
          {activePlan.name}
        </span>
      </div>

      {/* Tier Cards (Free Open Source / Pro / Enterprise) */}
      <div className="space-y-2">
        {(['free', 'pro', 'enterprise'] as const).map((tierId) => {
          const plan = SUBSCRIPTION_PLANS[tierId];
          const isCurrent = entitlement.tier === tierId;
          return (
            <div
              key={tierId}
              className={`p-3 rounded-lg border transition-colors ${
                isCurrent
                  ? 'bg-[#171B26] border-[#D4A359]/60'
                  : 'bg-[#141720] border-white/8'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#F4F1EA]">{plan.name}</span>
                    <span className="text-[11px] font-mono-tabular text-[#D4A359]">
                      {plan.monthlyPriceLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9C9990] mt-0.5">{plan.tagline}</p>
                </div>

                <button
                  type="button"
                  disabled={busyTier !== null || isCurrent}
                  onClick={() => handleSelectPlan(tierId)}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold shrink-0 cursor-pointer transition-colors ${
                    isCurrent
                      ? 'bg-emerald-500/18 text-emerald-300 border border-emerald-400/35 cursor-default'
                      : 'bg-[#D4A359] hover:bg-[#E2B56E] text-[#111216]'
                  }`}
                >
                  {isCurrent ? (
                    <span className="inline-flex items-center gap-1">
                      <Check className="w-3 h-3" />
                      Active
                    </span>
                  ) : busyTier === tierId ? (
                    'Applying...'
                  ) : tierId === 'free' ? (
                    'Use Free'
                  ) : (
                    'Preview Tier'
                  )}
                </button>
              </div>

              <ul className="mt-2 space-y-1">
                {plan.highlights.slice(0, 2).map((item) => (
                  <li key={item} className="text-[10px] text-[#B8B4A9] flex items-center gap-1.5">
                    <span className="w-1 h-1 rounded-full bg-[#D4A359] shrink-0" />
                    <span className="truncate">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      {statusMessage && (
        <p className="text-[11px] text-[#E8C884] bg-[#D4A359]/10 border border-[#D4A359]/25 rounded-md px-2.5 py-1.5">
          {statusMessage}
        </p>
      )}

      {/* Ad Campaign Controls & Telemetry Readiness */}
      <div className="p-3 rounded-lg bg-[#141720] border border-white/8 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Megaphone className="w-3.5 h-3.5 text-[#D4A359]" />
            <span className="text-xs font-medium text-[#F4F1EA]">Ad Campaign Slots</span>
          </div>
          <span className="text-[10px] font-mono-tabular text-[#9C9990]">
            {adFree
              ? 'SUPPRESSED (PRO)'
              : entitlement.adsPreviewEnabled
                ? ENTERPRISE_APP_CONFIG.adProvider.toUpperCase()
                : 'PAUSED'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="text-[11px] text-[#9C9990] leading-snug">
            Show sponsor slots in lobby &amp; post-game (auto-disabled on Pro/Enterprise)
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={entitlement.adsPreviewEnabled}
            aria-label="Toggle Ad Campaign Slots"
            onClick={() =>
              onUpdateEntitlement({
                ...entitlement,
                adsPreviewEnabled: !entitlement.adsPreviewEnabled,
                updatedAtIso: new Date().toISOString(),
              })
            }
            className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${
              entitlement.adsPreviewEnabled ? 'bg-[#D4A359]' : 'bg-[#2A2E3B]'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-[#101219] transition-transform ${
                entitlement.adsPreviewEnabled ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/8 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[#B8B4A9]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#D4A359]" />
            <span>Ad Privacy Consent</span>
          </span>
          <div className="flex items-center gap-1">
            {(['non-personalized', 'personalized'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  trackEvent('consent_updated', { consent: mode });
                  onUpdateEntitlement({
                    ...entitlement,
                    adsConsent: mode,
                    updatedAtIso: new Date().toISOString(),
                  });
                }}
                className={`px-2 py-0.5 rounded text-[10px] border cursor-pointer ${
                  entitlement.adsConsent === mode
                    ? 'bg-[#D4A359]/20 border-[#D4A359] text-[#F4F1EA]'
                    : 'bg-[#10131C] border-white/10 text-[#9C9990]'
                }`}
              >
                {mode === 'personalized' ? 'Personalized' : 'Contextual'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between text-[10px] font-mono-tabular text-[#8D8A82] pt-1">
          <span>
            Bridge: {nativeBridge ? 'Android Native Ready' : 'Web / PWA'} · Billing:{' '}
            {ENTERPRISE_APP_CONFIG.billingProvider}
          </span>
          <span>
            Imp {impressionCount} · Click {clickCount}
          </span>
        </div>
      </div>
    </section>
  );
}
