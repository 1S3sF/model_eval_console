import { castCoinFaces } from '../core/iching.ts';
import type { CoinThrow } from '../types/iching.ts';

export function tossThreeCoins(): CoinThrow {
  const bytes = crypto.getRandomValues(new Uint8Array(3));
  return castCoinFaces([...bytes].map(value => value % 2 === 0 ? 2 : 3));
}
