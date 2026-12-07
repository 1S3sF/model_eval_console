import { DIMENSIONS } from '@/core/evaluation';
import type { EvaluationReport } from '@/types/workbench';
import s from './workspace.module.css';

export function DimensionBars({ report }: { report: EvaluationReport }) {
  return <div className={s.dimensionBars}>{DIMENSIONS.map(dimension => <div key={dimension.key} className={s.dimensionRow}>
    <div><span><i style={{ background: dimension.color }} />{dimension.label}</span><strong>{report.metrics[dimension.key].toFixed(1)}<small> / 100</small></strong></div>
    <div className={s.dimensionTrack}><span style={{ width: `${report.metrics[dimension.key]}%`, background: dimension.color }} /></div>
  </div>)}</div>;
}
