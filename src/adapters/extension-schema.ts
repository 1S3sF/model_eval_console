import type { ChatSession, EvaluationSource, ReportDocument, ReportSettings } from '../types/workbench.ts';
import { isRecord as isObject } from '../utils/guards.ts';
export { isRecord as isObject } from '../utils/guards.ts';

export function isModelConnection(value: unknown): boolean {
  return isObject(value) && ['name', 'baseUrl', 'modelId'].every(key => typeof value[key] === 'string');
}

function isSections(value: unknown): boolean {
  return Array.isArray(value) && value.length <= 12 && value.every(section => isObject(section)
    && typeof section.id === 'string' && typeof section.title === 'string' && typeof section.enabled === 'boolean'
    && ['information', 'summary', 'recommendations', 'samples', 'custom'].includes(String(section.kind)));
}

export function isReportSettings(value: unknown): value is ReportSettings {
  return isObject(value) && isSections(value.sections) && isModelConnection(value.writer) && typeof value.feishuTarget === 'string';
}

export function isReportDocument(value: unknown): value is ReportDocument {
  return isObject(value) && isSections(value.sections) && isModelConnection(value.writer)
    && (value.mode === 'demo' || value.mode === 'live')
    && (value.customContent === undefined || (isObject(value.customContent) && Object.values(value.customContent).every(item => typeof item === 'string')))
    && typeof value.generatedAt === 'string' && Number.isFinite(Date.parse(value.generatedAt));
}

export function isEvaluationSource(value: unknown): value is EvaluationSource {
  return isObject(value) && ['knowledge', 'benchmark', 'rewrite', 'dify'].includes(String(value.kind))
    && typeof value.reference === 'string' && typeof value.instructions === 'string'
    && (value.sourceDatasetId === undefined || typeof value.sourceDatasetId === 'string');
}

export function isChatSession(value: unknown): value is ChatSession {
  return isObject(value) && typeof value.id === 'string' && typeof value.title === 'string'
    && typeof value.createdAt === 'string' && Number.isFinite(Date.parse(value.createdAt))
    && ['demo', 'live'].includes(String(value.mode)) && isModelConnection(value.model)
    && (value.systemPrompt === undefined || typeof value.systemPrompt === 'string')
    && Array.isArray(value.messages) && value.messages.every(message => isObject(message)
      && typeof message.id === 'string' && ['user', 'assistant'].includes(String(message.role)) && typeof message.content === 'string');
}
