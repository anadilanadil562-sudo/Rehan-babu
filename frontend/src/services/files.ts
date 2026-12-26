import { MAX_ATTACHMENT_BYTES, MAX_ATTACHMENTS } from '../config/appConfig';
import type { PendingAttachment } from '../types';

const IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'csv', 'json', 'js', 'ts', 'tsx', 'jsx', 'py', 'html', 'css',
  'sql', 'xml', 'yaml', 'yml', 'toml', 'sh', 'log', 'java', 'kt', 'c', 'cpp', 'go', 'rs',
]);

function inferMimeType(file: File): string {
  if (file.type) return file.type.toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'md') return 'text/markdown';
  if (ext === 'csv') return 'text/csv';
  if (ext === 'json') return 'application/json';
  if (TEXT_EXTENSIONS.has(ext)) return 'text/plain';
  return 'application/octet-stream';
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Failed to read "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

export async function processSelectedFiles(
  fileList: FileList | File[],
  existingCount: number
): Promise<{ added: PendingAttachment[]; errors: string[] }> {
  const files = Array.from(fileList);
  const added: PendingAttachment[] = [];
  const errors: string[] = [];

  for (const file of files) {
    if (existingCount + added.length >= MAX_ATTACHMENTS) {
      errors.push(`Maximum ${MAX_ATTACHMENTS} files allowed per message.`);
      break;
    }

    if (file.size > MAX_ATTACHMENT_BYTES) {
      errors.push(`"${file.name}" is larger than 4 MB (free-tier safe limit).`);
      continue;
    }

    const mimeType = inferMimeType(file);
    let kind: 'image' | 'pdf' | 'text' | null = null;
    if (IMAGE_MIMES.has(mimeType)) kind = 'image';
    else if (mimeType === 'application/pdf') kind = 'pdf';
    else if (mimeType.startsWith('text/') || mimeType === 'application/json' || mimeType === 'application/javascript') {
      kind = 'text';
    }

    if (!kind) {
      errors.push(`"${file.name}" (${mimeType}) is not supported. Use images, PDF, or text/code files.`);
      continue;
    }

    try {
      const dataBase64 = await readAsBase64(file);
      const previewUrl = kind === 'image' ? URL.createObjectURL(file) : undefined;
      added.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        mimeType,
        size: file.size,
        kind,
        dataBase64,
        previewUrl,
      });
    } catch (err) {
      errors.push(err instanceof Error ? err.message : `Failed to process "${file.name}".`);
    }
  }

  return { added, errors };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
