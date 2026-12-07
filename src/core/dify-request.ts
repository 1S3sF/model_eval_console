import { buildDifyRole } from './dify-training.ts';
import { validateDifyForm, validateDifyValue } from './dify-fields.ts';
import type { DatasetConfig } from '../types/workbench.ts';
import type { DifyInputValue, DifySchema } from '../types/dify.ts';

export function buildDifyInputs(options: {schema:DifySchema; config:DatasetConfig; count:number; offset:number; excluded:string[]}): Record<string,DifyInputValue> {
  const {schema,config,count}=options;
  if (!config.dify) {
    if (schema.fields.length!==3||!schema.fields.some(field=>field.variable==='role')||!schema.fields.some(field=>field.variable==='site')||!schema.fields.some(field=>field.variable==='number')) throw new Error('应用已更换，请重新读取输入字段后生成。');
    return {role:buildDifyRole(options),number:count,site:config.scenario??''};
  }
  validateDifyForm(schema,config.dify);
  const inputs:Record<string,DifyInputValue>={...config.dify.inputs,[config.dify.instructionField]:buildDifyRole(options)};
  if(config.dify.countField)inputs[config.dify.countField]=count;
  for(const field of schema.fields)validateDifyValue(field,inputs[field.variable]);
  return Object.fromEntries(Object.entries(inputs).filter(([,value])=>value!==''));
}
