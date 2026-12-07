'use client';
import { useEffect, useState } from 'react';
import { fetchDifySchema } from '@/adapters/dify-schema-client';
import type { DifySchema, DifyPurpose } from '@/types/dify';

export function useDifySchema(purpose:DifyPurpose='training'){
  const [schema,setSchema]=useState<DifySchema|null>(null);
  const [error,setError]=useState('');const [loading,setLoading]=useState(true);
  useEffect(()=>{let active=true;async function load(){try{const result=await fetchDifySchema(undefined,purpose);if(active)setSchema(result);}catch(cause){if(active)setError(cause instanceof Error?cause.message:'字段读取失败。');}finally{if(active)setLoading(false);}}void load();return()=>{active=false;};},[purpose]);
  async function reload(){setLoading(true);setSchema(null);setError('');try{setSchema(await fetchDifySchema(undefined,purpose));}catch(cause){setError(cause instanceof Error?cause.message:'字段读取失败。');}finally{setLoading(false);}}
  return {schema,error,loading,reload};
}
