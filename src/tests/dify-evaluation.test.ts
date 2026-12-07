import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { assertEvaluationDisjoint, buildDifyRole, buildTrainingDataset, parseDifySamples, validateDifyTraining } from '../core/dify-training.ts';
import { parseDifyFields, createDifyDefaults, validateDifyForm } from '../core/dify-fields.ts';
import { serializeDataset } from '../core/datasets.ts';
import { workspaceReducer } from '../core/workspace.ts';
import { createRun, getRunDataPurpose } from '../core/tasks.ts';
import { createSeedWorkspace } from '../adapters/seed-workspace.ts';
import { decodeWorkspace } from '../adapters/browser-storage.ts';
import { buildDifyCsv, parseDifyCsv } from '../adapters/dify-csv.ts';
import { readDifySchema } from '../adapters/dify-connection.ts';
import { generateDifyChunk } from '../adapters/dify-training.ts';
import type { DatasetConfig } from '../types/workbench.ts';
import type { DifySchema } from '../types/dify.ts';

const SCHEMA:DifySchema={purpose:'evaluation',name:'独立评测',mode:'completion',baseUrl:'https://example.com',revision:'eval-v1',fields:parseDifyFields({user_input_form:[{paragraph:{variable:'query',label:'题目要求',required:true,default:'订单服务'}}]})};
function createConfig():DatasetConfig{return {purpose:'evaluation',topic:'评测集',requirements:'准确且独立',sampleCount:2,trainRatio:0,dify:{...createDifyDefaults(SCHEMA),instructionField:'query'}};}
function createSamples(){return parseDifySamples(JSON.stringify([{question:'评测问题甲',reference_answer:'参考答案甲',category:'基础'},{question:'评测问题乙',reference_answer:'参考答案乙',category:'边界'}]),2,'evaluation');}

test('evaluation prompt and parser distinguish reference answers from training output',()=>{
  const config=createConfig();assert.equal(validateDifyTraining(config),undefined);assert.match(buildDifyRole({config,count:2,offset:0,excluded:[]}),/reference_answer/);
  assert.equal(createSamples()[0].referenceAnswer,'参考答案甲');
  assert.throws(()=>parseDifySamples('[{"question":"题目","category":"基础"}]',1,'evaluation'),/缺少/);
  assert.match(validateDifyTraining({...config,trainRatio:1,sampleCount:10})??'',/分别生成/);
  assert.throws(()=>assertEvaluationDisjoint([' 评测问题甲？ '],['评测问题甲']),/重复/);assertEvaluationDisjoint(['独立问题'],['训练问题']);
});

test('real evaluation artifacts route only to evaluationSets and survive reload/export',()=>{
  const config=createConfig();const dataset=buildTrainingDataset({config,samples:createSamples(),messageIds:['eval-call']});
  assert.equal(dataset.trainingSamples.length,0);assert.equal(dataset.evaluationSamples.length,2);assert.equal(dataset.evaluationSource?.kind,'dify');
  const state=createSeedWorkspace();const next=workspaceReducer(state,{type:'event',runId:'unused',event:{type:'dataset',dataset}});
  assert.deepEqual(next.datasets,state.datasets);assert.equal(next.evaluationSets[0].id,dataset.id);
  const restored=decodeWorkspace(JSON.stringify(next));assert.equal(restored.canPersist,true);assert.equal(restored.state.evaluationSets[0].isDemo,false);
  const rows=serializeDataset(dataset,'evaluation').trim().split('\n').map(line=>JSON.parse(line));assert.equal(rows.length,2);assert.equal(rows[0].reference_answer,'参考答案甲');assert.equal(rows[0].is_demo,false);
  const run=createRun({kind:'generate',source:'dify',config});assert.equal(run.isDemo,false);assert.equal(getRunDataPurpose(run.request),'evaluation');
});

test('evaluation CSV reuses dynamic fields with zero training ratio',()=>{
  const config=createConfig();assert(config.dify);const csv=buildDifyCsv(SCHEMA,config.dify);const configs=parseDifyCsv({content:csv,schema:SCHEMA,form:config.dify});
  assert.equal(configs[0].purpose,'evaluation');assert.equal(configs[0].trainRatio,0);assert.equal(configs[0].dify?.inputs.query,'订单服务');
  assert.throws(()=>validateDifyForm({...SCHEMA,revision:'training-v1'},config.dify!),/已改变/);
});

test('connection purpose isolates schema identity and evaluation adapter uses its configured app',async context=>{
  let calls=0;const server=createServer(async(request,response)=>{
    response.setHeader('Content-Type','application/json');
    if(request.url==='/info'){response.end(JSON.stringify({name:'评测应用',mode:'completion'}));return;}
    if(request.url==='/parameters'){response.end(JSON.stringify({user_input_form:[{paragraph:{variable:'query',label:'题目要求',required:true,default:'订单服务'}}]}));return;}
    let body='';for await(const chunk of request)body+=chunk.toString();const payload=JSON.parse(body);calls++;assert.match(payload.inputs.query,/reference_answer/);
    response.end(JSON.stringify({answer:JSON.stringify([{question:'评测问题甲',reference_answer:'参考答案甲',category:'基础'},{question:'评测问题乙',reference_answer:'参考答案乙',category:'边界'}]),message_id:'eval-live'}));
  });
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));context.after(()=>{server.closeAllConnections();server.close();});const address=server.address();assert(address&&typeof address==='object');
  const connection={baseUrl:`http://127.0.0.1:${address.port}`,apiKey:'eval-test'};const evaluation=await readDifySchema(connection,AbortSignal.timeout(5000),'evaluation');const training=await readDifySchema(connection,AbortSignal.timeout(5000),'training');assert.notEqual(evaluation.revision,training.revision);
  const config={...createConfig(),dify:{...createDifyDefaults(evaluation),instructionField:'query'}};
  const result=await generateDifyChunk({connection,config,count:2,offset:0,excluded:[],signal:AbortSignal.timeout(5000)});assert.equal(result.samples[0].referenceAnswer,'参考答案甲');assert.equal(calls,1);
  await assert.rejects(generateDifyChunk({connection,config:{...config,dify:{...config.dify,revision:training.revision}},count:2,offset:0,excluded:[],signal:AbortSignal.timeout(5000)}),/已改变/);assert.equal(calls,1);
});
