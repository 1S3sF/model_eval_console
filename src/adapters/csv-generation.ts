import Papa from 'papaparse';
import { validateDatasetConfig } from '../core/datasets.ts';
import type { DatasetConfig } from '../types/workbench.ts';

export const BATCH_CSV_TEMPLATE = '\ufeff角色,条数,场景选择,主题,生成要求\r\n客服助手,20,生活,产品售后问答,覆盖退换货及物流查询\r\n学习助手,30,校园,学习方法问答,回答清晰并包含实例\r\n';
const REQUIRED_COLUMNS = ['角色', '条数', '场景选择'];

export function parseGenerationCsv(content: string): DatasetConfig[] {
  const parsed = Papa.parse<string[]>(content.replace(/^\ufeff/, ''), { skipEmptyLines: 'greedy' });
  if (parsed.errors.length) throw new Error(`CSV 格式错误：${parsed.errors[0].message}`);
  const [header, ...rows] = parsed.data;
  if (!header || REQUIRED_COLUMNS.some(column => !header.map(cell => cell.trim()).includes(column))) {
    throw new Error('CSV 必须包含：角色、条数、场景选择。请下载模板。');
  }
  const columns = header.map(cell => cell.trim());
  if (new Set(columns).size !== columns.length) throw new Error('CSV 表头不能重复。');
  if (!rows.length || rows.length > 50) throw new Error('CSV 需要包含 1–50 行生成任务。');
  return rows.map((row, index) => {
    if (row.length !== columns.length) throw new Error(`第 ${index + 2} 行列数与表头不一致。`);
    const read = (name: string) => row[columns.indexOf(name)]?.trim() ?? '';
    const role = read('角色');
    const scenario = read('场景选择');
    if (!role || !scenario) throw new Error(`第 ${index + 2} 行角色和场景选择不能为空。`);
    const config: DatasetConfig = { role, scenario, sampleCount: Number(read('条数')), trainRatio: 0.8,
      topic: read('主题') || `${role} · ${scenario}`,
      requirements: read('生成要求') || `以${role}的身份，围绕${scenario}生成清晰、准确的问答。` };
    const error = validateDatasetConfig(config);
    if (error) throw new Error(`第 ${index + 2} 行：${error}`);
    return config;
  });
}
