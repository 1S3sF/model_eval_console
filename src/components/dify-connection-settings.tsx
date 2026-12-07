'use client';
import type { DifyPurpose } from '@/types/dify';
import { useState } from 'react';
import { fetchDifySchema } from '@/adapters/dify-schema-client';
import { useDifySchema } from './use-dify-schema';
import { Button } from './ui';
import s from './workspace.module.css';

export function DifyConnectionSettings({purpose='training'}:{purpose?:DifyPurpose}){
  const current=useDifySchema(purpose);const [baseUrl,setBaseUrl]=useState('');const [apiKey,setApiKey]=useState('');const [saving,setSaving]=useState(false);const [message,setMessage]=useState('');const [failed,setFailed]=useState(false);
  async function connect(){
    setSaving(true);setMessage('');setFailed(false);
    try{const schema=await fetchDifySchema({baseUrl,apiKey},purpose);setApiKey('');setMessage(`已读取并保存「${schema.name}」：${schema.fields.length}个字段。生成窗口将使用新表单。`);await current.reload();}
    catch(cause){setFailed(true);setMessage(cause instanceof Error?cause.message:'接入失败。');}finally{setSaving(false);}
  }
  return <div><p className={s.formHelp}>{current.loading?'读取当前应用配置中…':current.schema?`当前应用：${current.schema.name} · ${current.schema.fields.length}个字段 · ${current.schema.baseUrl}`:current.error}</p>
    {current.schema&&<ul>{current.schema.fields.map(field=><li key={field.variable} style={{margin:'10px 0',fontSize:15}}>{field.label}（{field.variable}）· {field.originalType}{field.required?' · 必填':''}{field.options.length?` · ${field.options.join(' / ')}`:''}{field.type==='unsupported'?' · 暂不支持，请调整应用配置':''}</li>)}</ul>}
    <Button type="button" variant="secondary" disabled={saving||current.loading} onClick={()=>void current.reload()}>重新读取当前应用字段</Button>
    <details style={{marginTop:20}}><summary>更换Dify{purpose==='evaluation'?'评测集':'训练数据'}应用</summary><div className={s.formFields} style={{marginTop:20}}><label className={s.field}>Dify API地址<input name={`${purpose}DifyUrl`} type="url" value={baseUrl} disabled={saving} placeholder="https://api.dify.ai/v1" onChange={event=>setBaseUrl(event.target.value)}/></label><label className={s.field}>应用API Key<input name={`${purpose}DifyKey`} type="password" autoComplete="off" value={apiKey} disabled={saving} onChange={event=>setApiKey(event.target.value)}/></label></div>
    <p className={s.formHelp}>先读取应用信息和字段，成功后保存到本机服务端。旧应用保持到验证成功；密钥不会回传浏览器，勿填模型服务的密钥。</p>
    <Button type="button" disabled={saving||!baseUrl.trim()||!apiKey.trim()} onClick={()=>void connect()}>{saving?'读取中…':'读取字段并保存连接'}</Button></details>
    {message&&<p role={failed?'alert':'status'} className={failed?s.formError:s.formHelp}>{message}</p>}
  </div>;
}
