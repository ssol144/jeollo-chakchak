import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { MulterError } from 'multer';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details, guideId: err.guideId },
    });
  }
  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: details[0]?.message ?? '입력값을 확인해 주세요.',
        details,
      },
    });
  }
  if (err instanceof MulterError) {
    const tooLarge = err.code === 'LIMIT_FILE_SIZE';
    return res.status(tooLarge ? 413 : 400).json({
      error: {
        code: tooLarge ? 'FILE_TOO_LARGE' : 'UPLOAD_ERROR',
        message: tooLarge ? '파일이 너무 큽니다.' : '파일 업로드 중 오류가 발생했습니다.',
        guideId: tooLarge ? 'excel-size' : undefined,
      },
    });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return res
        .status(409)
        .json({ error: { code: 'CONFLICT', message: '이미 존재하는 데이터입니다.' } });
    }
    if (err.code === 'P2025') {
      return res
        .status(404)
        .json({ error: { code: 'NOT_FOUND', message: '데이터를 찾을 수 없습니다.' } });
    }
  }
  if ((err as any)?.type === 'entity.too.large') {
    return res
      .status(413)
      .json({ error: { code: 'PAYLOAD_TOO_LARGE', message: '요청 데이터가 너무 큽니다.' } });
  }
  if ((err as any)?.type === 'entity.parse.failed') {
    return res
      .status(400)
      .json({ error: { code: 'BAD_JSON', message: '요청 형식이 올바르지 않습니다.' } });
  }
  logger.error(`${req.method} ${req.path} 처리 중 오류`, err);
  res.status(500).json({
    error: {
      code: 'INTERNAL',
      message: '일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
    },
  });
}
