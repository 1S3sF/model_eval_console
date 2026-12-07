'use client';

import { ChevronLeft, ChevronRight, Database, LoaderCircle, X, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { STATUS_LABELS } from '@/core/tasks';
import type { RunStatus } from '@/types/workbench';
import s from './workspace.module.css';

export function Button({ variant = 'primary', intent, className = '', ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost'; intent?:'training'|'evaluation' }) {
  return <button {...props} data-intent={intent} className={`${s.button} ${s[variant]} ${className}`} />;
}

export function NumberInput(props: InputHTMLAttributes<HTMLInputElement>) {
  // 保留数字输入与原生校验，同时避免滚动弹窗时无意改变样本数量。
  return <input {...props} type="number" onWheel={event => event.currentTarget.blur()} />;
}

export function PageHeading({ title, description, eyebrow, actions }: {
  title: string; description: string; eyebrow?: string; actions?: ReactNode;
}) {
  return <div className={s.pageHeading}><div>
    <h1>{title}</h1><p>{description}</p></div><div className={s.headingActions}>{actions}</div></div>;
}

export function StatusBadge({ status }: { status: RunStatus }) {
  return <span className={`${s.statusBadge} ${s[status]}`}>
    {status === 'running' ? <LoaderCircle size={12} className={s.spin} /> : <span className={s.statusDot} />}
    {STATUS_LABELS[status]}</span>;
}

export function DemoBadge() {
  return <span className={s.demoBadge}>演示</span>;
}

export function EmptyState({ title, description, action, icon: Icon = Database }: {
  title: string; description: string; action?: ReactNode; icon?: LucideIcon;
}) {
  return <div className={s.emptyState}><span className={s.emptyIcon}><Icon size={24} /></span>
    <h3>{title}</h3><p>{description}</p>{action}</div>;
}

export function LoadingState() {
  return <div className={s.loadingState}><LoaderCircle className={s.spin} size={24} /><span>正在打开工作空间…</span></div>;
}

export function Modal({ title, subtitle, onClose, children, wide = false }: {
  title: string; subtitle?: string; onClose: () => void; children: ReactNode; wide?: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog ref={dialogRef} aria-labelledby={titleId} className={`${s.modal} ${wide ? s.wideModal : ''}`}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className={s.modalInner}><header className={s.modalHeader}><div><h2 id={titleId}>{title}</h2>
      {subtitle && <p>{subtitle}</p>}</div><button className={s.iconButton} aria-label="关闭弹窗" onClick={onClose}><X size={19} /></button></header>
      {children}</div></dialog>;
}

export function Pagination({ page, total, pageSize, onChange }: {
  page: number; total: number; pageSize: number; onChange: (page: number) => void;
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  return <div className={s.pagination}><span>共 {total} 条 · 每页 {pageSize} 条</span>
    <div><button className={s.pageButton} aria-label="上一页" disabled={page <= 1} onClick={() => onChange(page - 1)}><ChevronLeft size={15} /></button>
      <span className={s.pageNumber}>{page} <span>/ {pageCount}</span></span>
      <button className={s.pageButton} aria-label="下一页" disabled={page >= pageCount} onClick={() => onChange(page + 1)}><ChevronRight size={15} /></button></div></div>;
}
