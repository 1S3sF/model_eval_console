'use client';

import { useRef, type Dispatch } from 'react';
import { createDemoGateway } from '@/adapters/demo-gateway';
import { createTrainingGateway } from '@/adapters/training-gateway';
import { createLiveEvaluationGateway } from '@/adapters/live-evaluation-gateway';
import { createRun, isGenerationRun } from '@/core/tasks';
import type { ExtendedWorkspaceAction } from '@/core/workspace';
import { executeWorkflow } from '@/services/run-workflow';
import type { ReportSettings, RunRequest, WorkbenchGateway } from '@/types/workbench';

function selectGateway(request: RunRequest, trainingQuestions: string[]): WorkbenchGateway {
  if ((request.kind === 'evaluate' && !request.dataset.isDemo) || (request.kind === 'pipeline' && 'source' in request)) return createLiveEvaluationGateway(trainingQuestions);
  return 'source' in request && request.source === 'dify' ? createTrainingGateway(trainingQuestions) : createDemoGateway();
}

export function useRunner(options: { dispatch: Dispatch<ExtendedWorkspaceAction>; reportSettings: ReportSettings; trainingQuestions:string[];
  notify: (message: string, tone?: 'info' | 'success' | 'error') => void }) {
  const busyRef = useRef(false);
  async function startRun(request: RunRequest): Promise<string | undefined> {
    if (busyRef.current) {
      options.notify('已有任务正在运行，完成后可启动新任务。');
      return;
    }
    busyRef.current = true;
    const run = createRun(request);
    options.dispatch({ type: 'start', run });
    try {
      await executeWorkflow({ gateway: selectGateway(request, options.trainingQuestions), runId: run.id, request, reportSettings: structuredClone(options.reportSettings),
        onEvent: event => options.dispatch({ type: 'event', runId: run.id, event }) });
      options.dispatch({ type: 'finish', runId: run.id });
      options.notify(isGenerationRun(request.kind) ? run.isDemo ? '演示数据集已生成。' : 'Dify数据已生成，请在对应训练集/评测集入口复核并下载。' : run.isDemo ? '评测已完成，演示报告已生成。' : '评测已完成，报告已生成。', 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : '任务运行失败，请重新运行。';
      options.dispatch({ type: 'fail', runId: run.id, error: message });
      options.notify(message, 'error');
    } finally {
      busyRef.current = false;
    }
    return run.id;
  }
  return startRun;
}
