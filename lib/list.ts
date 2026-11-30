"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

export interface ListQuery {
  filter: string;
  perPage: number;
  sortColumn: string;
  sortOrder: "A" | "D";
  page: number;
  setFilter: (filter: string) => void;
  setPage: (page: number) => void;
  setPerPage: (perPage: number) => void;
  toggleSort: () => void;
}

export function useListQuery(): ListQuery {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const filter = params.get("filter_by") || "Status.All";
  const parsedPerPage = Number(params.get("per_page") || 25);
  const perPage = parsedPerPage === 10 || parsedPerPage === 50 ? parsedPerPage : 25;
  const sortColumn = params.get("sort_column") || "created_time";
  const sortOrder = params.get("sort_order") === "A" ? "A" : "D";
  const page = Math.max(1, Number(params.get("page") || 1) || 1);

  function write(next: { filter?: string; perPage?: number; sortOrder?: "A" | "D"; page?: number }) {
    const query = new URLSearchParams(params.toString());
    query.set("filter_by", next.filter ?? filter);
    query.set("per_page", String(next.perPage ?? perPage));
    query.set("sort_column", "created_time");
    query.set("sort_order", next.sortOrder ?? sortOrder);
    query.set("page", String(next.page ?? page));
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  }

  useEffect(() => {
    if (
      params.get("filter_by") &&
      params.get("per_page") &&
      params.get("sort_column") &&
      params.get("sort_order")
    ) {
      return;
    }
    write({});
    // Fill the address bar once so the list matches the Zoho query shape.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    filter,
    perPage,
    sortColumn,
    sortOrder,
    page,
    setFilter: (value) => write({ filter: value, page: 1 }),
    setPage: (value) => write({ page: value }),
    setPerPage: (value) => write({ perPage: value, page: 1 }),
    toggleSort: () => write({ sortOrder: sortOrder === "D" ? "A" : "D", page: 1 }),
  };
}

export function sortByTime<T>(rows: T[], time: (row: T) => string, order: "A" | "D") {
  return [...rows].sort((a, b) => {
    const diff = time(a).localeCompare(time(b));
    return order === "A" ? diff : -diff;
  });
}

export function paginate<T>(rows: T[], page: number, perPage: number) {
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / perPage) || 1);
  const current = Math.min(Math.max(page, 1), pages);
  const start = (current - 1) * perPage;
  return {
    total,
    pages,
    current,
    from: total === 0 ? 0 : start + 1,
    to: Math.min(start + perPage, total),
    rows: rows.slice(start, start + perPage),
  };
}
