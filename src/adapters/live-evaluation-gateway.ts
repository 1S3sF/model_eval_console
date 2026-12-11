import { getReportThreshold, summarizeResults } from '../core/evaluation.ts';
import { buildReportFacts, getCustomSections, type WrittenReport } from '../core/report-writer.ts';
import { isRecord } from '../utils/guards.ts';
import { mapWithConcurrency } from '../utils/run-pool.ts';
import { createTrainingGateway } from './training-gateway.ts';
import type { JudgeVerdict } from '../core/judge.ts';
import type { EvaluationReport, ReportSettings, ReportWritingOptions, ScoredSample, WorkbenchGateway } from '../types/workbench.ts';
import type { ModelEndpointInfo } from '../types/model-endpoint.ts';

/** 同时进行的模型请求数，兼顾速度与供应商限流。 */
const REQUEST_CONCURRENCY = 3;

async function postEvaluation<Result>(body: Record<string, unknown>): Promise<Result> {
  const response = await fetch('/api/evaluation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const result: unknown = await response.json();
  if (!response.ok) throw new Error(isRecord(result) && typeof result.error === 'string' ? result.error : '评测请求失败。');
  return result as Result;
}

/** 依据当前样本分数重新汇总指标，并请报告模型按章节撰写。导入外部评分后也用它重写报告。 */
export async function composeLiveReport(report: EvaluationReport, settings: ReportSettings): Promise<EvaluationReport> {
  const passThreshold = getReportThreshold(report);
  const metrics = summarizeResults(report.results, passThreshold);
  const sections = getCustomSections(settings.sections);
  const written = await postEvaluation<WrittenReport & { writer: ModelEndpointInfo }>({ stage: 'report', sections,
    facts: buildReportFacts({ topic: report.topic, model: report.model, metrics, results: report.results, passThreshold }) });
  return { ...report, metrics, conclusion: written.conclusion, recommendations: written.recommendations,
    document: { sections: structuredClone(settings.sections), generatedAt: new Date().toISOString(), mode: 'live',
      writer: { name: written.writer.name, baseUrl: written.writer.baseUrl, modelId: written.writer.modelId }, customContent: written.customContent } };
}

async function writeReport(options: ReportWritingOptions): Promise<EvaluationReport> {
  const draft: EvaluationReport = { id: crypto.randomUUID(), runId: options.runId, datasetId: options.dataset.id,
    topic: options.dataset.config.topic, createdAt: new Date().toISOString(), model: { ...options.model }, results: options.results,
    metrics: summarizeResults(options.results, options.passThreshold), conclusion: '', recommendations: [], isDemo: false,
    passThreshold: options.passThreshold, ...(options.dataset.evaluationSource ? { evaluationSource: options.dataset.evaluationSource } : {}) };
  return composeLiveReport(draft, options.settings);
}

/** 真实评测：被测模型回答、裁判模型打分、报告模型撰写，均经本站服务端转发。 */
export function createLiveEvaluationGateway(trainingQuestions: string[] = []): WorkbenchGateway {
  return {
    generateDataset: createTrainingGateway(trainingQuestions).generateDataset,
    async inferSamples({ dataset, onProgress }) {
      return mapWithConcurrency({ items: dataset.evaluationSamples, limit: REQUEST_CONCURRENCY, onProgress,
        task: async sample => ({ sampleId: sample.id, answer: (await postEvaluation<{ answer: string }>({ stage: 'infer', question: sample.question })).answer }) });
    },
    async scoreSamples({ dataset, predictions, onProgress }) {
      const answers = new Map(predictions.map(prediction => [prediction.sampleId, prediction.answer]));
      return mapWithConcurrency({ items: dataset.evaluationSamples, limit: REQUEST_CONCURRENCY, onProgress, task: async (sample): Promise<ScoredSample> => {
        const answer = answers.get(sample.id);
        if (answer === undefined) throw new Error(`样本 ${sample.id} 缺少模型回答。`);
        const verdict = await postEvaluation<JudgeVerdict>({ stage: 'score', question: sample.question, referenceAnswer: sample.referenceAnswer, answer });
        return { ...sample, answer, ...verdict, scoreSource: 'judge' };
      } });
    },
    writeReport,
  };
}
