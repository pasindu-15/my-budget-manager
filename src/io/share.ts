function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * iOS share sheet when available (save to Files / iCloud Drive), otherwise a download.
 * Call it straight from a tap: Safari refuses the share sheet without a fresh user action.
 */
export async function shareOrDownload(blob: Blob, filename: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (e) {
      const name = (e as Error).name;
      if (name === 'AbortError') return 'cancelled';
      if (name !== 'NotAllowedError') throw e;
      // Share sheet refused (no recent tap): fall through to a download.
    }
  }
  download(blob, filename);
  return 'downloaded';
}
