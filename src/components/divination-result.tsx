import type { DivinationResult, Hexagram } from '@/types/iching';
import { LINE_NAMES, TRIGRAMS, buildReadingPrompt } from '@/core/iching';
import d from './divination-view.module.css';

function HexagramFigure({ hexagram, moving = [] }: { hexagram: Hexagram; moving?: number[] }) {
  return <div className={d.hexagram} aria-label={`${hexagram.name}，自下而上${hexagram.lines.map(line => line ? '阳' : '阴').join('、')}`}>
    {[...hexagram.lines].map((line, index) => <div key={index} data-moving={moving.includes(index + 1)}><small>{LINE_NAMES[index]}</small><span className={line ? d.yang : d.yin}><i /><i /></span><b>{moving.includes(index + 1) ? line ? '○' : '×' : ''}</b></div>).reverse()}
  </div>;
}

function HexagramCard({ hexagram, label, moving }: { hexagram: Hexagram; label: string; moving?: number[] }) {
  const upper = TRIGRAMS.find(item => item.xiantian === hexagram.upper)!;
  const lower = TRIGRAMS.find(item => item.xiantian === hexagram.lower)!;
  return <section className={d.hexagramCard}><span>{label} · 第{hexagram.id}卦</span><h3>{hexagram.name}</h3><p>上{upper.name}（{upper.nature}）· 下{lower.name}（{lower.nature}）</p><HexagramFigure hexagram={hexagram} moving={moving} /><blockquote>{hexagram.guaCi}</blockquote></section>;
}

export function DivinationReading({ result, onAsk }: { result: DivinationResult; onAsk: (prompt: string) => void }) {
  return <article className={d.reading} aria-label="起卦结果"><header><div><span>卦象已成</span><h2>{result.primary.name}{result.changed ? ` → ${result.changed.name}` : ' · 静卦'}</h2></div><button onClick={() => onAsk(buildReadingPrompt(result))}>用当前模型解读 ↗</button></header>
    <p className={d.questionSummary}>所问：{result.question || '未填写，作一般取象参考'}<br />{result.method === 'coins' ? '三钱六爻' : '梅花时间起卦'} · {new Date(result.createdAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })}（北京时间）</p>
    <div className={d.hexagramPair}><HexagramCard hexagram={result.primary} label="本卦" moving={result.moving} />{result.changed ? <HexagramCard hexagram={result.changed} label="变卦" /> : <section className={d.still}><span>☯</span><h3>六爻皆静</h3><p>没有动爻，不另立变卦。<br />以本卦卦辞作阅读参考。</p></section>}</div>
    <section className={d.classicText}><h3>动爻与原文</h3>{result.moving.length ? result.moving.map(line => <p key={line}><strong>{LINE_NAMES[line - 1]} · {result.values[line - 1] === 6 ? '老阴变阳' : '老阳变阴'}</strong>{result.primary.yaoCi[line - 1]}</p>) : <p>无动爻。参考本卦卦辞。</p>}{result.moving.length === 6 && result.primary.yong && <p><strong>{result.primary.id === 1 ? '用九' : '用六'}</strong>{result.primary.yong}</p>}</section>
    <details className={d.evidence}><summary>查看起卦依据</summary><ol>{result.evidence.map(item => <li key={item}>{item}</li>)}</ol><p>卦爻辞为《周易》古籍原文；现代解读须另行请求当前聊天模型，卦象由规则计算。</p></details>
  </article>;
}
