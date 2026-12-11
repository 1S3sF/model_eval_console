export type Line = 0 | 1;
export type LineValue = 6 | 7 | 8 | 9;
export type CoinFace = 2 | 3;
export interface Trigram {
  xiantian: number; pinyin: string; name: string; nature: string;
  english: string; symbol: string; lines: Line[];
}
export interface Hexagram {
  id: number; pinyin: string; name: string; keyword: string;
  upper: number; lower: number; lines: Line[]; binary: string;
  guaCi: string; yaoCi: string[]; yong?: string;
}
export interface CoinThrow { faces: [CoinFace, CoinFace, CoinFace]; value: LineValue }
export interface DivinationResult {
  method: 'coins' | 'time'; question: string; createdAt: string;
  values: LineValue[]; primary: Hexagram; changed: Hexagram | null;
  moving: number[]; evidence: string[];
}
