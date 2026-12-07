import { isRecord } from '../utils/guards.ts';
import type { DifyField, DifyFormConfig, DifyInputValue, DifySchema } from '../types/dify.ts';

const FIELD_TYPES = ['text-input', 'paragraph', 'number', 'select', 'checkbox'];

function readDefaultValue(type:DifyField['type'],value:unknown):DifyInputValue|undefined{
  if(type==='number'&&typeof value==='string'&&value.trim()&&Number.isFinite(Number(value)))return Number(value);
  if(type==='checkbox'&&(value==='true'||value==='false'))return value==='true';
  return typeof value==='string'||typeof value==='boolean'||(typeof value==='number'&&Number.isFinite(value))?value:undefined;
}

export function parseDifyFields(value: unknown): DifyField[] {
  if (!isRecord(value) || !Array.isArray(value.user_input_form)) throw new Error('Dify没有返回可读取的输入字段配置。');
  const fields = value.user_input_form.map(entry => {
    if (!isRecord(entry) || Object.keys(entry).length !== 1) throw new Error('Dify字段配置格式无效。');
    const [kind, field] = Object.entries(entry)[0];
    if (!isRecord(field) || typeof field.variable !== 'string' || !field.variable.trim() || typeof field.label !== 'string') throw new Error('Dify字段缺少变量名或标签。');
    const type = FIELD_TYPES.includes(kind) ? kind as DifyField['type'] : 'unsupported';
    const options = Array.isArray(field.options) && field.options.every(option => typeof option === 'string') ? field.options as string[] : [];
    const defaultValue = readDefaultValue(type,field.default);
    return { variable:field.variable,label:field.label,type,originalType:kind,required:field.required === true,options,defaultValue,
      maxLength:typeof field.max_length === 'number' ? field.max_length : undefined,
      min:typeof field.min === 'number' ? field.min : undefined,max:typeof field.max === 'number' ? field.max : undefined };
  });
  if (new Set(fields.map(field=>field.variable)).size !== fields.length) throw new Error('Dify输入变量名重复。');
  return fields;
}

export function createDifyDefaults(schema: DifySchema): DifyFormConfig {
  const text = schema.fields.filter(field=>['text-input','paragraph'].includes(field.type));
  const count = schema.fields.find(field=>field.variable === 'number' && field.type === 'number');
  return { revision:schema.revision,instructionField:text.find(field=>field.variable==='role')?.variable ?? '',countField:count?.variable ?? '',outputField:'text',
    inputs:Object.fromEntries(schema.fields.map(field=>[field.variable,field.defaultValue ?? (field.type==='checkbox'?false:'')])) };
}

export function validateDifyForm(schema: DifySchema, form: DifyFormConfig): void {
  if (schema.revision !== form.revision) throw new Error('Dify应用或字段配置已改变，请重新读取字段并填写；旧CSV需使用新模板。');
  if (schema.fields.some(field=>field.type==='unsupported')) throw new Error('该应用包含暂不支持的字段类型，请先调整应用配置。');
  const instruction = schema.fields.find(field=>field.variable===form.instructionField);
  if (!instruction || !['text-input','paragraph'].includes(instruction.type)) throw new Error('请选择一个文本字段接收生成要求。');
  if (form.countField && !schema.fields.some(field=>field.variable===form.countField&&field.type==='number')) throw new Error('数量字段必须选择数字类型。');
  for (const field of schema.fields) validateDifyValue(field,form.inputs[field.variable],field.variable===form.countField);
  if (Object.keys(form.inputs).some(key=>!schema.fields.some(field=>field.variable===key))) throw new Error('提交内容包含当前应用不存在的字段，请重新读取配置。');
  if (schema.mode==='workflow'&&!form.outputField.trim()) throw new Error('请填写工作流的文本输出字段名。');
}

export function validateDifyValue(field: DifyField, value: unknown, managedCount = false): void {
  if (managedCount) return;
  if (value === undefined || value === '') {if (field.required) throw new Error(`请填写「${field.label}」。`);return;}
  if (field.type==='number') {
    if (typeof value!=='number'||!Number.isFinite(value)||(field.min!==undefined&&value<field.min)||(field.max!==undefined&&value>field.max)) throw new Error(`「${field.label}」需要填写有效范围内的数字。`);
  } else if (field.type==='checkbox') {if (typeof value!=='boolean') throw new Error(`「${field.label}」需要布尔值。`);}
  else if (typeof value!=='string'||(field.required&&!value.trim())||(field.maxLength!==undefined&&value.length>field.maxLength)||(field.type==='select'&&!field.options.includes(value))) throw new Error(`「${field.label}」内容无效，请检查必填、长度或选项。`);
}

export function isDifyFormConfig(value: unknown): value is DifyFormConfig {
  return isRecord(value)&&['revision','instructionField','countField','outputField'].every(key=>typeof value[key]==='string')&&isRecord(value.inputs)
    &&Object.values(value.inputs).every(item=>typeof item==='string'||typeof item==='boolean'||(typeof item==='number'&&Number.isFinite(item)));
}
