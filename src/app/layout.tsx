import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { WorkspaceProvider } from '@/components/workspace-provider';
import { WorkspaceShell } from '@/components/workspace-shell';
import './globals.css';

export const metadata: Metadata = {
  title: '序衡 EvalStudio · 模型数据与评测工作台',
  description: '从数据生成到模型评测，让每一次进步清晰可见。可交互演示工作台。',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="zh-CN"><body><a className="skip-link" href="#main-content">跳转到主内容</a>
    <WorkspaceProvider><WorkspaceShell>{children}</WorkspaceShell></WorkspaceProvider></body></html>;
}
