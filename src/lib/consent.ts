export type Choice = 'accepted' | 'declined' | null;
export const consentVersion = '2026-12-26';
export const consentDays = 365;

export function mayLoadAnalytics(host: string, choice: Choice | undefined) {
  return host === 'app.checkbilet.ru' && choice === 'accepted';
}

export const settingsVersion = consentVersion + '-settings';

export type Permissions = {
  analyticsUntil: Date | null;
  adsUntil: Date | null;
  separate?: boolean;
};

export function permissions(
  grant: {
    version: string;
    expiresAt: Date;
    revokedAt: Date | null;
    analyticsUntil: Date | null;
    adsUntil: Date | null;
  },
  now = new Date(),
): Permissions | null {
  if (grant.revokedAt || grant.expiresAt <= now) return null;
  if (grant.version === consentVersion)
    return { analyticsUntil: grant.expiresAt, adsUntil: grant.expiresAt };
  if (grant.version !== settingsVersion) return null;
  const analyticsUntil =
    grant.analyticsUntil && grant.analyticsUntil > now ? grant.analyticsUntil : null;
  const adsUntil = grant.adsUntil && grant.adsUntil > now ? grant.adsUntil : null;
  return analyticsUntil || adsUntil ? { analyticsUntil, adsUntil, separate: true } : null;
}

export function mayLoadAds(host: string, ads: boolean, enabled: boolean) {
  return host === 'app.checkbilet.ru' && ads && enabled;
}
