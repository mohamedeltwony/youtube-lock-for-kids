// Wrong-password wait. The first few tries are free; after that the wait doubles from 30 seconds, but it stops
// growing at 15 minutes, so a child pressing keys for days cannot lock the parent out for hours.
export const FREE_ATTEMPTS = 5;
export const MAX_DELAY = 15 * 60000;

export function delayAfter(count) {
  if (count < FREE_ATTEMPTS) return 0;
  return Math.min(MAX_DELAY, 30000 * 2 ** Math.min(count - FREE_ATTEMPTS, 20));
}
