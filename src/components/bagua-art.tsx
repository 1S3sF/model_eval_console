import { TRIGRAMS } from '@/core/iching';
import d from './divination-view.module.css';

const RING_ORDER = [1, 5, 6, 7, 8, 4, 3, 2];

export function BaguaArt({ className = '', spinning = false }: { className?: string; spinning?: boolean }) {
  return <svg viewBox="-230 -230 460 460" className={`${d.baguaArt} ${className}`} data-spinning={spinning} aria-hidden="true">
    <circle r="210" fill="none" stroke="currentColor" strokeWidth="1" opacity=".35" /><circle r="200" fill="none" stroke="currentColor" strokeDasharray="1 7" opacity=".65" />
    <g className={d.ring}><circle r="178" fill="none" stroke="currentColor" opacity=".3" />{RING_ORDER.map((number, index) => {
      const trigram = TRIGRAMS.find(item => item.xiantian === number)!;
      return <g key={number} transform={`rotate(${index * 45}) translate(0 -147)`}>{[...trigram.lines].reverse().map((line, lineIndex) => <g key={lineIndex} transform={`translate(0 ${lineIndex * 10})`}>
        {line ? <path d="M-23 0 H23" /> : <path d="M-23 0 H-6 M6 0 H23" />}</g>)}<text x="0" y="-16" textAnchor="middle" fill="currentColor" stroke="none" fontSize="15">{trigram.name}</text></g>;
    })}</g><circle r="91" fill="none" stroke="currentColor" opacity=".4" /><circle r="77" fill="none" stroke="currentColor" strokeDasharray="3 6" opacity=".5" />
    <g className={d.taiji}><circle r="58" fill="#dfbf7d" /><path d="M0 -58 A58 58 0 0 1 0 58 A29 29 0 0 1 0 0 A29 29 0 0 0 0 -58" fill="#173e3a" /><circle cy="-29" r="8" fill="#173e3a" /><circle cy="29" r="8" fill="#dfbf7d" /></g>
  </svg>;
}
