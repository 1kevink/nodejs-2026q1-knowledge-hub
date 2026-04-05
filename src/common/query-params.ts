export interface PaginatedResponse<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
}

export interface ListQueryParams {
  page?: string;
  limit?: string;
  sortBy?: string;
  order?: string;
}

export function applyListQuery<T extends Record<string, any>>(
  items: T[],
  params: ListQueryParams,
): T[] | PaginatedResponse<T> {
  let result = [...items];

  if (params.sortBy) {
    const dir = params.order === 'desc' ? -1 : 1;
    const key = params.sortBy;
    result.sort((a, b) => {
      const aVal = a[key];
      const bVal = b[key];
      if (aVal < bVal) return -1 * dir;
      if (aVal > bVal) return 1 * dir;
      return 0;
    });
  }

  if (params.page !== undefined || params.limit !== undefined) {
    const page = Math.max(Number(params.page) || 1, 1);
    const limit = Math.max(Number(params.limit) || 10, 1);
    const total = result.length;
    const start = (page - 1) * limit;
    return { data: result.slice(start, start + limit), page, limit, total };
  }

  return result;
}
