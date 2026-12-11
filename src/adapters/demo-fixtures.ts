import { splitSamples } from '../core/datasets.ts';
import { getRecommendations, getSampleScore, PASS_THRESHOLD, summarizeResults } from '../core/evaluation.ts';
import type { Dataset, DatasetConfig, EvaluationReport, ModelConnection, Prediction, QuestionSample, ScoredSample } from '../types/workbench.ts';

const QUESTION_TEMPLATES = [
  ['基础理解', '应当如何理解其中的核心概念', '先明确概念的定义、使用范围和必要前提，再用一个简单案例解释其作用。'],
  ['实际应用', '如何制定一个切实可行的行动计划', '明确目标与限制条件，将目标拆成可执行步骤，并为每一步设定检查方式。'],
  ['分析推理', '遇到相互矛盾的信息时应该怎样判断', '比较来源的可信程度、发布时间及原始证据，区分事实与观点，标记暂时无法核实的部分。'],
  ['边界条件', '什么情况下需要补充信息后再作答', '当关键背景、具体目标或适用条件缺失时，应先提出明确的澄清问题，再给出有条件的建议。'],
  ['实际应用', '怎样向初学者解释一个复杂问题', '先给出通俗定义，再按步骤解释，结合贴近生活的例子，最后检查对方是否理解。'],
  ['基础理解', '如何辨别可靠的信息来源', '检查发布主体、原始出处、证据质量和时效性，并用相互独立的来源交叉核实。'],
  ['分析推理', '如何比较两种不同的解决方案', '围绕目标、实施成本、适用条件和潜在限制建立一致的比较标准，说明各自的取舍。'],
  ['复杂场景', '面对资源有限的情况应该怎样确定优先级', '根据影响范围、紧迫程度和实施成本排序，优先处理收益明确且能验证效果的事项。'],
  ['边界条件', '如果无法确定答案，应该怎样回应', '明确说明当前不确定的部分，解释判断依据，给出可验证的后续步骤，避免编造结论。'],
  ['复杂场景', '怎样验证一个解决方案是否有效', '事先设定成功标准，记录执行前后的变化，用可重复的方式检验效果，并根据结果调整。'],
] as const;

const SCENARIOS = ['日常咨询', '学习辅导', '工作协作', '新手入门', '方案讨论', '问题排查', '信息核验', '决策支持', '操作指引', '复盘总结'] as const;
const SCORE_VARIATION = [7, 3, -2, 10, -16, 4, 0, 6, -9, 2] as const;

export function buildDemoSamples(options: { config: DatasetConfig; datasetId: string }): QuestionSample[] {
  return Array.from({ length: options.config.sampleCount }, (_, index) => {
    const template = QUESTION_TEMPLATES[index % QUESTION_TEMPLATES.length];
    const scenario = options.config.scenario || SCENARIOS[Math.floor(index / QUESTION_TEMPLATES.length) % SCENARIOS.length];
    const cycle = Math.floor(index / (QUESTION_TEMPLATES.length * SCENARIOS.length)) + 1;
    return { id: `${options.datasetId}-${index + 1}`, category: template[0],
      question: `在「${options.config.topic}」的${scenario}中，${template[1]}？${options.config.scenario ? `（案例 ${index + 1}）` : cycle > 1 ? `（情境 ${cycle}）` : ''}`,
      referenceAnswer: `${template[2]}本示例用于演示「${options.config.topic}」的问答数据结构，实际内容需由生成工作流提供。` };
  });
}

export function buildDemoDataset(options: { config: DatasetConfig; id?: string; createdAt?: string }): Dataset {
  const id = options.id ?? crypto.randomUUID();
  const config = { ...options.config, topic: options.config.topic.trim(), requirements: options.config.requirements.trim() };
  return { id, config, createdAt: options.createdAt ?? new Date().toISOString(), isDemo: true,
    ...splitSamples(buildDemoSamples({ config, datasetId: id }), config.trainRatio) };
}

export function buildDemoPredictions(samples: QuestionSample[]): Prediction[] {
  return samples.map((sample, index) => ({ sampleId: sample.id,
    answer: index % SCORE_VARIATION.length === 4
      ? '可以先尝试常见的处理方式，再根据实际效果进行调整。这个演示回答缺少具体步骤与条件说明。'
      : sample.referenceAnswer.replace(/本示例用于演示.*$/, '建议结合实际场景检查适用条件，并对执行结果进行验证。') }));
}

export function buildDemoScores(options: { samples: QuestionSample[]; predictions: Prediction[]; baseline?: number }): ScoredSample[] {
  const predictionMap = new Map(options.predictions.map(prediction => [prediction.sampleId, prediction.answer]));
  return options.samples.map((sample, index) => {
    const answer = predictionMap.get(sample.id);
    if (!answer) throw new Error(`样本 ${sample.id} 缺少模型回答。`);
    const base = (options.baseline ?? 86) + SCORE_VARIATION[index % SCORE_VARIATION.length];
    const clamp = (score: number) => Math.max(0, Math.min(100, score));
    const scores = { accuracy: clamp(base + 1), completeness: clamp(base - 4), relevance: clamp(base + 3) };
    const label = scores.completeness < PASS_THRESHOLD ? '回答不完整' : '表现优秀';
    return { ...sample, answer, scores, autoTags: [{ label, reason: '演示规则：按完整性分数分组，不代表真实语义判断。' }], feedback: getSampleScore(scores) >= PASS_THRESHOLD
      ? '示例评分：主要观点清晰，回答与问题相关；可进一步补充具体例子。'
      : '示例评分：回答较笼统，关键步骤和适用条件覆盖不足，建议补充场景化说明。' };
  });
}

export function buildDemoReport(options: {
  runId: string; dataset: Dataset; model: ModelConnection; results: ScoredSample[]; createdAt?: string; passThreshold?: number;
}): EvaluationReport {
  const metrics = summarizeResults(options.results, options.passThreshold);
  return { id: crypto.randomUUID(), runId: options.runId, datasetId: options.dataset.id,
    topic: options.dataset.config.topic, createdAt: options.createdAt ?? new Date().toISOString(),
    model: { ...options.model }, results: options.results, metrics, isDemo: true,
    ...(options.passThreshold === undefined ? {} : { passThreshold: options.passThreshold }),
    ...(options.dataset.evaluationSource ? { evaluationSource: options.dataset.evaluationSource } : {}),
    conclusion: `本次演示覆盖 ${metrics.sampleCount} 条独立评测样本，综合得分 ${metrics.overall.toFixed(1)} 分，`
      + `通过率 ${metrics.passRate.toFixed(1)}%。结果用于展示评测流程与报告结构，不代表真实模型能力。`,
    recommendations: getRecommendations(metrics) };
}
