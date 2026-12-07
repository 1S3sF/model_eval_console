export function formatDate(value: string, includeTime = true): string {
  return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit',
    ...(includeTime ? { hour: '2-digit', minute: '2-digit', hour12: false } as const : {}) }).format(new Date(value));
}

export function formatFullDate(value: string): string {
  return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: 'long', day: 'numeric' })
    .format(new Date(value));
}

export function formatNumber(value: number): string {
  return value.toLocaleString('zh-CN');
}
