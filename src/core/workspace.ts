import type { ChatSession, ConnectionSettings, Dataset, EvaluationReport, ReportSettings, ScoredSample, WorkflowEvent, WorkflowRun, WorkspaceState } from '../types/workbench.ts';
import { normalizeSampleTags } from './sample-tags.ts';
import { getReportThreshold, summarizeResults } from './evaluation.ts';

export type WorkspaceAction =
  | { type: 'hydrate'; state: WorkspaceState }
  | { type: 'start'; run: WorkflowRun }
  | { type: 'event'; runId: string; event: WorkflowEvent }
  | { type: 'finish'; runId: string }
  | { type: 'fail'; runId: string; error: string }
  | { type: 'settings'; settings: ConnectionSettings };
export type ExtendedWorkspaceAction = WorkspaceAction
  | { type: 'evaluation-set'; dataset: Dataset }
  | { type: 'report-settings'; settings: ReportSettings }
  | { type: 'report-document'; report: EvaluationReport }
  | { type: 'report-scores'; reportId: string; results: ScoredSample[] }
  | { type: 'sample-tags'; reportId: string; sampleId: string; tags: string[] | undefined }
  | { type: 'chat'; session: ChatSession };

export function updateRunEvent(run: WorkflowRun, event: WorkflowEvent): WorkflowRun {
  if (event.type === 'dataset') return { ...run, datasetId: event.dataset.id };
  if (event.type === 'report') return { ...run, reportId: event.report.id };
  if (event.type === 'progress') return { ...run, completed: event.completed };
  const now = new Date().toISOString();
  return { ...run, stage: event.stage, total: event.total, completed: 0,
    stages: [...run.stages.map(stage => stage.finishedAt ? stage : { ...stage, finishedAt: now }),
      { name: event.stage, startedAt: now }] };
}

export function workspaceReducer(state: WorkspaceState, action: ExtendedWorkspaceAction): WorkspaceState {
  if (action.type === 'hydrate') return action.state;
  if (action.type === 'settings') return { ...state, settings: action.settings };
  if (action.type === 'evaluation-set') return { ...state, evaluationSets: [action.dataset, ...state.evaluationSets] };
  if (action.type === 'report-settings') return { ...state, reportSettings: action.settings };
  // 只合并撰写产物，保留撰写期间用户在当前状态里改过的标签。
  if (action.type === 'report-document') return { ...state, reports: state.reports.map(report => report.id !== action.report.id ? report
    : { ...report, document: action.report.document, conclusion: action.report.conclusion, recommendations: action.report.recommendations }) };
  if (action.type === 'report-scores') return { ...state, reports: state.reports.map(report => report.id !== action.reportId ? report
    : { ...report, results: action.results, metrics: summarizeResults(action.results, getReportThreshold(report)) }) };
  if (action.type === 'sample-tags') return { ...state, reports: state.reports.map(report => report.id !== action.reportId ? report : { ...report,
    results: report.results.map(sample => sample.id !== action.sampleId ? sample : { ...sample, manualTags: action.tags === undefined ? undefined : normalizeSampleTags(action.tags) }) }) };
  if (action.type === 'chat') return { ...state, chats: [action.session, ...state.chats.filter(session => session.id !== action.session.id)] };
  if (action.type === 'start') return { ...state, runs: [action.run, ...state.runs] };
  const runs = state.runs.map(run => {
    if (run.id !== action.runId) return run;
    if (action.type === 'event') return updateRunEvent(run, action.event);
    const finishedAt = new Date().toISOString();
    if (action.type === 'fail') return { ...run, status: 'failed' as const, error: action.error, finishedAt };
    return { ...run, status: 'succeeded' as const, completed: run.total, finishedAt,
      stages: run.stages.map(stage => ({ ...stage, finishedAt: stage.finishedAt ?? finishedAt })) };
  });
  if (action.type !== 'event') return { ...state, runs };
  const { event } = action;
  if (event.type === 'dataset') return event.dataset.config.purpose==='evaluation'
    ?{...state,runs,evaluationSets:[event.dataset,...state.evaluationSets]}:{ ...state, runs, datasets: [event.dataset, ...state.datasets] };
  if (event.type === 'report') return { ...state, runs, reports: [event.report, ...state.reports] };
  return { ...state, runs };
}
