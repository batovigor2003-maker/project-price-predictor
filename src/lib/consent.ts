export type Choice = 'accepted' | 'declined' | null;
export const consentVersion = '2026-12-26';
export const consentDays = 365;

export function mayLoadAnalytics(host: string, choice: Choice | undefined) {
  return host === 'app.checkbilet.ru' && choice === 'accepted';
}
