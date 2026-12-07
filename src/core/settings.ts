import type { ConnectionSettings } from '../types/workbench.ts';

export function validateSettings(settings: ConnectionSettings): string | undefined {
  if (!settings.model.name.trim()) return '请填写模型显示名称。';
  const addresses = [[settings.difyBaseUrl, 'Dify 服务地址'], [settings.model.baseUrl, '模型服务地址']] as const;
  for (const [address, label] of addresses) {
    if (!address.trim()) continue;
    try {
      const url = new URL(address.trim());
      if (!['https:', 'http:'].includes(url.protocol) || !url.hostname || url.username || url.password) {
        return `${label}需要是有效的 HTTP 或 HTTPS 地址，且不能包含账号密码。`;
      }
    } catch {
      return `请填写有效的${label}，例如 https://example.com/v1。`;
    }
  }
}
