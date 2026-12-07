import { recoverRuns } from '../core/tasks.ts';
import { isWorkspaceState } from './persistence-schema.ts';
import { createSeedWorkspace } from './seed-workspace.ts';
import type { WorkspaceState } from '../types/workbench.ts';
import { upgradeWorkspace } from './upgrade-workspace.ts';

export const STORAGE_KEY = 'evalstudio.workspace.v1';

export interface LoadedWorkspace {
  state: WorkspaceState;
  warning: string;
  canPersist: boolean;
}

export function decodeWorkspace(serialized: string | null): LoadedWorkspace {
  if (serialized === null) return { state: createSeedWorkspace(), warning: '', canPersist: true };
  try {
    const parsed: unknown = upgradeWorkspace(JSON.parse(serialized));
    if (!isWorkspaceState(parsed)) throw new Error('记录格式与当前版本不兼容');
    return { state: { ...parsed, runs: recoverRuns(parsed.runs) }, warning: '', canPersist: true };
  } catch (error) {
    const reason = error instanceof Error ? error.message : '读取失败';
    return { state: createSeedWorkspace(), canPersist: false,
      warning: `本地记录暂时无法读取（${reason}）。原始记录已保留，本次会话使用临时演示空间。` };
  }
}

export function loadWorkspace(): LoadedWorkspace {
  try {
    return decodeWorkspace(window.localStorage.getItem(STORAGE_KEY));
  } catch (error) {
    return { state: createSeedWorkspace(), canPersist: false,
      warning: `浏览器未允许本地保存，本次会话仅在内存中运行：${error instanceof Error ? error.message : '存储不可用'}` };
  }
}

export function saveWorkspace(state: WorkspaceState): string {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return '';
  } catch (error) {
    return `本地保存失败，当前页面仍可继续使用；刷新可能丢失最新操作。${error instanceof Error ? error.message : ''}`;
  }
}
