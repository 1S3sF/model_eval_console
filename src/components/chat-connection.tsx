'use client';
import { type FormEvent } from 'react';
import type { ModelConnection } from '@/types/workbench';
import { useModelConnection } from './use-model-connection';
import { Button, Modal } from './ui';
import s from './workspace.module.css';
import x from './extensions.module.css';

export interface ChatConfiguration { model: ModelConnection; mode: 'demo' | 'live'; apiKey: string; verified?: boolean }

export function ChatConnection({ config, onApply, onClose }: {
  config: ChatConfiguration; onApply: (config: ChatConfiguration) => void; onClose: () => void;
}) {
  const connection = useModelConnection(config);
  function applyConnection(event: FormEvent) {
    event.preventDefault();
    try { onApply(connection.readConfiguration()); }
    catch (cause) { connection.reportError(cause); }
  }
  return <Modal title="接入模型" subtitle="支持 OpenAI 兼容的 Chat Completions 接口，填写后可发送真实请求测试。" onClose={onClose}>
    <form onSubmit={applyConnection} noValidate><fieldset disabled={connection.status === 'testing'} className={x.connectionForm}><div className={s.formFields}>
      <label className={s.field}>接口 URL<input name="chatBaseUrl" autoFocus type="url" value={connection.address} placeholder="https://你的模型服务地址/v1" onChange={event => connection.updateField('address', event.target.value)} /><small>支持 Base URL 或完整 /chat/completions 地址。</small></label>
      <label className={s.field}>模型名称 / Model ID<input name="chatModelId" value={connection.modelId} maxLength={200} onChange={event => connection.updateField('modelId', event.target.value)} placeholder="填写服务商提供的模型标识或推理接入点 ID" /><small>填写接口要求的模型标识，不是自定义昵称。仅服务已绑定默认模型时可留空。</small></label>
      <label className={s.field}>API Key<input name="chatApiKey" type="password" autoComplete="off" spellCheck={false} value={connection.apiKey} onChange={event => connection.updateField('apiKey', event.target.value)} placeholder="填写该模型服务的 API Key" /><small>仅无鉴权服务可留空。密钥只留在内存，刷新后需重新填写。</small></label>
      </div></fieldset>
      <p className={x.connectionHint}>测试会发送一条真实请求，可能产生调用费用；不写入聊天记录。沿用服务端预设，不添加系统提示词。</p>
      <p role={connection.status === 'error' ? 'alert' : 'status'} className={x.connectionStatus} data-state={connection.status}>{connection.message}</p><footer className={s.modalFooter}>
        <Button type="button" variant="secondary" onClick={onClose}>取消</Button><Button type="button" variant="secondary" disabled={connection.status === 'testing'} onClick={() => void connection.testConnection()}>{connection.status === 'testing' ? '测试中…' : '测试连接'}</Button><Button type="submit" disabled={connection.status === 'testing'}>保存配置</Button>
      </footer></form></Modal>;
}
