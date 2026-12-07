'use client';

import { useState } from 'react';
import { Search, ScanLine } from 'lucide-react';
import { DIMENSIONS, getSampleScore, PASS_THRESHOLD } from '@/core/evaluation';
import type { QuestionSample, ScoredSample } from '@/types/workbench';
import { EmptyState, Modal, Pagination } from './ui';
import s from './workspace.module.css';

const SAMPLE_PAGE_SIZE = 6;

function SampleDetail({ sample, onClose }: { sample: QuestionSample | ScoredSample; onClose: () => void }) {
  const scored = 'scores' in sample;
  return <Modal title="样本详情" subtitle={`${sample.category} · ${sample.id}`} onClose={onClose} wide>
    <div className={s.sampleDetail}><section><h3><span className={s.questionDot} />问题</h3><p>{sample.question}</p></section>
      <section><h3><span className={s.referenceDot} />参考答案</h3><p>{sample.referenceAnswer}</p></section>
      {scored && <><section><h3><span className={s.answerDot} />模型回答 <span className={s.demoBadge}>演示</span></h3><p>{sample.answer}</p></section>
        <div className={s.detailScores}>{DIMENSIONS.map(dimension => <div key={dimension.key}><span>{dimension.label}</span><strong>{sample.scores[dimension.key]}<small> 分</small></strong></div>)}</div>
        <section className={s.feedback}><h3>评分说明</h3><p>{sample.feedback}</p></section></>}
    </div></Modal>;
}

function SampleRow({ sample, index, scored, onInspect }: {
  sample: QuestionSample | ScoredSample; index: number; scored: boolean; onInspect: () => void;
}) {
  const score = 'scores' in sample ? getSampleScore(sample.scores) : null;
  return <tr><td className={s.sampleIndex}>{String(index + 1).padStart(2, '0')}</td>
    <td><div className={s.questionCell}>{sample.question}</div></td><td><span className={s.categoryTag}>{sample.category}</span></td>
    {scored && score !== null ? <><td><strong className={score >= PASS_THRESHOLD ? s.scoreGood : s.scoreWeak}>{score.toFixed(1)}</strong></td>
      <td><span className={`${s.resultTag} ${score >= PASS_THRESHOLD ? s.resultPassed : s.resultWeak}`}>{score >= PASS_THRESHOLD ? '通过' : '待改进'}</span></td></>
      : <td><div className={s.referenceCell}>{sample.referenceAnswer}</div></td>}
    <td><button className={s.textLink} onClick={onInspect} aria-label={`查看第 ${index + 1} 条样本`}>查看<ScanLine size={13} /></button></td></tr>;
}

export function SampleTable({ samples, scored = false }: { samples: (QuestionSample | ScoredSample)[]; scored?: boolean }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<QuestionSample | ScoredSample | null>(null);
  const filtered = samples.filter(sample => {
    const matchesQuery = `${sample.question} ${sample.referenceAnswer} ${sample.category}`.toLowerCase().includes(query.toLowerCase());
    return matchesQuery && (filter === 'all' || ('scores' in sample && getSampleScore(sample.scores) < PASS_THRESHOLD));
  });
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / SAMPLE_PAGE_SIZE)));
  const offset = (safePage - 1) * SAMPLE_PAGE_SIZE;
  return <><div className={s.tableToolbar}><div className={s.searchField}><Search size={16} /><input aria-label="搜索样本" placeholder="搜索问题、答案或题型…"
    value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} /></div>
    {scored ? <select className={s.compactSelect} aria-label="筛选评测结果" value={filter} onChange={event => { setFilter(event.target.value); setPage(1); }}>
      <option value="all">全部样本</option><option value="weak">待改进样本</option></select> : <span className={s.muted}>独立样本 · 无交叉</span>}</div>
    {filtered.length ? <div className={s.tableScroll}><table className={s.sampleTable}><thead><tr><th>#</th><th>问题</th><th>题型</th>
      {scored ? <><th>综合得分</th><th>结果</th></> : <th>参考答案</th>}<th>操作</th></tr></thead>
      <tbody>{filtered.slice(offset, offset + SAMPLE_PAGE_SIZE).map((sample, index) => <SampleRow key={sample.id} sample={sample}
        index={offset + index} scored={scored} onInspect={() => setSelected(sample)} />)}</tbody></table></div>
      : <EmptyState title="没有找到匹配的样本" description="试试其他关键词，或切换样本筛选条件。" icon={Search} />}
    <Pagination page={safePage} pageSize={SAMPLE_PAGE_SIZE} total={filtered.length} onChange={setPage} />
    {selected && <SampleDetail sample={selected} onClose={() => setSelected(null)} />}
  </>;
}
