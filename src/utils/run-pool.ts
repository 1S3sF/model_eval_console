/** 以固定并发数依次处理，结果顺序与输入一致；任一项失败即整体失败。 */
export async function mapWithConcurrency<Input, Output>(options: {
  items: Input[]; limit: number; task: (item: Input) => Promise<Output>; onProgress: (completed: number) => void;
}): Promise<Output[]> {
  const results = new Array<Output>(options.items.length);
  let next = 0; let completed = 0;
  async function work(): Promise<void> {
    while (next < options.items.length) {
      const index = next++;
      results[index] = await options.task(options.items[index]);
      options.onProgress(++completed);
    }
  }
  await Promise.all(Array.from({ length: Math.min(options.limit, options.items.length) }, work));
  return results;
}
