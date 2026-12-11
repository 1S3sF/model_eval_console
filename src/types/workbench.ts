export type ViewName = 'overview' | 'datasets' | 'evaluation_sets' | 'evaluations' | 'reports' | 'chat' | 'settings';
export type RunKind = 'generate' | 'batch' | 'evaluate' | 'pipeline';
export type RunStatus = 'running' | 'succeeded' | 'failed' | 'interrupted';
export type StageName = 'generate' | 'infer' | 'score' | 'report';
export type SampleSplit = 'train' | 'evaluation';

export interface DatasetConfig {
  purpose?: 'evaluation';
  dify?: import('./dify.ts').DifyFormConfig;
  topic: string;
  requirements: string;
  sampleCount: number;
  trainRatio: number;
  role?: string;
  scenario?: string;
}

export interface QuestionSample {
  id: string;
  question: string;
  referenceAnswer: string;
  category: string;
}

export interface Dataset {
  id: string;
  config: DatasetConfig;
  createdAt: string;
  trainingSamples: QuestionSample[];
  evaluationSamples: QuestionSample[];
  isDemo: boolean;
  source?: { kind: 'dify'; messageIds: string[] };
  generation?: { mode: 'single' | 'batch'; batchId?: string; filename?: string; row?: number };
  evaluationSource?: EvaluationSource;
}

export interface EvaluationSource {
  kind: 'knowledge' | 'benchmark' | 'rewrite' | 'dify';
  reference: string;
  instructions: string;
  sourceDatasetId?: string;
}

export type ReportSectionKind = 'information' | 'summary' | 'recommendations' | 'samples' | 'custom';
export interface ReportSection { id: string; title: string; kind: ReportSectionKind; enabled: boolean }
export interface ReportSettings { sections: ReportSection[]; writer: ModelConnection; feishuTarget: string }
export interface ReportDocument {
  sections: ReportSection[]; writer: ModelConnection; generatedAt: string; mode: 'demo' | 'live';
  /** 报告模型为自定义章节撰写的正文，键为章节 id。 */
  customContent?: Record<string, string>;
}

export interface ChatMessage {
  id: string; role: 'user' | 'assistant'; content: string;
}
export interface ChatSession {
  id: string; title: string; createdAt: string; model: ModelConnection;
  mode: 'demo' | 'live'; messages: ChatMessage[];
  systemPrompt?: string;
}

export interface ModelConnection {
  name: string;
  baseUrl: string;
  modelId: string;
}

export interface ModelCredential { baseUrl: string; apiKey: string }
export interface DifyServiceDetails { baseUrl: string; inputExample: string; outputExample: string }
export type ScoringSource = 'unconfigured' | 'dify' | 'report-model';

export interface ConnectionSettings {
  difyBaseUrl: string;
  generationWorkflow: string;
  reportWorkflow: string;
  model: ModelConnection;
  evaluationDify?: DifyServiceDetails;
  generationInputs?: string;
  generationOutputs?: string;
  scoringSource?: ScoringSource;
}

export interface Prediction {
  sampleId: string;
  answer: string;
}

export interface DimensionScores {
  accuracy: number;
  completeness: number;
  relevance: number;
}

export type ScoreSource = 'judge' | 'external';

export interface ScoredSample extends QuestionSample {
  answer: string;
  scores: DimensionScores;
  feedback: string;
  /** 未设置表示演示评分。 */
  scoreSource?: ScoreSource;
  /** 外部平台只给综合分时记录在此，优先于三维平均。 */
  externalScore?: number;
  autoTags?: { label: string; reason: string }[];
  manualTags?: string[];
}

export interface ReportMetrics extends DimensionScores {
  overall: number;
  passRate: number;
  passedCount: number;
  sampleCount: number;
}

export interface EvaluationReport {
  id: string;
  runId: string;
  datasetId: string;
  topic: string;
  createdAt: string;
  model: ModelConnection;
  results: ScoredSample[];
  metrics: ReportMetrics;
  conclusion: string;
  recommendations: string[];
  isDemo: boolean;
  /** 未设置的历史报告按 PASS_THRESHOLD 计算。 */
  passThreshold?: number;
  evaluationSource?: EvaluationSource;
  document?: ReportDocument;
}

export type RunRequest =
  | { kind: 'generate'; config: DatasetConfig; source?: 'dify' }
  | { kind: 'batch'; configs: DatasetConfig[]; filename: string; source?: 'dify' }
  | { kind: 'evaluate'; dataset: Dataset; model: ModelConnection; passThreshold?: number }
  | { kind: 'pipeline'; config: DatasetConfig; model: ModelConnection }
  /** 真实全流程：config 为训练集生成配置，evaluationConfig 为评测集生成配置。 */
  | { kind: 'pipeline'; source: 'dify'; config: DatasetConfig; evaluationConfig: DatasetConfig; model: ModelConnection; passThreshold: number };

export interface StageRecord {
  name: StageName;
  startedAt: string;
  finishedAt?: string;
}

export interface WorkflowRun {
  id: string;
  kind: RunKind;
  title: string;
  status: RunStatus;
  request: RunRequest;
  createdAt: string;
  finishedAt?: string;
  stage: StageName;
  completed: number;
  total: number;
  stages: StageRecord[];
  datasetId?: string;
  reportId?: string;
  error?: string;
  isDemo: boolean;
}

export type WorkflowEvent =
  | { type: 'stage'; stage: StageName; total: number }
  | { type: 'progress'; completed: number }
  | { type: 'dataset'; dataset: Dataset }
  | { type: 'report'; report: EvaluationReport };

export interface WorkspaceState {
  version: 1;
  datasets: Dataset[];
  reports: EvaluationReport[];
  runs: WorkflowRun[];
  settings: ConnectionSettings;
  evaluationSets: Dataset[];
  reportSettings: ReportSettings;
  chats: ChatSession[];
}

export interface WorkbenchGateway {
  generateDataset(config: DatasetConfig): Promise<Dataset>;
  inferSamples(options: {
    dataset: Dataset;
    model: ModelConnection;
    onProgress: (completed: number) => void;
  }): Promise<Prediction[]>;
  scoreSamples(options: {
    dataset: Dataset;
    predictions: Prediction[];
    onProgress: (completed: number) => void;
  }): Promise<ScoredSample[]>;
  writeReport(options: ReportWritingOptions): Promise<EvaluationReport>;
}

export interface ReportWritingOptions {
  runId: string;
  dataset: Dataset;
  model: ModelConnection;
  results: ScoredSample[];
  passThreshold: number;
  settings: ReportSettings;
}
