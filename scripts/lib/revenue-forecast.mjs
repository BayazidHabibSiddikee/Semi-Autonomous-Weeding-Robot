function number(value, name, max = Infinity) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
    throw new Error('Invalid ' + name + '.');
  }
  return value;
}

/** A planning model. eCPM is the publisher's net revenue per 1,000 impressions. */
export function forecastRevenue(input) {
  if (!input || !/^[A-Z]{3}$/.test(input.currency ?? '')) throw new Error('Use a three-letter currency code.');
  const days = number(input.days, 'days', 31);
  if (!Number.isInteger(days) || days < 1) throw new Error('Days must be an integer from 1 to 31.');
  const dau = number(input.dailyActiveUsers, 'dailyActiveUsers');
  const fixedCosts = number(input.fixedMonthlyCosts, 'fixedMonthlyCosts');
  const variableCostPerUserDay = number(input.costPer1000ActiveUserDays, 'costPer1000ActiveUserDays') / 1000;
  if (!Array.isArray(input.placements) || !input.placements.length) throw new Error('Provide at least one placement.');
  const names = new Set();
  const placements = input.placements.map(p => {
    if (!p || typeof p.name !== 'string' || !p.name.trim() || names.has(p.name) ||
        !['display','rewarded'].includes(p.type)) throw new Error('Invalid or duplicate placement.');
    names.add(p.name);
    const opportunities = number(p.opportunitiesPerUserDay, 'opportunitiesPerUserDay');
    const requestRate = number(p.requestRate, 'requestRate', 1);
    const fillRate = number(p.fillRate, 'fillRate', 1);
    const impressionRate = number(p.impressionRate, 'impressionRate', 1);
    const ecpm = number(p.netEcpm, 'netEcpm');
    const completionRate = p.type === 'rewarded' ? number(p.completionRate, 'completionRate', 1) : null;
    const requestsPerUserDay = opportunities * requestRate;
    const impressionsPerUserDay = requestsPerUserDay * fillRate * impressionRate;
    const revenuePerUserDay = impressionsPerUserDay * ecpm / 1000;
    const userDays = dau * days;
    return { name:p.name, type:p.type, requests:requestsPerUserDay * userDays,
      impressions:impressionsPerUserDay * userDays,
      completedRewards:completionRate === null ? null : impressionsPerUserDay * completionRate * userDays,
      estimatedRevenue:revenuePerUserDay * userDays, revenuePerUserDay };
  });
  const revenuePerUserDay = placements.reduce((sum, p) => sum + p.revenuePerUserDay, 0);
  const estimatedRevenue = revenuePerUserDay * dau * days;
  const variableCosts = variableCostPerUserDay * dau * days;
  const contributionPerDau = (revenuePerUserDay - variableCostPerUserDay) * days;
  const breakEvenDau = fixedCosts === 0 ? 0 : contributionPerDau > 0 ? Math.ceil(fixedCosts / contributionPerDau) : null;
  const result = { currency:input.currency, days, dailyActiveUsers:dau, placements,
    estimatedRevenue, fixedCosts, variableCosts, estimatedOperatingResult:estimatedRevenue - fixedCosts - variableCosts,
    breakEvenDau, contributionPerDau };
  if (![estimatedRevenue,variableCosts,result.estimatedOperatingResult,contributionPerDau,...placements.flatMap(p => [p.requests,p.impressions,p.completedRewards ?? 0,p.estimatedRevenue])]
      .every(Number.isFinite) || (breakEvenDau !== null && !Number.isSafeInteger(breakEvenDau))) throw new Error('Forecast exceeds numeric range.');
  return result;
}
