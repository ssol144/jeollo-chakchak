export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
    public guideId?: string,
  ) {
    super(message);
  }
}

export const notFound = (what = '데이터') =>
  new AppError(404, 'NOT_FOUND', `${what}를 찾을 수 없습니다.`);
export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, 'BAD_REQUEST', message, details);
export const unauthorized = (message = '로그인이 필요합니다.') =>
  new AppError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = '접근 권한이 없습니다.') =>
  new AppError(403, 'FORBIDDEN', message);
