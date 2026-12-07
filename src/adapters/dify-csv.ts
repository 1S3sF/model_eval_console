import Papa from 'papaparse';
import type { DifyFormConfig, DifyInputValue, DifySchema } from '../types/dify.ts';
import type { DatasetConfig } from '../types/workbench.ts';
import { validateDifyForm } from '../core/dify-fields.ts';
import { validateDifyTraining } from '../core/dify-training.ts';

function getColumns(schema:DifySchema,form:DifyFormConfig){return ['$schema','$topic','$requirements','$samples',...schema.fields.filter(field=>field.variable!==form.countField).map(field=>field.variable)];}

export function buildDifyCsv(schema:DifySchema,form:DifyFormConfig):string{
  const columns=getColumns(schema,form);const row=[schema.revision,'训练数据主题','回答准确完整，不虚构事实','10',...schema.fields.filter(field=>field.variable!==form.countField).map(field=>field.defaultValue??(field.type==='checkbox'?false:''))];
  return '\ufeff'+Papa.unparse([columns,row]);
}

export function parseDifyCsv(options:{content:string;schema:DifySchema;form:DifyFormConfig}):DatasetConfig[]{
  const {content,schema,form}=options;
  const parsed=Papa.parse<string[]>(content.replace(/^\ufeff/,''),{skipEmptyLines:'greedy'});
  if(parsed.errors.length)throw new Error('CSV格式无效，请使用当前应用模板。');
  const [header,...rows]=parsed.data;const columns=getColumns(schema,form);
  if(!header||header.length!==columns.length||new Set(header).size!==header.length||columns.some(column=>!header.includes(column)))throw new Error('CSV列与当前字段不一致，请重新下载模板。');
  if(!rows.length||rows.length>50)throw new Error('每批需要1–50行。');
  return rows.map((row,index)=>{
    if(row.length!==header.length)throw new Error(`第${index+2}行列数不一致。`);
    const read=(column:string)=>row[header.indexOf(column)]?.trim()??'';
    if(read('$schema')!==schema.revision)throw new Error(`第${index+2}行使用旧应用模板，请重新下载。`);
    const inputs:Record<string,DifyInputValue>=Object.fromEntries(schema.fields.map(field=>{
      const raw=read(field.variable);let value:DifyInputValue=raw||(field.defaultValue??'');
      if(field.variable===form.countField)value='';
      else if(field.type==='number'&&raw)value=Number(raw);
      else if(field.type==='checkbox'){if(raw&&!['true','false'].includes(raw))throw new Error(`第${index+2}行「${field.label}」应填写true或false。`);value=raw?raw==='true':field.defaultValue??false;}
      return [field.variable,value];
    }));
    const dify={...form,inputs};const config:DatasetConfig={topic:read('$topic'),requirements:read('$requirements'),sampleCount:Number(read('$samples')),trainRatio:schema.purpose==='evaluation'?0:1,dify,...(schema.purpose==='evaluation'?{purpose:'evaluation' as const}:{})};
    try{validateDifyForm(schema,dify);const error=validateDifyTraining(config);if(error)throw new Error(error);}catch(cause){throw new Error(`第${index+2}行：${cause instanceof Error?cause.message:'输入无效'}`);}
    return config;
  });
}
