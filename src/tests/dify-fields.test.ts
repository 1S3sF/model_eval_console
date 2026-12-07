import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseDifyFields, createDifyDefaults, validateDifyForm } from '../core/dify-fields.ts';
import { buildDifyInputs } from '../core/dify-request.ts';
import { buildDifyCsv, parseDifyCsv } from '../adapters/dify-csv.ts';
import type { DifySchema } from '../types/dify.ts';
import Papa from 'papaparse';
import { createServer } from 'node:http';
import { generateDifyChunk } from '../adapters/dify-training.ts';
import { readDifySchema } from '../adapters/dify-connection.ts';

function createSchema():DifySchema{return {name:'动作训练',mode:'completion',baseUrl:'https://example.com/v1',revision:'revision1',fields:parseDifyFields({user_input_form:[
  {paragraph:{variable:'person',label:'人物',required:true}},
  {select:{variable:'action',label:'动作',required:true,options:['行走','站立']}},
  {'text-input':{variable:'shape',label:'形态',required:true,max_length:20}},
  {number:{variable:'quantity',label:'数量',required:true,min:1,max:100}},
  {checkbox:{variable:'natural',label:'自然动作',default:false}},
]})};}
function createForm(schema:DifySchema){const form=createDifyDefaults(schema);return {...form,instructionField:'person',countField:'quantity',inputs:{person:'年轻人',action:'行走',shape:'直立',quantity:'',natural:false}};}

test('fields retain variable names, types, required flags, options and false defaults',()=>{
  const schema=createSchema();assert.equal(schema.fields.length,5);assert.equal(schema.fields[0].type,'paragraph');assert.deepEqual(schema.fields[1].options,['行走','站立']);assert.equal(schema.fields[4].defaultValue,false);
  const form=createDifyDefaults(schema);assert.equal(form.instructionField,'');assert.equal(form.countField,'');assert.equal(form.inputs.natural,false);
  assert.throws(()=>parseDifyFields({user_input_form:[{paragraph:{variable:'x',label:'a'}},{paragraph:{variable:'x',label:'b'}}]}),/重复/);
});

test('dynamic input validation blocks missing fields, bad selects, stale revisions and unsupported types',()=>{
  const schema=createSchema(),form=createForm(schema);validateDifyForm(schema,form);
  assert.throws(()=>validateDifyForm(schema,{...form,inputs:{...form.inputs,person:''}}),/人物/);
  assert.throws(()=>validateDifyForm(schema,{...form,inputs:{...form.inputs,action:'飞行'}}),/动作/);
  assert.throws(()=>validateDifyForm(schema,{...form,revision:'old'}),/已改变/);
  assert.throws(()=>validateDifyForm(schema,{...form,countField:'action'}),/数字/);
  assert.throws(()=>validateDifyForm({...schema,fields:parseDifyFields({user_input_form:[{file:{variable:'image',label:'图片',required:true}}]})},form),/暂不支持/);
});

test('request injects generation instructions only into selected text field, preserving other typed values',()=>{
  const schema=createSchema(),form=createForm(schema);const config={topic:'人物动作问答',requirements:'准确完整',sampleCount:10,trainRatio:1,dify:form};
  const inputs=buildDifyInputs({schema,config,count:10,offset:0,excluded:['已有问题']});
  assert.match(String(inputs.person),/年轻人/);assert.match(String(inputs.person),/已有问题/);assert.equal(inputs.action,'行走');assert.equal(inputs.shape,'直立');assert.equal(inputs.quantity,10);assert.equal(inputs.natural,false);assert.equal(Object.hasOwn(inputs,'role'),false);assert.equal(Object.hasOwn(inputs,'site'),false);
});

test('CSV template follows schema; batch import types values and rejects old or partially invalid files',()=>{
  const schema=createSchema(),form=createForm(schema);const template=buildDifyCsv(schema,form);const parsed=Papa.parse<string[]>(template.replace(/^\ufeff/,'')).data;
  assert(parsed[0].includes('person'));assert(parsed[0].includes('action'));assert(!parsed[0].includes('role'));assert(!parsed[0].includes('quantity'));
  const header=parsed[0];const row=header.map(column=>({'$schema':'revision1','$topic':'测试主题','$requirements':'准确','$samples':'10',person:'人物,包含逗号',action:'行走',shape:'直立',natural:'false'} as Record<string,string>)[column]);
  const content=Papa.unparse([header,row]);const configs=parseDifyCsv({content,schema,form});assert.equal(configs[0].dify?.inputs.person,'人物,包含逗号');assert.equal(configs[0].dify?.inputs.natural,false);assert.equal(configs[0].sampleCount,10);
  assert.throws(()=>parseDifyCsv({content:content.replace('revision1','old'),schema,form}),/旧应用/);
  const bad=[...row];bad[header.indexOf('action')]='未知';assert.throws(()=>parseDifyCsv({content:Papa.unparse([header,row,bad]),schema,form}),/第3行/);
});

test('workflow uses configured output field and preserves dynamic inputs without role/site assumptions',async context=>{
  let requestPath='';let failed=false;
  const server=createServer(async(request,response)=>{
    response.setHeader('Content-Type','application/json');
    if(request.url==='/info'){response.end(JSON.stringify({name:'workflow',mode:'workflow'}));return;}
    if(request.url==='/parameters'){response.end(JSON.stringify({user_input_form:[{paragraph:{variable:'person',label:'人物',required:true}},{number:{variable:'quantity',label:'数量'}}]}));return;}
    requestPath=request.url??'';let body='';for await(const chunk of request)body+=chunk.toString();const payload=JSON.parse(body);assert.equal(payload.inputs.quantity,2);assert.equal(Object.hasOwn(payload.inputs,'role'),false);
    response.end(JSON.stringify({workflow_run_id:'workflow-run',data:{status:failed?'failed':'succeeded',outputs:{result:[{question:'问题甲',answer:'答案甲',category:'测试'},{question:'问题乙',answer:'答案乙',category:'测试'}]}}}));
  });
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));context.after(()=>{server.closeAllConnections();server.close();});const address=server.address();assert(address&&typeof address==='object');
  const connection={baseUrl:`http://127.0.0.1:${address.port}`,apiKey:'test-only'};const schema=await readDifySchema(connection,AbortSignal.timeout(5000));
  const form={...createDifyDefaults(schema),instructionField:'person',countField:'quantity',outputField:'result',inputs:{person:'青年',quantity:''}};
  const config={topic:'动作问答',requirements:'准确',sampleCount:10,trainRatio:1,dify:form};
  const result=await generateDifyChunk({connection,config,count:2,offset:0,excluded:[],signal:AbortSignal.timeout(5000)});assert.equal(requestPath,'/workflows/run');assert.equal(result.samples.length,2);assert.equal(result.messageId,'workflow-run');
  failed=true;await assert.rejects(generateDifyChunk({connection,config,count:2,offset:0,excluded:[],signal:AbortSignal.timeout(5000)}),/未成功完成/);
});
