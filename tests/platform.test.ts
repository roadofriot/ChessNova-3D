import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ENTITLEMENT_STATE,
  createBillingAdapter,
  hasEntitlement,
} from '../src/platform/entitlements';
import {
  evaluateAdPlacement,
  getCampaignForPlacement,
  recordCampaignClick,
  recordCampaignImpression,
  resetAdCooldowns,
} from '../src/platform/adCampaignService';
import {
  clearTelemetryEvents,
  getRecentTelemetryEvents,
} from '../src/platform/telemetry';

test('free open-source tier allows non-intrusive ad slots while Pro suppresses them', () => {
  resetAdCooldowns();
  assert.equal(hasEntitlement(DEFAULT_ENTITLEMENT_STATE, 'ad_free'), false);

  const freeLobby = evaluateAdPlacement({
    placement: 'lobby_banner',
    entitlement: DEFAULT_ENTITLEMENT_STATE,
    isBoardActivelyPlaying: false,
    adsEnabledOverride: true,
    providerOverride: 'house',
  });
  assert.equal(freeLobby.allowed, true);

  // Active gameplay over board is always protected for banner/footer placements
  const duringPlay = evaluateAdPlacement({
    placement: 'lobby_banner',
    entitlement: DEFAULT_ENTITLEMENT_STATE,
    isBoardActivelyPlaying: true,
    adsEnabledOverride: true,
    providerOverride: 'house',
  });
  assert.equal(duringPlay.allowed, false);
  assert.equal(duringPlay.reason, 'active-board-protected');

  const proState = { ...DEFAULT_ENTITLEMENT_STATE, tier: 'pro' as const };
  assert.equal(hasEntitlement(proState, 'ad_free'), true);
  assert.equal(hasEntitlement(proState, 'pro_coaching'), true);

  const proLobby = evaluateAdPlacement({
    placement: 'lobby_banner',
    entitlement: proState,
    adsEnabledOverride: true,
    providerOverride: 'house',
  });
  assert.equal(proLobby.allowed, false);
  assert.equal(proLobby.reason, 'entitled-ad-free');
});

test('billing preview adapter upgrades tiers and campaign telemetry records impressions & clicks', async () => {
  clearTelemetryEvents();
  resetAdCooldowns();

  const campaign = getCampaignForPlacement('post_game_card');
  assert.ok(campaign);
  recordCampaignImpression(campaign, 'house', 'non-personalized');
  recordCampaignClick(campaign, 'house');

  const cooldownDecision = evaluateAdPlacement({
    placement: 'post_game_card',
    entitlement: DEFAULT_ENTITLEMENT_STATE,
    adsEnabledOverride: true,
    providerOverride: 'house',
    enforceCooldown: true,
    nowMs: Date.now() + 1000,
  });
  assert.equal(cooldownDecision.allowed, false);
  assert.equal(cooldownDecision.reason, 'cooldown');

  const adapter = createBillingAdapter({ provider: 'preview' });
  const res = await adapter.activatePlan(DEFAULT_ENTITLEMENT_STATE, 'enterprise');
  assert.equal(res.ok, true);
  assert.ok(res.nextState);
  assert.equal(hasEntitlement(res.nextState, 'tournament_hosting'), true);
  assert.equal(hasEntitlement(res.nextState, 'ad_free'), true);

  const events = getRecentTelemetryEvents();
  assert.equal(events.some((e) => e.name === 'ad_impression'), true);
  assert.equal(events.some((e) => e.name === 'ad_click'), true);
  assert.equal(events.some((e) => e.name === 'plan_activated'), true);
});
