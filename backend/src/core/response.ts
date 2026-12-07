import type { Request, Response } from 'express'

export interface PaginationParams {
  page: number
  limit: number
  offset: number
}

export function getParam(req: Request, name: string): string {
  const val = req.params[name]
  return Array.isArray(val) ? (val[0] ?? '') : (val ?? '')
}

export function parsePagination(req: Request, maxLimit = 100): PaginationParams {
  const rawPage = Number(req.query.page ?? 1)
  const rawLimit = Number(req.query.limit ?? 20)
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(Math.floor(rawLimit), maxLimit) : 20
  return { page, limit, offset: (page - 1) * limit }
}

export function sendSuccess<T>(res: Response, data: T, statusCode = 200, message?: string): void {
  res.status(statusCode).json({
    status: 'success',
    ...(message ? { message } : {}),
    data,
  })
}

export function sendPaginated<T>(
  res: Response,
  items: T[],
  total: number,
  pagination: PaginationParams,
): void {
  res.status(200).json({
    status: 'success',
    data: items,
    pagination: {
      total,
      page: pagination.page,
      limit: pagination.limit,
      totalPages: Math.max(1, Math.ceil(total / pagination.limit)),
    },
  })
}
