import type { RunKind, RunRequest, StageName, WorkflowRun } from '../types/workbench.ts';

export const STAGE_LABELS: Record<StageName, string> = {
  generate: '生成数据', infer: '模型回答', score: '样本评分', report: '报告汇总',
};
export const RUN_LABELS: Record<RunKind, string> = {
  generate: '数据生成', batch: '批量生成', evaluate: '模型评测', pipeline: '全流程运行',
};
export const STATUS_LABELS = {
  running: '运行中', succeeded: '已完成', failed: '失败', interrupted: '已中断',
} as const;

export function getRunStages(kind: RunKind): StageName[] {
  if (isGenerationRun(kind)) return ['generate'];
  if (kind === 'evaluate') return ['infer', 'score', 'report'];
  return ['generate', 'infer', 'score', 'report'];
}

export function getRunProgress(run: WorkflowRun): number {
  if (run.status === 'succeeded') return 100;
  const stages = getRunStages(run.kind);
  const stageIndex = stages.indexOf(run.stage);
  const stageProgress = run.total > 0 ? Math.min(run.completed / run.total, 1) : 0;
  return Math.round((stageIndex + stageProgress) / stages.length * 100);
}

export function createRun(request: RunRequest): WorkflowRun {
  const topic = request.kind === 'batch' ? `${request.filename} · ${request.configs.length} 组`
    : request.kind === 'evaluate' ? request.dataset.config.topic : request.config.topic.trim();
  return {
    id: crypto.randomUUID(), kind: request.kind, title: topic, status: 'running', request,
    createdAt: new Date().toISOString(), stage: getRunStages(request.kind)[0],
    completed: 0, total: 1, stages: [], isDemo: request.kind === 'evaluate' ? request.dataset.isDemo : !('source' in request && request.source === 'dify'),
    ...(request.kind === 'evaluate' ? { datasetId: request.dataset.id } : {}),
  };
}

export function isGenerationRun(kind: RunKind): boolean {
  return kind === 'generate' || kind === 'batch';
}

export function getRunDataPurpose(request:RunRequest):'training'|'evaluation'{
  const config=request.kind==='batch'?request.configs[0]:request.kind==='evaluate'?request.dataset.config:request.config;
  return config?.purpose==='evaluation'?'evaluation':'training';
}

export function recoverRuns(runs: WorkflowRun[]): WorkflowRun[] {
  return runs.map(run => run.status === 'running'
    ? { ...run, status: 'interrupted', error: '页面已刷新，任务被中断。可以重新运行。' }
    : run);
}
