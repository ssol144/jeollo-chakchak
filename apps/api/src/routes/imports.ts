import { Router } from 'express';
import multer from 'multer';
import { importCommitSchema, importMappingSchema } from '@jeollo/shared';
import { z } from 'zod';
import { prisma } from '../db';
import { AppError } from '../lib/errors';
import { MAX_IMPORT_BYTES } from '../services/imports/parseFile';
import { commitImport, createImportJob, previewImport } from '../services/imports/importService';

export const importsRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMPORT_BYTES, files: 1 },
});

importsRouter.post('/', upload.single('file'), async (req, res) => {
  if (!req.file)
    throw new AppError(400, 'NO_FILE', '파일을 선택해 주세요.', undefined, 'excel-format');
  // multer 는 파일명을 latin1 로 해석하므로 UTF-8 로 복원 (한글 파일명)
  const name = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
  res.status(201).json(await createImportJob(req.userId, req.file.buffer, name));
});

const accountOpt = z.object({ accountId: z.string().nullish() });

importsRouter.post('/:id/preview', async (req, res) => {
  const input = importMappingSchema.merge(accountOpt).parse(req.body);
  res.json(
    await previewImport(req.userId, req.params.id, input.mapping, {
      ...input.options,
      accountId: input.accountId,
    }),
  );
});

importsRouter.post('/:id/commit', async (req, res) => {
  const input = importCommitSchema.merge(accountOpt).parse(req.body);
  res.json(
    await commitImport(req.userId, req.params.id, input.mapping, {
      ...input.options,
      accountId: input.accountId,
      skipDuplicates: input.skipDuplicates,
      saveMappingName: input.saveMappingName,
      excludeRows: input.excludeRows,
    }),
  );
});

importsRouter.get('/', async (req, res) => {
  const jobs = await prisma.importJob.findMany({
    where: { userId: req.userId },
    orderBy: { createdAt: 'desc' },
    take: 20,
    select: {
      id: true,
      fileName: true,
      fileType: true,
      status: true,
      totalRows: true,
      importedRows: true,
      duplicateRows: true,
      errorRows: true,
      errorMessage: true,
      createdAt: true,
      completedAt: true,
    },
  });
  res.json(jobs);
});

importsRouter.get('/mappings', async (req, res) => {
  res.json(
    await prisma.importMapping.findMany({
      where: { userId: req.userId },
      orderBy: { updatedAt: 'desc' },
    }),
  );
});

importsRouter.delete('/mappings/:id', async (req, res) => {
  await prisma.importMapping.deleteMany({ where: { id: req.params.id, userId: req.userId } });
  res.status(204).end();
});
