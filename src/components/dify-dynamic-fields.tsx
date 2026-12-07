'use client';
import { useState } from 'react';
import type { DifyField, DifyFormConfig, DifyInputValue, DifySchema } from '@/types/dify';
import { NumberInput } from './ui';
import s from './workspace.module.css';

function FieldControl({field,value,onChange,disabled}:{field:DifyField;value:DifyInputValue;onChange:(value:DifyInputValue)=>void;disabled:boolean}){
  const shared={name:`dify_${field.variable}`,'aria-label':field.label,required:field.required,disabled};
  if(field.type==='unsupported')return <p role="alert">暂不支持 {field.originalType} 类型，请调整Dify配置后重新读取。</p>;
  if(field.type==='paragraph')return <textarea {...shared} rows={3} value={String(value)} maxLength={field.maxLength} onChange={event=>onChange(event.target.value)} />;
  if(field.type==='number')return <NumberInput {...shared} step="any" value={disabled||typeof value==='boolean'?'':value} placeholder={disabled?'由样本数量自动填写':undefined} min={field.min} max={field.max} onChange={event=>onChange(event.target.value===''?'':event.target.valueAsNumber)} />;
  if(field.type==='select')return <select {...shared} value={String(value)} onChange={event=>onChange(event.target.value)}><option value="">请选择</option>{field.options.map(option=><option key={option}>{option}</option>)}</select>;
  if(field.type==='checkbox')return <input {...shared} style={{width:20,height:20,padding:0}} type="checkbox" checked={value===true} onChange={event=>onChange(event.target.checked)} />;
  return <input {...shared} value={String(value)} maxLength={field.maxLength} onChange={event=>onChange(event.target.value)} />;
}

export function DifyDynamicFields({schema,form,onChange}:{schema:DifySchema;form:DifyFormConfig;onChange:(form:DifyFormConfig)=>void}){
  return <div className={s.formFields}>{schema.fields.map(field=><label className={s.field} key={field.variable}>{field.label}{field.required?' *':''}
    <FieldControl field={field} value={field.variable===form.countField?'系统分批填写':form.inputs[field.variable]??''} disabled={field.variable===form.countField} onChange={value=>onChange({...form,inputs:{...form.inputs,[field.variable]:value}})} />
    <small>变量：{field.variable}{field.variable===form.countField?' · 数量由下方样本数量控制':''}</small></label>)}</div>;
}

export function DifyFieldMapping({schema,form,onChange}:{schema:DifySchema;form:DifyFormConfig;onChange:(form:DifyFormConfig)=>void}){
  const [expanded,setExpanded]=useState(!form.instructionField);
  return <details open={expanded} onToggle={event=>setExpanded(event.currentTarget.open)} style={{border:'1px solid #e2e7f0',padding:16,margin:'20px 0',borderRadius:8}}><summary style={{cursor:'pointer',fontSize:15}}>{form.instructionField?'生成要求和数量字段 · 点击调整':'请先选择生成要求对应的字段'}</summary><div className={s.formFields} style={{marginTop:20}}>
    <label className={s.field}>将生成要求附加到哪个文本字段？<select aria-label="生成要求字段" required value={form.instructionField} onChange={event=>onChange({...form,instructionField:event.target.value})}><option value="">请选择文本字段</option>{schema.fields.filter(field=>['text-input','paragraph'].includes(field.type)).map(field=><option key={field.variable} value={field.variable}>{field.label}（{field.variable}）</option>)}</select><small>该字段原内容会保留，再附加主题、要求和训练JSON格式约束。</small></label>
    <label className={s.field}>哪个字段控制每批生成数量？<select aria-label="生成数量字段" value={form.countField} onChange={event=>onChange({...form,countField:event.target.value})}><option value="">没有，由生成要求描述数量</option>{schema.fields.filter(field=>field.type==='number').map(field=><option key={field.variable} value={field.variable}>{field.label}（{field.variable}）</option>)}</select></label>
    {schema.mode==='workflow'&&<label className={s.field}>训练数据输出字段<input aria-label="训练输出字段" required value={form.outputField} onChange={event=>onChange({...form,outputField:event.target.value})} /><small>填写工作流结束节点返回训练JSON文本的变量名。</small></label>}
  </div></details>;
}
