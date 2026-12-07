export function downloadText(options: { content: string; filename: string; contentType: string }): void {
  const mobile=window as Window & {evalStudioSaveFile?:(file:typeof options)=>void};
  if(mobile.evalStudioSaveFile){mobile.evalStudioSaveFile(options);return;}
  const url = URL.createObjectURL(new Blob([options.content], { type: options.contentType }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = options.filename.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_');
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
