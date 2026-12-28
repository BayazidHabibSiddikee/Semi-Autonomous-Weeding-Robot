export const MARKET_MULTIPLIERS=Object.freeze({bangladesh:1,india:1.08,nepal:1.04,united_states:1.35,united_kingdom:1.28});
export function cloudCropPrice(base,demand,countryId) {
  if (!Object.hasOwn(MARKET_MULTIPLIERS,countryId) || !Number.isFinite(base) || !Number.isFinite(demand) || base<0 || demand<0) return null;
  return Math.max(12,Math.round(base*MARKET_MULTIPLIERS[countryId]*demand));
}
