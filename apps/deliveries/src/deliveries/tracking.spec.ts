import { bookingProblem, parseCountries, trackingNumber } from './tracking.js';

describe('trackingNumber', () => {
  it('is WS, nine digits and the country', () => {
    expect(trackingNumber('se', () => 7)).toBe('WS777777777SE');
    expect(trackingNumber('SE')).toMatch(/^WS\d{9}SE$/);
  });
});

describe('bookingProblem', () => {
  const countries = parseCountries(' se, no ,DK');

  it('books parcels to the countries the carrier serves', () => {
    expect(bookingProblem('se', 'Demo Post', countries)).toBeNull();
  });

  it('says why it cannot book anywhere else', () => {
    expect(bookingProblem('US', 'Demo Post', countries)).toBe('Demo Post does not deliver to US');
  });
});
