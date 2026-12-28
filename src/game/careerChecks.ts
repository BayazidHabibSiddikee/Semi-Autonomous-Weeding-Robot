import checks from '../../functions/careerChecks.json';

export const CAREER_CHECKS = checks;
export function getCareerCheck(level:number) {
  return checks.find(check=>check.level===level);
}
export function normalizeCareerChecks(value:unknown):number[] {
  return Array.isArray(value) ? [...new Set(value.filter((n):n is number=>Number.isInteger(n) && n>=2 && n<=10))].sort((a,b)=>a-b) : [];
}
