export class PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
}

export class PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}
