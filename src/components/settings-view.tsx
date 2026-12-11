'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight, Bot, Clapperboard, Database, FileText, ImagePlus, LibraryBig, Scale, Target, type LucideIcon } from 'lucide-react';
import type { ModelPurpose } from '@/types/model-endpoint';
import { ModelEndpointSettings } from './model-endpoint-settings';
import { PageHeading } from './ui';
import { useWorkspace } from './workspace-provider';
import s from './workspace.module.css';
import x from './extensions.module.css';
import { DifyConnectionSettings } from './dify-connection-settings';
import { MediaModelSettings } from './media-model-settings';

function ConnectionCard({ title, description, icon: Icon, status, children }: {
  title: string; description: string; icon: LucideIcon; status: string; children: ReactNode;
}) {
  return <details className={`${s.panel} ${x.settingsConnection}`}><summary><span><Icon size={21} /></span>
    <div><h2>{title}</h2><p>{description}</p></div><small>{status}</small></summary>
    <div className={x.settingsConnectionBody}>{children}</div></details>;
}

function DifySettings({ purpose }: { purpose: 'dataset' | 'evaluation' }) {
  const evaluation=purpose==='evaluation';
  return <ConnectionCard icon={evaluation?LibraryBig:Database} title={evaluation?'评测集生成 · Dify':'数据集生成 · Dify'} description="独立接入应用，自动读取字段并适配单次表单和批量模板。" status="动态字段接入"><DifyConnectionSettings purpose={evaluation?'evaluation':'training'}/></ConnectionCard>;
}

const MODEL_CARDS: { purpose: ModelPurpose; title: string; description: string; icon: LucideIcon }[] = [
  { purpose: 'target', title: '被测模型 · 火山方舟', description: '评测时逐条回答评测题。填写方舟训练后部署的接入点；换新版本后更新这里即可对比。', icon: Target },
  { purpose: 'judge', title: '裁判模型', description: '依据参考答案给每条回答打分、写评语和标签。', icon: Scale },
  { purpose: 'writer', title: '报告撰写模型', description: '根据评分汇总撰写结论、建议和自定义章节。', icon: FileText },
];

export function SettingsView() {
  const { state } = useWorkspace();
  return <><PageHeading title="接入设置" description="连接聊天模型、两个 Dify 应用、评测用的被测、裁判和报告撰写模型，以及 R2V 的视频和参考图生成模型。点击对应项目填写。" />
    <div className={s.settingsForm}><ConnectionCard icon={Bot} title="模型聊天" description="使用服务端预先设置好的模型，通过接入地址连接。" status={state.settings.model.baseUrl ? '已保存配置 · 未验证' : '尚未配置'}>
      <p className={x.connectionHint}>{state.settings.model.baseUrl || '尚未填写地址，可先体验聊天界面。'}</p><Link href="/?connect=1" className={`${s.button} ${s.secondary}`}>配置或测试模型连接<ArrowRight size={14} /></Link>
    </ConnectionCard><DifySettings purpose="dataset" /><DifySettings purpose="evaluation" />
      {MODEL_CARDS.map(card => <ConnectionCard key={card.purpose} icon={card.icon} title={card.title} description={card.description} status="本机服务端保存">
        <ModelEndpointSettings purpose={card.purpose} /></ConnectionCard>)}
      <ConnectionCard icon={Clapperboard} title="R2V · 视频生成模型" description="参考图 + 提示词生成视频，用于生成 R2V 训练集和评测。可接入任意视频模型或自建后端。" status="通用接入模板">
        <MediaModelSettings purpose="video" /></ConnectionCard>
      <ConnectionCard icon={ImagePlus} title="R2V · 参考图生成模型" description="由提示词直接生成参考图，作为参考图的第二种来源。" status="通用接入模板">
        <MediaModelSettings purpose="image" /></ConnectionCard>
      <p className={s.muted}>每项连接单独测试并保存，互不影响；不配置也能先使用聊天。</p></div>
  </>;
}
