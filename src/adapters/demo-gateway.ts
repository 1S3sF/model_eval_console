import { buildDemoDataset, buildDemoPredictions, buildDemoReport, buildDemoScores } from './demo-fixtures.ts';
import type { Dataset, WorkbenchGateway } from '../types/workbench.ts';

const GENERATION_DELAY_MS = 1100;
const INFERENCE_BATCH_DELAY_MS = 260;
const INFERENCE_BATCH_SIZE = 4;
const SCORING_DELAY_MS = 800;
const REPORT_DELAY_MS = 900;

async function waitForDemo(milliseconds: number): Promise<void> {
  await new Promise<void>(resolve => setTimeout(resolve, milliseconds));
}

/** 真实 Dify 产物不得进入演示评分，避免演示分数被误当作真实结果。 */
function assertDemoDataset(dataset: Dataset): void {
  if (!dataset.isDemo) throw new Error('真实评测集需要使用真实评测流程，不能进入演示评分。');
}

export function createDemoGateway(): WorkbenchGateway {
  return {
    async generateDataset(config) {
      await waitForDemo(GENERATION_DELAY_MS);
      return buildDemoDataset({ config });
    },
    async inferSamples({ dataset, onProgress }) {
      assertDemoDataset(dataset);
      for (let completed = 0; completed < dataset.evaluationSamples.length; completed += INFERENCE_BATCH_SIZE) {
        await waitForDemo(INFERENCE_BATCH_DELAY_MS);
        onProgress(Math.min(completed + INFERENCE_BATCH_SIZE, dataset.evaluationSamples.length));
      }
      return buildDemoPredictions(dataset.evaluationSamples);
    },
    async scoreSamples({ dataset, predictions, onProgress }) {
      assertDemoDataset(dataset);
      await waitForDemo(SCORING_DELAY_MS);
      onProgress(dataset.evaluationSamples.length);
      return buildDemoScores({ samples: dataset.evaluationSamples, predictions });
    },
    async writeReport(options) {
      await waitForDemo(REPORT_DELAY_MS);
      const report = buildDemoReport(options);
      return { ...report, document: { sections: structuredClone(options.settings.sections), writer: { ...options.settings.writer },
        generatedAt: new Date().toISOString(), mode: 'demo' } };
    },
  };
}
