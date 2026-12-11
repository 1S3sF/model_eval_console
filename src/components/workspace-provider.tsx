'use client';

import { createContext, useContext, useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import { loadWorkspace, saveWorkspace } from '@/adapters/browser-storage';
import { DEFAULT_SETTINGS } from '@/adapters/seed-workspace';
import { DEFAULT_REPORT_SETTINGS } from '@/core/report-document';
import { workspaceReducer } from '@/core/workspace';
import type { ChatSession, ConnectionSettings, Dataset, EvaluationReport, ModelCredential, ReportSettings, RunRequest, ScoredSample, WorkspaceState } from '@/types/workbench';
import { useRunner } from './use-runner';

interface WorkspaceContextValue {
  state: WorkspaceState;
  ready: boolean;
  warning: string;
  toast: { message: string; tone: 'info' | 'success' | 'error' } | null;
  busy: boolean;
  generatorMode: 'generate' | 'pipeline' | null;
  openGenerator: (mode: 'generate' | 'pipeline' | null) => void;
  startRun: (request: RunRequest) => Promise<string | undefined>;
  saveSettings: (settings: ConnectionSettings) => void;
  addEvaluationSet: (dataset: Dataset) => void;
  saveReportSettings: (settings: ReportSettings) => void;
  replaceReport: (report: EvaluationReport) => void;
  saveReportScores: (options: { reportId: string; results: ScoredSample[] }) => void;
  saveSampleTags: (options: { reportId: string; sampleId: string; tags: string[] | undefined }) => void;
  saveChat: (session: ChatSession) => void;
  modelCredential: ModelCredential;
  rememberModelCredential: (credential: ModelCredential) => void;
  notify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const INITIAL_STATE: WorkspaceState = { version: 1, datasets: [], runs: [], reports: [], settings: DEFAULT_SETTINGS,
  evaluationSets: [], reportSettings: DEFAULT_REPORT_SETTINGS, chats: [] };
const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
const TOAST_DURATION_MS = 4200;

function useWorkspaceState() {
  const [state, dispatch] = useReducer(workspaceReducer, INITIAL_STATE);
  const [ready, setReady] = useState(false);
  const [warning, setWarning] = useState('');
  const canPersistRef = useRef(false);
  useEffect(() => {
    const loaded = loadWorkspace();
    canPersistRef.current = loaded.canPersist;
    dispatch({ type: 'hydrate', state: loaded.state });
    setWarning(loaded.warning);
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready || !canPersistRef.current) return;
    const error = saveWorkspace(state);
    if (error) setWarning(error);
  }, [state, ready]);
  return { state, dispatch, ready, warning };
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { state, dispatch, ready, warning } = useWorkspaceState();
  const [toast, setToast] = useState<WorkspaceContextValue['toast']>(null);
  const [generatorMode, openGenerator] = useState<'generate' | 'pipeline' | null>(null);
  const [modelCredential, setModelCredential] = useState<ModelCredential>({ baseUrl: '', apiKey: '' });
  function notify(message: string, tone: 'info' | 'success' | 'error' = 'info') {
    setToast({ message, tone });
  }
  const startRun = useRunner({ dispatch, notify, reportSettings: state.reportSettings,trainingQuestions:state.datasets.flatMap(dataset=>dataset.trainingSamples.map(sample=>sample.question)) });
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [toast]);
  function saveSettings(settings: ConnectionSettings) {
    dispatch({ type: 'settings', settings });
    notify('接入资料已保存。', 'success');
  }
  return <WorkspaceContext.Provider value={{ state, ready, warning, toast,
    busy: state.runs.some(run => run.status === 'running'), generatorMode,
    openGenerator, startRun, saveSettings, notify,
    addEvaluationSet: dataset => dispatch({ type: 'evaluation-set', dataset }),
    saveReportSettings: settings => dispatch({ type: 'report-settings', settings }),
    replaceReport: report => dispatch({ type: 'report-document', report }),
    saveReportScores: options => dispatch({ type: 'report-scores', ...options }),
    saveSampleTags: options => dispatch({ type: 'sample-tags', ...options }),
    saveChat: session => dispatch({ type: 'chat', session }),
    modelCredential, rememberModelCredential: credential => setModelCredential({ ...credential, baseUrl: credential.baseUrl.trim() }),
  }}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error('工作台组件必须位于 WorkspaceProvider 内。');
  return context;
}
