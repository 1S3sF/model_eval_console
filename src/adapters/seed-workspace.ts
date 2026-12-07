import { DEFAULT_DATASET_CONFIG } from '../core/datasets.ts';
import { DEFAULT_REPORT_SETTINGS } from '../core/report-document.ts';
import { buildDemoDataset, buildDemoPredictions, buildDemoReport, buildDemoScores } from './demo-fixtures.ts';
import type { ConnectionSettings, WorkflowRun, WorkspaceState } from '../types/workbench.ts';

export const DEFAULT_SETTINGS: ConnectionSettings = {
  difyBaseUrl: '', generationWorkflow: '', reportWorkflow: '',
  model: { name: '通用问答模型 · Demo', baseUrl: '', modelId: '' },
};
const DAY_MS = 24 * 60 * 60 * 1000;
const SEED_BASELINES = [72, 75, 79, 80, 83, 86] as const;

export function createSeedWorkspace(): WorkspaceState {
  const now = Date.now();
  const dataset = buildDemoDataset({ config: DEFAULT_DATASET_CONFIG, id: 'demo-general-qa',
    createdAt: new Date(now - 7 * DAY_MS).toISOString() });
  const secondDataset = buildDemoDataset({ config: { ...DEFAULT_DATASET_CONFIG, topic: '产品使用助手', sampleCount: 60 },
    id: 'demo-product-qa', createdAt: new Date(now - DAY_MS / 2).toISOString() });
  const reports = SEED_BASELINES.map((baseline, index) => buildDemoReport({
    runId: `demo-run-${index + 1}`, dataset, model: { ...DEFAULT_SETTINGS.model, name: `通用问答模型 · v${index + 1}（示例）` },
    results: buildDemoScores({ samples: dataset.evaluationSamples,
      predictions: buildDemoPredictions(dataset.evaluationSamples), baseline }),
    createdAt: new Date(now - (SEED_BASELINES.length - index - 1) * DAY_MS - DAY_MS / 12).toISOString(),
  })).reverse();
  const runs: WorkflowRun[] = reports.map(report => ({
    id: report.runId, title: report.topic, kind: 'evaluate', status: 'succeeded',
    request: { kind: 'evaluate', dataset, model: report.model }, createdAt: report.createdAt,
    finishedAt: report.createdAt, stage: 'report', completed: 1, total: 1,
    stages: ['infer', 'score', 'report'].map(name => ({ name: name as 'infer' | 'score' | 'report',
      startedAt: report.createdAt, finishedAt: report.createdAt })),
    datasetId: dataset.id, reportId: report.id, isDemo: true,
  }));
  return { version: 1, datasets: [secondDataset, dataset], reports, runs, settings: DEFAULT_SETTINGS,
    evaluationSets: [], reportSettings: structuredClone(DEFAULT_REPORT_SETTINGS), chats: [] };
}
