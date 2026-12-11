'use client';

import { useState } from 'react';
import { Search, ScanLine } from 'lucide-react';
import { DIMENSIONS, getResultScore } from '@/core/evaluation';
import type { QuestionSample, ScoredSample } from '@/types/workbench';
import { EmptyState, Modal, Pagination } from './ui';
import s from './workspace.module.css';

const SAMPLE_PAGE_SIZE = 6;

/** 有值时按评分结果展示，threshold 为该报告的通过线。 */
export interface SampleScoring { threshold: number; demo: boolean }

function SampleDetail({ sample, demo, onClose }: { sample: QuestionSample | ScoredSample; demo: boolean; onClose: () => void }) {
  const scored = 'scores' in sample;
  return <Modal title="样本详情" subtitle={`${sample.category} · ${sample.id}`} onClose={onClose} wide>
    <div className={s.sampleDetail}><section><h3><span className={s.questionDot} />问题</h3><p>{sample.question}</p></section>
      <section><h3><span className={s.referenceDot} />参考答案</h3><p>{sample.referenceAnswer}</p></section>
      {scored && <><section><h3><span className={s.answerDot} />模型回答 {demo && <span className={s.demoBadge}>演示</span>}</h3><p>{sample.answer}</p></section>
        <div className={s.detailScores}>{DIMENSIONS.map(dimension => <div key={dimension.key}><span>{dimension.label}</span><strong>{sample.scores[dimension.key]}<small> 分</small></strong></div>)}</div>
        {sample.externalScore !== undefined && <p className={s.formHelp}>外部平台综合分：{sample.externalScore}（维度分来自裁判模型）</p>}
        <section className={s.feedback}><h3>评分说明{sample.scoreSource === 'external' ? '（外部平台）' : ''}</h3><p>{sample.feedback}</p></section></>}
    </div></Modal>;
}

function SampleRow({ sample, index, scoring, onInspect }: {
  sample: QuestionSample | ScoredSample; index: number; scoring?: SampleScoring; onInspect: () => void;
}) {
  const score = 'scores' in sample ? getResultScore(sample) : null;
  const passed = score !== null && scoring !== undefined && score >= scoring.threshold;
  return <tr><td className={s.sampleIndex}>{String(index + 1).padStart(2, '0')}</td>
    <td><div className={s.questionCell}>{sample.question}</div></td><td><span className={s.categoryTag}>{sample.category}</span></td>
    {scoring && score !== null ? <><td><strong className={passed ? s.scoreGood : s.scoreWeak}>{score.toFixed(1)}</strong></td>
      <td><span className={`${s.resultTag} ${passed ? s.resultPassed : s.resultWeak}`}>{passed ? '通过' : '未通过'}</span></td></>
      : <td><div className={s.referenceCell}>{sample.referenceAnswer}</div></td>}
    <td><button className={s.textLink} onClick={onInspect} aria-label={`查看第 ${index + 1} 条样本`}>查看<ScanLine size={13} /></button></td></tr>;
}

export function SampleTable({ samples, scoring }: { samples: (QuestionSample | ScoredSample)[]; scoring?: SampleScoring }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<QuestionSample | ScoredSample | null>(null);
  const filtered = samples.filter(sample => {
    const matchesQuery = `${sample.question} ${sample.referenceAnswer} ${sample.category}`.toLowerCase().includes(query.toLowerCase());
    return matchesQuery && (filter === 'all' || (scoring !== undefined && 'scores' in sample && getResultScore(sample) < scoring.threshold));
  });
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / SAMPLE_PAGE_SIZE)));
  const offset = (safePage - 1) * SAMPLE_PAGE_SIZE;
  return <><div className={s.tableToolbar}><div className={s.searchField}><Search size={16} /><input aria-label="搜索样本" placeholder="搜索问题、答案或题型…"
    value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} /></div>
    {scoring ? <select className={s.compactSelect} aria-label="筛选评测结果" value={filter} onChange={event => { setFilter(event.target.value); setPage(1); }}>
      <option value="all">全部样本</option><option value="weak">未通过样本</option></select> : <span className={s.muted}>独立样本 · 无交叉</span>}</div>
    {filtered.length ? <div className={s.tableScroll}><table className={s.sampleTable}><thead><tr><th>#</th><th>问题</th><th>题型</th>
      {scoring ? <><th>综合得分</th><th>结果</th></> : <th>参考答案</th>}<th>操作</th></tr></thead>
      <tbody>{filtered.slice(offset, offset + SAMPLE_PAGE_SIZE).map((sample, index) => <SampleRow key={sample.id} sample={sample}
        index={offset + index} scoring={scoring} onInspect={() => setSelected(sample)} />)}</tbody></table></div>
      : <EmptyState title="没有找到匹配的样本" description="试试其他关键词，或切换样本筛选条件。" icon={Search} />}
    <Pagination page={safePage} pageSize={SAMPLE_PAGE_SIZE} total={filtered.length} onChange={setPage} />
    {selected && <SampleDetail sample={selected} demo={scoring?.demo ?? true} onClose={() => setSelected(null)} />}
  </>;
}
