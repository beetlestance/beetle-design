import type { UploadItem } from '../useActivity.js';

/** "41 of 72 MB": both numbers in the unit the total needs, never a percentage. */
export function ofBytes(received: number, total: number): string {
  const [unit, size] = total >= 1e9 ? ['GB', 1e9] : total >= 1e6 ? ['MB', 1e6] : ['KB', 1e3];
  const format = (n: number) => (n / size).toLocaleString(undefined, { maximumFractionDigits: n / size < 10 ? 1 : 0 });
  return `${format(received)} of ${format(total)} ${unit}`;
}

export const uploadName = (u: UploadItem) => u.product?.name ?? u.project ?? 'Unnamed upload';
