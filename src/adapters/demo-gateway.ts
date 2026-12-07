import { buildDemoDataset, buildDemoPredictions, buildDemoReport, buildDemoScores } from './demo-fixtures.ts';
import type { WorkbenchGateway } from '../types/workbench.ts';

const GENERATION_DELAY_MS = 1100;
const INFERENCE_BATCH_DELAY_MS = 260;
const INFERENCE_BATCH_SIZE = 4;
const SCORING_DELAY_MS = 800;
const REPORT_DELAY_MS = 900;

async function waitForDemo(milliseconds: number): Promise<void> {
  await new Promise<void>(resolve => setTimeout(resolve, milliseconds));
}

export function createDemoGateway(): WorkbenchGateway {
  return {
    async generateDataset(config) {
      await waitForDemo(GENERATION_DELAY_MS);
      return buildDemoDataset({ config });
    },
    async inferSamples({ dataset, onProgress }) {
      for (let completed = 0; completed < dataset.evaluationSamples.length; completed += INFERENCE_BATCH_SIZE) {
        await waitForDemo(INFERENCE_BATCH_DELAY_MS);
        onProgress(Math.min(completed + INFERENCE_BATCH_SIZE, dataset.evaluationSamples.length));
      }
      return buildDemoPredictions(dataset.evaluationSamples);
    },
    async scoreSamples({ dataset, predictions }) {
      await waitForDemo(SCORING_DELAY_MS);
      return buildDemoScores({ samples: dataset.evaluationSamples, predictions });
    },
    async writeReport(options) {
      await waitForDemo(REPORT_DELAY_MS);
      return buildDemoReport(options);
    },
  };
}
