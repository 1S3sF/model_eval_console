'use client';
import { useEffect, useRef } from 'react';
import { ArrowLeft, RotateCcw } from 'lucide-react';
import { LINE_NAMES, LINE_VALUE_NAMES } from '@/core/iching';
import { formatBeijingInput } from '@/core/time-divination';
import { useDivination } from './use-divination';
import { BaguaArt } from './bagua-art';
import { DivinationReading } from './divination-result';
import d from './divination-view.module.css';

type Controls = ReturnType<typeof useDivination>;

function CastingForm({ controls: c }: { controls: Controls }) {
  return <div className={d.castingForm}><div className={d.methodTabs} aria-label="起卦方式">{[['coins', '三钱六爻'], ['time', '梅花时间']] .map(([value, label]) => <button key={value} aria-pressed={c.method === value} onClick={() => c.reset(value as 'coins' | 'time')}>{label}</button>)}</div>
    <label className={d.field}>心中所问 <span>选填</span><textarea value={c.question} maxLength={500} disabled={c.method === 'coins' && (c.throws.length > 0 || c.busy)} onChange={event => c.setQuestion(event.target.value)} placeholder="写下一件想认真思考的事…" /></label>
    {c.method === 'coins' ? <><p>三枚铜钱，六次成卦。初爻在下，上爻在上；6、9为动爻。</p><button className={d.castButton} disabled={c.busy || c.throws.length === 6} onClick={c.tossCoins}>{c.busy ? '铜钱翻转中…' : c.throws.length === 6 ? '六爻已成' : `掷铜钱 · ${LINE_NAMES[c.throws.length]}（${c.throws.length + 1}/6）`}</button></> : <><label className={d.field}>起卦时间 · 北京时间<input type="datetime-local" min="1901-01-01T00:00" max="2100-12-31T23:59" value={c.time} onChange={event => c.setTime(event.target.value)} /></label><div className={d.timeActions}><button onClick={() => c.setTime(formatBeijingInput(new Date()))}>使用此刻</button><button className={d.castButton} disabled={!c.time} onClick={c.castTime}>按此时间起卦</button></div><p>以农历年支、月、日及时辰取数，可查看完整推演过程。</p></>}
    {c.error && <p role="alert" className={d.error}>{c.error}</p>}
  </div>;
}

function CoinProgress({ controls: c }: { controls: Controls }) {
  const latest = c.throws.at(-1);
  return <div className={d.coinProgress}><div className={d.coins} data-tossing={c.busy} aria-label="铜钱投掷结果">{[0, 1, 2].map(index => <span key={index}>{c.busy ? '☯' : latest?.faces[index] === 3 ? '正' : latest ? '背' : '易'}<i /></span>)}</div>
    <ol className={d.throwList} aria-label="六次投掷记录">{c.throws.map((item, index) => <li key={index}><span>{LINE_NAMES[index]}</span><span>{item.faces.map(face => face === 3 ? '正' : '背').join(' · ')}</span><strong>{item.value} · {LINE_VALUE_NAMES[item.value]}</strong></li>)}</ol><p aria-live="polite">{c.busy ? '正在投掷，请稍候。' : `已记录 ${c.throws.length} / 6 爻`}</p>
  </div>;
}

export function DivinationView({ onClose, onAsk }: { onClose: () => void; onAsk: (prompt: string) => void }) {
  const controls = useDivination();
  const resultRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scrollArea = viewRef.current?.parentElement;
    if (!scrollArea) return;
    const resultTop = resultRef.current ? resultRef.current.getBoundingClientRect().top - scrollArea.getBoundingClientRect().top + scrollArea.scrollTop - 16 : 0;
    scrollArea.scrollTo({ top: resultTop, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }, [controls.result]);
  return <div ref={viewRef} className={d.view} aria-label="周易算卦界面"><header className={d.viewHeader}><div><span>易 · 观象</span><h2>一念起，万象生</h2></div><button onClick={onClose}><ArrowLeft size={15} />返回聊天</button></header>
    <div className={d.ritual}><CastingForm controls={controls} /><div className={d.orbit}><BaguaArt spinning={controls.busy} /><span>{controls.method === 'coins' ? '三钱六爻 · 由下而上' : '年月日时 · 循数成卦'}</span></div></div>
    {controls.method === 'coins' && <CoinProgress controls={controls} />}
    {controls.result && <div ref={resultRef}><DivinationReading result={controls.result} onAsk={onAsk} /></div>}
    <footer className={d.footer}><span>按传统规则计算卦象 · 民俗文化体验，不作确定预测</span><button onClick={() => controls.reset()}><RotateCcw size={14} />重新起卦</button></footer>
  </div>;
}
