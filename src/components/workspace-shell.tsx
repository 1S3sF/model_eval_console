'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { Activity, ArrowRight, BookOpen, CheckCircle2, ChevronRight, Info, TriangleAlert,
  Database, FileText, FlaskConical, HelpCircle, Layers3, LayoutDashboard, Menu, MessageSquare, Settings2, Sparkles } from 'lucide-react';
import { Guide } from './usage-guide';
import { GeneratorModal } from './generator-modal';
import { LoadingState, Modal } from './ui';
import { useWorkspace } from './workspace-provider';
import { getRunProgress, isGenerationRun, STAGE_LABELS } from '@/core/tasks';
import { isPublicDemo, SOURCE_REPOSITORY_URL } from '@/core/public-demo';
import s from './workspace.module.css';
import t from './workspace-theme.module.css';

const NAV_ITEMS = [
  { href: '/', label: '模型聊天', icon: MessageSquare },
  { href: '/dashboard', label: '自动生成', icon: Sparkles },
  { href: '/results', label: '查看结果', icon: FileText },
  { href: '/settings', label: '接入设置', icon: Settings2 },
] as const;

const RESULT_ITEMS = [
  { href: '/results/datasets', label: '数据集' },
  { href: '/results/evaluation', label: '评测集' },
  { href: '/reports', label: '评测报告' },
] as const;

function ResultNavigation({ path, onClose }: { path: string; onClose: () => void }) {
  return <div className={s.resultNavigation}>{RESULT_ITEMS.map(item => {
    const active = item.href === '/reports' ? path.startsWith('/reports') || path === '/results' : path === item.href;
    return <Link key={item.href} href={item.href} onClick={onClose} aria-current={active ? 'page' : undefined}>{item.label}</Link>;
  })}</div>;
}

function getNavigationPath(path: string): string {
  if (path === '/chat') return '/';
  if (path.startsWith('/reports') || path.startsWith('/datasets')) return '/results';
  if (path.startsWith('/results/')) return '/results';
  if (path.startsWith('/evaluations') || path.startsWith('/evaluation_sets')) return '/dashboard';
  return path;
}

function getPageTone(path:string):string {
  if(path.includes('evaluation'))return 'evaluation';
  if(path.includes('datasets'))return 'training';
  if(path==='/dashboard')return 'automation';
  if(path.includes('reports')||path==='/results')return 'report';
  return path==='/settings'?'settings':'chat';
}

function BrandMark() {
  return <span className={s.brandMark} aria-hidden="true"><i /><i /><i /><i /></span>;
}

function Sidebar({ path, mobileOpen, onClose }: { path: string; mobileOpen: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const drawer = document.getElementById('workspace-navigation');
    drawer?.querySelector('button')?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab') return;
      const controls = drawer?.querySelectorAll<HTMLElement>('a,button');
      if (!controls?.length) return;
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => { document.removeEventListener('keydown', closeOnEscape); previous?.focus(); };
  }, [mobileOpen, onClose]);
  return <><button className={`${s.mobileScrim} ${mobileOpen ? s.scrimVisible : ''}`} aria-label="关闭导航" onClick={onClose} />
    <aside data-region="sidebar" id="workspace-navigation" inert={!mobileOpen} className={`${s.sidebar} ${mobileOpen ? s.sidebarOpen : ''}`}>
      <button className={s.drawerClose} onClick={onClose} aria-label="收起导航">×</button><Link href="/" className={s.brand} onClick={onClose}><BrandMark /><span>序衡<span className={s.brandEnglish}>EvalStudio</span></span></Link>
      <nav aria-label="主导航" className={s.nav}>{NAV_ITEMS.map(item => {
        const active = getNavigationPath(path) === item.href;
        return <div key={item.href}><Link href={item.href} onClick={onClose} aria-current={active ? 'page' : undefined}
          className={`${s.navItem} ${active ? s.navActive : ''}`}><item.icon size={18} /><span>{item.label}</span>
</Link>{item.href === '/results' && <ResultNavigation path={path} onClose={onClose} />}</div>;
      })}</nav>
      <div className={s.sidebarBottom}><div className={s.sidebarFooter}>数据保存在当前浏览器</div></div>
    </aside></>;
}

function Topbar({ path, onMenu, onGuide, mobileOpen }: {
  path: string; onMenu: () => void; onGuide: () => void; mobileOpen: boolean;
}) {
  const item = NAV_ITEMS.find(item => item.href === getNavigationPath(path)) ?? NAV_ITEMS[0];
  return <header data-region="topbar" className={s.topbar}><div className={s.breadcrumb}>
    <button className={`${s.iconButton} ${s.menuToggle}`} aria-label="打开导航" aria-controls="workspace-navigation" aria-expanded={mobileOpen} onClick={onMenu}><Menu size={20} /></button>
    <strong>{item.label}</strong></div>
    <div className={s.topbarRight}><button className={s.guideButton} onClick={onGuide}><BookOpen size={15} /><span>使用指南</span></button>
</div></header>;
}

function LiveRun() {
  const { state } = useWorkspace();
  const run = state.runs.find(run => run.status === 'running');
  if (!run) return null;
  return <Link href="/dashboard" className={s.liveRun} aria-label="查看运行中的任务">
    <span className={s.liveRunIcon}><Activity size={18} /></span><div><strong>{STAGE_LABELS[run.stage]}中</strong>
      <span>{run.title}</span></div><b>{getRunProgress(run)}%</b><ChevronRight size={16} /></Link>;
}

function PublicDemoNotice() {
  return <p role="note" className={s.storageWarning}>这是公网演示版：只展示演示数据，接入 Dify、模型和聊天等真实功能已关闭。需要真实使用请在本机运行，<a href={SOURCE_REPOSITORY_URL} target="_blank" rel="noreferrer">源码见 GitHub</a>。</p>;
}

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { ready, warning, toast, generatorMode } = useWorkspace();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  return <div data-tone={getPageTone(path)} className={`${s.app} ${t.shell}`}><Sidebar path={path} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
    <div className={s.mainShell}><Topbar path={path} mobileOpen={mobileOpen} onMenu={() => setMobileOpen(true)} onGuide={() => setShowGuide(true)} />
      <main data-region="content" className={s.main} id="main-content">{isPublicDemo(process.env.NEXT_PUBLIC_EVALSTUDIO_PUBLIC_DEMO) && <PublicDemoNotice />}
        {warning && <div role="alert" className={s.storageWarning}>{warning}</div>}
        {ready ? children : <LoadingState />}

      </main></div>
    {generatorMode && <GeneratorModal />}{showGuide && <Guide onClose={() => setShowGuide(false)} />}
    {ready && <LiveRun />}{toast && <div role={toast.tone === 'error' ? 'alert' : 'status'} className={s.toast}>
      {toast.tone === 'error' ? <TriangleAlert size={17} color="#c98181" /> : toast.tone === 'success' ? <CheckCircle2 size={17} /> : <Info size={17} />}{toast.message}</div>}
  </div>;
}
