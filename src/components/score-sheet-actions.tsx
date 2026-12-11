'use client';
import { useRef, useState } from 'react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { applyExternalScores } from '@/core/score-sheet';
import { downloadScoreSheet, readScoreSheet } from '@/adapters/score-sheet-file';
import type { EvaluationReport } from '@/types/workbench';
import { Button } from './ui';
import { useWorkspace } from './workspace-provider';

/** 导出评分表交外部平台打分，再导回人工评分列覆盖当前分数。 */
export function ScoreSheetActions({ report, disabled }: { report: EvaluationReport; disabled: boolean }) {
  const { saveReportScores, notify } = useWorkspace();
  const inputRef = useRef<HTMLInputElement>(null);
  const [working, setWorking] = useState(false);
  async function run(task: () => Promise<void>) {
    setWorking(true);
    try { await task(); } catch (cause) { notify(cause instanceof Error ? cause.message : 'Excel 处理失败。', 'error'); }
    finally { setWorking(false); }
  }
  async function importSheet(file: File) {
    const { results, updatedCount } = applyExternalScores(report, await readScoreSheet(file));
    if (!updatedCount) { notify('评分表中没有填写人工评分列，未做改动。'); return; }
    saveReportScores({ reportId: report.id, results });
    notify(`已导入 ${updatedCount} 条外部评分并重算指标。结论和建议仍是旧的，点击「按配置生成报告」更新。`, 'success');
  }
  return <>
    <Button variant="secondary" disabled={disabled || working} onClick={() => void run(() => downloadScoreSheet(report))}><FileSpreadsheet size={14} />导出 Excel</Button>
    <Button variant="secondary" disabled={disabled || working} onClick={() => inputRef.current?.click()}><Upload size={14} />导入外部评分</Button>
    <input ref={inputRef} type="file" hidden accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void run(() => importSheet(file)); }} />
  </>;
}
