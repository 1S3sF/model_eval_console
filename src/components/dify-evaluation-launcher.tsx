'use client';
import { useState } from 'react';
import { Button, Modal } from './ui';
import { DifyGeneration } from './dify-generation';
import x from './extensions.module.css';

export function DifyEvaluationLauncher(){
  const [open,setOpen]=useState(false);const [batch,setBatch]=useState(false);
  return <><Button type="button" intent="evaluation" onClick={()=>{setBatch(false);setOpen(true);}}>生成评测集（Dify）</Button>
    {open&&<Modal title="生成评测集" subtitle="独立连接评测集Dify应用，自动读取输入字段；生成问题和参考答案。" onClose={()=>setOpen(false)} wide={batch}>
      <div className={x.segmented}><button type="button" aria-pressed={!batch} onClick={()=>setBatch(false)}>单次生成</button><button type="button" aria-pressed={batch} onClick={()=>setBatch(true)}>批量生成</button></div>
      <DifyGeneration batch={batch} purpose="evaluation" onStarted={()=>setOpen(false)}/>
    </Modal>}
  </>;
}
