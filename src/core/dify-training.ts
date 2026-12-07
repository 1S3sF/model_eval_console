import type { Dataset, DatasetConfig, QuestionSample } from '../types/workbench.ts';
import { validateDatasetConfig } from './datasets.ts';
import { isRecord } from '../utils/guards.ts';
import { isDifyFormConfig } from './dify-fields.ts';

export const DIFY_SCENARIOS = ['校园', '职场', '生活'];
export const DIFY_CHUNK_SIZE = 10;
export const DIFY_MAX_SAMPLES = 100;

export function validateDifyTraining(config: DatasetConfig): string | undefined {
  return validateDatasetConfig(config) || (config.purpose!==undefined&&config.purpose!=='evaluation'?'生成用途无效。':undefined)
    || (config.dify ? !isDifyFormConfig(config.dify) ? 'Dify动态输入格式无效。' : undefined : config.purpose==='evaluation'?'评测集需要重新读取动态字段。':!config.role?.trim() ? '请填写角色。' : !DIFY_SCENARIOS.includes(config.scenario ?? '') ? 'Dify场景请选择校园、职场或生活。' : undefined)
    || (config.trainRatio !== (config.purpose==='evaluation'?0:1) ? '训练集与评测集必须分别生成，不能自动混合划分。' : undefined)
    || (config.sampleCount > DIFY_MAX_SAMPLES ? '真实生成每组最多100条，请分组生成。' : undefined);
}

export function buildDifyRole(options: {config: DatasetConfig; count: number; offset: number; excluded: string[]}): string {
  const { config, count, offset, excluded } = options;
  const description = config.dify ? String(config.dify.inputs[config.dify.instructionField] ?? '') : config.role;
  return `应用输入要求：${description}。主题：${config.topic}。生成要求：${config.requirements}\n`
    + `生成${count}条中文${config.purpose==='evaluation'?'独立评测题及参考答案':'训练问答'}，本批次从第${offset + 1}条开始，覆盖不同情境和问法。`
    + '问题要具体，答案要完整准确；无法确定的事实应说明需核实，不虚构政策、出处和数据。'
    + (config.purpose==='evaluation'?'参考答案作为评测标准，不是待测模型的回答；不要复制训练题目。只返回JSON数组，每条包含question（问题）、reference_answer（参考答案）、category（题型）三个非空字符串。':'只返回JSON数组，每条包含question（用户问题）、answer（助手答案）、category（题型）三个非空字符串。')+'不要说明、代码围栏或编号。'
    + (excluded.length ? `\n不要重复以下问题：${JSON.stringify(excluded)}` : '');
}

export function parseDifySamples(answer: string, expectedCount: number,purpose:'training'|'evaluation'='training'): QuestionSample[] {
  const json = answer.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let parsed: unknown;
  try { parsed = JSON.parse(json); } catch { throw new Error('Dify未返回完整JSON问答数组，已停止保存；请调整生成要求或减少条数。'); }
  if (!Array.isArray(parsed) || parsed.length !== expectedCount) throw new Error(`Dify返回条数与本批要求的${expectedCount}条不一致，已停止保存。`);
  const samples = parsed.map((item, index) => {
    if(purpose==='evaluation'&&isRecord(item))item={...item,answer:item.reference_answer??item.answer};
    if (!isRecord(item) || !['question', 'answer', 'category'].every(key => typeof item[key] === 'string' && item[key].trim())) throw new Error(`第${index + 1}条缺少问题、答案或题型，已停止保存。`);
    return { id: crypto.randomUUID(), question: String(item.question).trim(), referenceAnswer: String(item.answer).trim(), category: String(item.category).trim() };
  });
  assertUniqueQuestions(samples);
  return samples;
}

export function assertUniqueQuestions(samples: QuestionSample[]): void {
  const normalized = samples.map(sample => sample.question.normalize('NFKC').replace(/[\p{P}\p{Z}\s]/gu, '').toLowerCase());
  if (new Set(normalized).size !== normalized.length) throw new Error('生成结果包含重复问题，已停止保存；请细化要求后重新生成。');
}

export function buildTrainingDataset(options: {config: DatasetConfig; samples: QuestionSample[]; messageIds: string[]}): Dataset {
  const error = validateDifyTraining(options.config); if (error) throw new Error(error);
  if (options.samples.length !== options.config.sampleCount) throw new Error('生成数量不完整，无法保存训练集。');
  assertUniqueQuestions(options.samples);
  const evaluation=options.config.purpose==='evaluation';
  return { id: crypto.randomUUID(), createdAt: new Date().toISOString(), config: options.config,
    trainingSamples: evaluation?[]:options.samples, evaluationSamples: evaluation?options.samples:[], isDemo: false, source: {kind:'dify',messageIds:options.messageIds},
    ...(evaluation?{evaluationSource:{kind:'dify',reference:'Dify独立生成',instructions:options.config.requirements}}:{}) };
}

export function assertEvaluationDisjoint(questions:string[],trainingQuestions:string[]):void{
  const normalize=(question:string)=>question.normalize('NFKC').replace(/[\p{P}\p{Z}\s]/gu,'').toLowerCase();
  const training=new Set(trainingQuestions.map(normalize));
  if(questions.some(question=>training.has(normalize(question))))throw new Error('评测题目与本工作空间的训练题目重复，已停止保存；请修改生成要求。');
}
