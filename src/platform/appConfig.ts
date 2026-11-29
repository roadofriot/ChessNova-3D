export type AppEdition = 'open-source-free' | 'commercial-pro';
export type BillingProviderId = 'preview' | 'stripe-web' | 'google-play-billing';
export type AdProviderId = 'house' | 'adsense' | 'android-native' | 'none';

export interface EnterpriseAppConfig {
  edition: AppEdition;
  adsEnabled: boolean;
  adProvider: AdProviderId;
  billingProvider: BillingProviderId;
  checkoutUrl: string;
  adsenseClientId: string;
  admobAppId: string;
  admobBannerUnitId: string;
  googleWebClientId: string;
}

function readEnv(key: string): string {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    if (metaEnv && typeof metaEnv[key] === 'string') {
      return metaEnv[key] as string;
    }
  } catch {
    // ignore in non-Vite test runners
  }
  if (typeof process !== 'undefined' && process.env && typeof process.env[key] === 'string') {
    return process.env[key] as string;
  }
  return '';
}

export function loadEnterpriseAppConfig(): EnterpriseAppConfig {
  const rawEdition = readEnv('VITE_APP_EDITION');
  const edition: AppEdition =
    rawEdition === 'commercial-pro' ? 'commercial-pro' : 'open-source-free';

  const rawAds = readEnv('VITE_ADS_ENABLED');
  const adsEnabled = rawAds === '' ? true : rawAds !== 'false' && rawAds !== '0';

  const rawAdProvider = readEnv('VITE_AD_PROVIDER');
  const adProvider: AdProviderId =
    rawAdProvider === 'adsense' ||
    rawAdProvider === 'android-native' ||
    rawAdProvider === 'none'
      ? rawAdProvider
      : 'house';

  const rawBilling = readEnv('VITE_BILLING_PROVIDER');
  const billingProvider: BillingProviderId =
    rawBilling === 'stripe-web' || rawBilling === 'google-play-billing'
      ? rawBilling
      : 'preview';

  return {
    edition,
    adsEnabled,
    adProvider,
    billingProvider,
    checkoutUrl: readEnv('VITE_CHECKOUT_URL'),
    adsenseClientId: readEnv('VITE_ADSENSE_CLIENT_ID'),
    admobAppId: readEnv('VITE_ADMOB_APP_ID'),
    admobBannerUnitId: readEnv('VITE_ADMOB_BANNER_UNIT_ID'),
    googleWebClientId: readEnv('VITE_GOOGLE_WEB_CLIENT_ID'),
  };
}

export const ENTERPRISE_APP_CONFIG: EnterpriseAppConfig = loadEnterpriseAppConfig();
