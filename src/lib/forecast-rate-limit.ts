export const forecastRateLimitNotice = 'Слишком много запросов. Попробуйте чуть позже.';

export function isForecastRateLimited(status: number) {
  return status === 429;
}
