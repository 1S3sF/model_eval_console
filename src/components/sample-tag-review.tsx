'use client';
import { useState } from 'react';
import type { EvaluationReport, ScoredSample } from '@/types/workbench';
import { DEFAULT_SAMPLE_TAGS, getSampleTags, normalizeSampleTags, summarizeSampleTags } from '@/core/sample-tags';
import { Button, Modal, Pagination } from './ui';
import { useWorkspace } from './workspace-provider';
import s from './workspace.module.css';
import r from './sample-tag-review.module.css';

function TagEditor({ sample, onSave, onClose }: { sample: ScoredSample; onSave: (tags: string[] | undefined) => void; onClose: () => void }) {
  const [tags, setTags] = useState(getSampleTags(sample));
  const [custom, setCustom] = useState('');
  const [error, setError] = useState('');
  function addTag() {
    try { setTags(normalizeSampleTags([...tags, custom])); setCustom(''); setError(''); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '标签格式无效'); }
  }
  const choices = [...new Set([...DEFAULT_SAMPLE_TAGS, ...getSampleTags(sample), ...tags])];
  return <Modal title="复核样本标签" subtitle="人工复核只影响标签，不修改评分和报告正文。" onClose={onClose} wide>
    <div className={s.sampleDetail}><section><h3>问题</h3><p>{sample.question}</p></section><section><h3>模型回答</h3><p>{sample.answer}</p></section>
      <section><h3>自动标签与依据</h3>{sample.autoTags?.length ? sample.autoTags.map(tag => <p key={tag.label}>{tag.label}：{tag.reason}</p>) : <p>尚无自动标签，旧报告可直接补充人工标签。</p>}</section>
      <fieldset><legend>人工标签（可多选）</legend>{choices.map(tag => <label key={tag} style={{display:'inline-flex',gap:6,margin:8}}><input type="checkbox" checked={tags.includes(tag)} onChange={event => setTags(event.target.checked ? [...tags, tag] : tags.filter(item => item !== tag))} />{tag}</label>)}</fieldset>
      <label className={s.field}>自定义标签<input aria-label="自定义标签" maxLength={30} value={custom} onChange={event => setCustom(event.target.value)} /></label>
      <Button variant="secondary" disabled={!custom.trim()} onClick={addTag}>添加标签</Button>{error && <p role="alert">{error}</p>}
    </div><footer className={s.modalFooter}><Button variant="secondary" onClick={() => onSave(undefined)}>恢复自动标签</Button><Button onClick={() => { try { onSave(normalizeSampleTags(tags)); } catch (cause) { setError(cause instanceof Error ? cause.message : '标签无效'); } }}>保存标签</Button></footer>
  </Modal>;
}

const TAG_PAGE_SIZE = 6;

export function SampleTagReview({ report }: { report: EvaluationReport }) {
  const { saveSampleTags } = useWorkspace();
  const [selectedId, setSelectedId] = useState('');
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(1);
  const summary = summarizeSampleTags(report.results);
  const filtered = report.results.filter(sample => !filter || getSampleTags(sample).includes(filter));
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / TAG_PAGE_SIZE)));
  const selected = report.results.find(sample => sample.id === selectedId);
  function saveTags(tags: string[] | undefined) {
    saveSampleTags({ reportId: report.id, sampleId: selectedId, tags });
    setSelectedId('');
  }
  return <section className={r.review}><h3>样本标签复核</h3><p className={r.help}>自动标签来自评分流程；人工复核后以人工标签为准。占比按全部样本计算，多选时合计可超过 100%。</p>
    <div className={r.chips}>{summary.map(tag => <span key={tag.label}>{tag.label} · {tag.count} 条 · {tag.percentage}%</span>)}</div>
    <label className={s.field}>按标签筛选<select aria-label="筛选样本标签" value={filter} onChange={event => {setFilter(event.target.value);setPage(1);}}><option value="">全部标签</option>{summary.map(tag => <option key={tag.label}>{tag.label}</option>)}</select></label>
    <div className={s.tableScroll}><table className={r.table}><thead><tr><th>问题</th><th>当前标签</th><th>来源</th><th>操作</th></tr></thead><tbody>{filtered.slice((safePage - 1) * TAG_PAGE_SIZE, safePage * TAG_PAGE_SIZE).map(sample => <tr key={sample.id}><td><div className={r.question}>{sample.question}</div></td><td>{getSampleTags(sample).join('、') || '无标签'}</td><td>{sample.manualTags === undefined ? '自动' : '人工复核'}</td><td><button className={s.textLink} onClick={() => setSelectedId(sample.id)}>复核标签</button></td></tr>)}</tbody></table></div>
    {!filtered.length && <p>没有符合条件的样本。</p>}<Pagination page={safePage} pageSize={TAG_PAGE_SIZE} total={filtered.length} onChange={setPage} />
    {selected && <TagEditor key={selected.id} sample={selected} onClose={() => setSelectedId('')} onSave={saveTags} />}
  </section>;
}
