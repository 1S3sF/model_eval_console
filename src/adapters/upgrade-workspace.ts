import { DEFAULT_REPORT_SETTINGS } from '../core/report-document.ts';
import { isObject } from './extension-schema.ts';

export function upgradeWorkspace(value: unknown): unknown {
  if (!isObject(value) || value.version !== 1) return value;
  return { ...value,
    evaluationSets: Object.hasOwn(value, 'evaluationSets') ? value.evaluationSets : [],
    reportSettings: Object.hasOwn(value, 'reportSettings') ? value.reportSettings : structuredClone(DEFAULT_REPORT_SETTINGS),
    chats: Object.hasOwn(value, 'chats') ? value.chats : [],
  };
}
