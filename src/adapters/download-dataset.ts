import { serializeDataset } from '../core/datasets.ts';
import type { Dataset, SampleSplit } from '../types/workbench.ts';
import { downloadText } from './download-text.ts';

export function downloadDataset(dataset: Dataset, split: SampleSplit): void {
  downloadText({content:serializeDataset(dataset,split),filename:`${dataset.config.topic}_${split}_${dataset.isDemo?'demo':'dify'}.jsonl`,contentType:'application/x-ndjson;charset=utf-8'});
}
