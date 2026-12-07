import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { assertUniqueQuestions, buildDifyRole, buildTrainingDataset, parseDifySamples, validateDifyTraining } from '../core/dify-training.ts';
import { DEFAULT_DATASET_CONFIG, serializeDataset } from '../core/datasets.ts';
import { generateDifyChunk } from '../adapters/dify-training.ts';
import { decodeWorkspace } from '../adapters/browser-storage.ts';
import { createSeedWorkspace } from '../adapters/seed-workspace.ts';
import { executeWorkflow } from '../services/run-workflow.ts';
import type { WorkbenchGateway, WorkflowEvent } from '../types/workbench.ts';

const CONFIG = {...DEFAULT_DATASET_CONFIG,role:'客服',scenario:'生活',sampleCount:10,trainRatio:1};
function createAnswer(count: number) {return JSON.stringify(Array.from({length:count},(_,index)=>({question:`问题${index}`,answer:`完整答案${index}`,category:'生活'})));}

test('training parser rejects truncation, missing fields, count mismatches and normalized duplicates', () => {
  assert.equal(parseDifySamples('```json\n'+createAnswer(10)+'\n```',10).length,10);
  assert.throws(()=>parseDifySamples('[{"question":',10),/完整JSON/);
  assert.throws(()=>parseDifySamples(createAnswer(3),10),/条数/);
  assert.throws(()=>parseDifySamples('[{"question":"a","answer":"","category":"生活"}]',1),/缺少/);
  const samples=parseDifySamples(createAnswer(2),2);samples[1].question=' 问题０？ ';
  assert.throws(()=>assertUniqueQuestions(samples),/重复/);
  assert.match(validateDifyTraining({...CONFIG,scenario:'其他'})??'',/场景/);
  assert.match(validateDifyTraining({...CONFIG,trainRatio:0.8})??'',/训练集/);
  assert.match(buildDifyRole({config:CONFIG,count:10,offset:10,excluded:['旧问题']}),/旧问题/);
});

test('real training dataset persists without demo flag and exports only user/assistant messages', () => {
  const dataset=buildTrainingDataset({config:CONFIG,samples:parseDifySamples(createAnswer(10),10),messageIds:['upstream-id']});
  assert.equal(dataset.evaluationSamples.length,0);assert.equal(dataset.isDemo,false);
  const rows=serializeDataset(dataset,'train').trim().split('\n').map(line=>JSON.parse(line));
  assert.equal(rows.length,10);assert.deepEqual(Object.keys(rows[0]),['messages']);
  assert.deepEqual(rows[0].messages.map((message:{role:string})=>message.role),['user','assistant']);
  const workspace=createSeedWorkspace();workspace.datasets.unshift(dataset);
  const decoded=decodeWorkspace(JSON.stringify(workspace));assert.equal(decoded.canPersist,true);assert.equal(decoded.state.datasets[0].isDemo,false);
});

test('Dify adapter forwards configured inputs and key; rejects invalid upstream content', async context => {
  let received: Record<string,unknown>={};let auth='';let broken=false;
  const server=createServer(async(request,response)=>{if(request.url==='/info'){response.setHeader('Content-Type','application/json');response.end(JSON.stringify({name:'test',mode:'completion'}));return;}if(request.url==='/parameters'){response.setHeader('Content-Type','application/json');response.end(JSON.stringify({user_input_form:[{paragraph:{variable:'role',label:'角色',required:true}},{number:{variable:'number',label:'条数'}},{select:{variable:'site',label:'场景',options:['生活']}}]}));return;}let body='';for await(const chunk of request)body+=chunk.toString();received=JSON.parse(body);auth=request.headers.authorization??'';response.setHeader('Content-Type','application/json');response.end(JSON.stringify({answer:broken?'not-json':createAnswer(2),message_id:'dify-message'}));});
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));const address=server.address();assert(address&&typeof address==='object');
  const originalAddress=process.env.DIFY_TRAINING_BASE_URL;const originalKey=process.env.DIFY_TRAINING_API_KEY;
  context.after(()=>{if(originalAddress===undefined)delete process.env.DIFY_TRAINING_BASE_URL;else process.env.DIFY_TRAINING_BASE_URL=originalAddress;if(originalKey===undefined)delete process.env.DIFY_TRAINING_API_KEY;else process.env.DIFY_TRAINING_API_KEY=originalKey;server.closeAllConnections();server.close();});
  process.env.DIFY_TRAINING_BASE_URL=`http://127.0.0.1:${address.port}`;process.env.DIFY_TRAINING_API_KEY='test-only';
  const connection={baseUrl:`http://127.0.0.1:${address.port}`,apiKey:'test-only'};
  const result=await generateDifyChunk({connection,config:CONFIG,count:2,offset:0,excluded:[],signal:AbortSignal.timeout(5000)});
  assert.equal(result.samples.length,2);assert.equal(auth,'Bearer test-only');assert.equal((received.inputs as Record<string,unknown>).number,2);assert.equal((received.inputs as Record<string,unknown>).site,'生活');assert.equal(received.response_mode,'blocking');
  broken=true;await assert.rejects(generateDifyChunk({connection,config:CONFIG,count:2,offset:0,excluded:[],signal:AbortSignal.timeout(5000)}),/完整JSON/);
});

test('real batch validates all rows before paid calls and never invokes scoring or reports', async () => {
  let calls=0;const events: WorkflowEvent[]=[];
  const unavailable=async():Promise<never>=>{throw new Error('unexpected downstream call');};
  const gateway:WorkbenchGateway={async generateDataset(config){calls++;return buildTrainingDataset({config,samples:parseDifySamples(createAnswer(10),10),messageIds:[]});},inferSamples:unavailable,scoreSamples:unavailable,writeReport:unavailable};
  await assert.rejects(executeWorkflow({gateway,runId:'batch',request:{kind:'batch',source:'dify',configs:[CONFIG,{...CONFIG,scenario:'不支持'}],filename:'input.csv'},onEvent:event=>events.push(event)}),/第 2 行/);
  assert.equal(calls,0);
  await executeWorkflow({gateway,runId:'batch',request:{kind:'batch',source:'dify',configs:[CONFIG,CONFIG],filename:'input.csv'},onEvent:event=>events.push(event)});
  assert.equal(calls,2);const datasets=events.filter(event=>event.type==='dataset');assert.equal(datasets.length,2);assert(datasets.every(event=>event.dataset.isDemo===false));
  assert.equal(events.some(event=>event.type==='report'),false);
});
