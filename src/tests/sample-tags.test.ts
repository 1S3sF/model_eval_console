import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getSampleTags, hasValidSampleTags, normalizeSampleTags, summarizeSampleTags } from '../core/sample-tags.ts';
import { buildDemoDataset, buildDemoPredictions, buildDemoScores, buildDemoReport } from '../adapters/demo-fixtures.ts';
import { DEFAULT_DATASET_CONFIG } from '../core/datasets.ts';
import { DEFAULT_SETTINGS, createSeedWorkspace } from '../adapters/seed-workspace.ts';
import { decodeWorkspace } from '../adapters/browser-storage.ts';
import { serializeReportMarkdown } from '../core/report-document.ts';
import { executeWorkflow } from '../services/run-workflow.ts';
import type { WorkbenchGateway } from '../types/workbench.ts';
import { workspaceReducer } from '../core/workspace.ts';

function createTaggedReport() {
  const dataset = buildDemoDataset({config:DEFAULT_DATASET_CONFIG});
  const results = buildDemoScores({samples:dataset.evaluationSamples,predictions:buildDemoPredictions(dataset.evaluationSamples)});
  return buildDemoReport({runId:'tags',dataset,results,model:DEFAULT_SETTINGS.model});
}

test('human tags override automatic tags, including an explicit empty review; restoring retains reasons', () => {
  const sample = createTaggedReport().results[0];
  sample.autoTags = [{label:'回答不完整',reason:'缺少步骤'}];
  assert.deepEqual(getSampleTags(sample), ['回答不完整']);
  assert.deepEqual(getSampleTags({...sample,manualTags:[]}), []);
  assert.deepEqual(getSampleTags({...sample,manualTags:['待核实']}), ['待核实']);
  assert.deepEqual(normalizeSampleTags([' 待核实 ', '待核实', '']), ['待核实']);
  assert.throws(() => normalizeSampleTags(['a'.repeat(31)]), /最多/);
  assert.equal(hasValidSampleTags({autoTags:[{label:'问题',reason:''}]}), false);
  assert.equal(hasValidSampleTags({manualTags:'错误格式'}), false);
});

test('tag statistics count each sample once per label and Markdown retains review and reasons', () => {
  const report = createTaggedReport();
  report.results = report.results.slice(0,2);
  report.results[0].manualTags = ['待核实','待核实']; report.results[1].manualTags = [];
  assert.deepEqual(summarizeSampleTags(report.results), [{label:'待核实',count:1,percentage:50}]);
  const markdown = serializeReportMarkdown(report);
  assert.match(markdown, /待核实：1 条（50%）/);
  assert.match(markdown, /人工复核/); assert.match(markdown, /自动标签依据/);
  const workspace = createSeedWorkspace(); workspace.reports = [report];
  const decoded = decodeWorkspace(JSON.stringify(workspace));
  assert.equal(decoded.canPersist,true); assert.deepEqual(decoded.state.reports[0].results[1].manualTags,[]);
  const malformed = JSON.parse(JSON.stringify(workspace)); malformed.reports[0].results[0].manualTags = 123;
  assert.equal(decodeWorkspace(JSON.stringify(malformed)).canPersist,false);
});

test('scoring gateway cannot overwrite human tags or pass invalid automatic tags into reports', async () => {
  const dataset = buildDemoDataset({config:DEFAULT_DATASET_CONFIG});
  const report = createTaggedReport(); let writes = 0;
  const gateway: WorkbenchGateway = {async generateDataset(){return dataset;},async inferSamples(){return buildDemoPredictions(dataset.evaluationSamples);},
    async scoreSamples(){return report.results.map(sample=>({...sample,manualTags:['伪装人工']}));},
    async writeReport(){writes++;return report;}};
  await assert.rejects(executeWorkflow({gateway,runId:'invalid-tags',request:{kind:'evaluate',dataset,model:DEFAULT_SETTINGS.model},onEvent(){}}), /不能覆盖人工标签/);
  assert.equal(writes,0);
});

test('report writing preserves labels added while the report writer was running', () => {
  const state = createSeedWorkspace(); const snapshot = state.reports[0];
  const tagged = workspaceReducer(state,{type:'sample-tags',reportId:snapshot.id,sampleId:snapshot.results[0].id,tags:['待核实']});
  const rewritten = workspaceReducer(tagged,{type:'report-document',report:snapshot});
  assert.deepEqual(rewritten.reports[0].results[0].manualTags,['待核实']);
  assert.deepEqual(rewritten.reports[0].metrics,snapshot.metrics);
});
