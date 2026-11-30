import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** <input type="datetime-local"> 값 (KST 기준) */
export function toLocalInput(d: Date | string = new Date()): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  const k = new Date(date.getTime() + 9 * 3600 * 1000);
  return k.toISOString().slice(0, 16);
}

/** datetime-local 값(KST) → ISO */
export function fromLocalInput(v: string): string {
  return new Date(`${v}:00+09:00`).toISOString();
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
