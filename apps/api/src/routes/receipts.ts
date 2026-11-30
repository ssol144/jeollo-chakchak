import multer from 'multer';
import { resolve, join } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { env } from '../env';
import { AppError } from '../lib/errors';

const ROOT = resolve(env.uploadDir ?? resolve(process.cwd(), 'uploads'));
export const receiptDir = (userId: string) =>
  join(ROOT, 'receipts', userId.replace(/[^a-z0-9]/gi, ''));

const ALLOWED = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['image/heic', 'heic'],
  ['application/pdf', 'pdf'],
]);

/** 영수증 업로드: 이미지/PDF, 10MB 이하. 파일명은 서버가 생성(경로 조작 방지) */
export const receiptUpload = multer({
  storage: multer.diskStorage({
    destination: async (req, _file, cb) => {
      const dir = receiptDir(req.userId);
      await mkdir(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) =>
      cb(null, `${req.params.id}-${Date.now()}.${ALLOWED.get(file.mimetype)}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED.has(file.mimetype))
      return cb(
        new AppError(
          400,
          'RECEIPT_TYPE',
          '영수증은 JPG, PNG, WEBP, HEIC, PDF 파일만 첨부할 수 있습니다.',
        ),
      );
    cb(null, true);
  },
});

export const receiptRoot = ROOT;
