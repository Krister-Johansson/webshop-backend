import { randomInt } from 'node:crypto';

/** A tracking number in the usual parcel form: two letters, nine digits, the country. */
export function trackingNumber(
  country: string,
  random: (max: number) => number = randomInt,
): string {
  const digits = Array.from({ length: 9 }, () => random(10)).join('');
  return `WS${digits}${country.slice(0, 2).toUpperCase()}`;
}

/** Why the carrier will not take a parcel to this country, or null when it will. */
export function bookingProblem(
  country: string,
  carrier: string,
  countries: string[],
): string | null {
  const code = country.trim().toUpperCase();
  return countries.includes(code) ? null : `${carrier} does not deliver to ${code}`;
}

/** Reads `SE,NO,DK` into upper-case codes. */
export function parseCountries(value: string): string[] {
  return value
    .split(',')
    .map((code) => code.trim().toUpperCase())
    .filter(Boolean);
}
