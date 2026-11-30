"use client";

import { Button, Empty, TableWrap, cx, fieldClass } from "@/components/ui";

export function ListFrame({
  filters,
  filter,
  onFilter,
  search,
  onSearch,
  searchPlaceholder,
  from,
  to,
  total,
  page,
  pages,
  perPage,
  onPage,
  onPerPage,
  sortOrder,
  onSort,
  action,
  note,
  children,
  empty,
}: {
  filters: { id: string; label: string }[];
  filter: string;
  onFilter: (id: string) => void;
  search: string;
  onSearch: (value: string) => void;
  searchPlaceholder: string;
  from: number;
  to: number;
  total: number;
  page: number;
  pages: number;
  perPage: number;
  onPage: (page: number) => void;
  onPerPage: (perPage: number) => void;
  sortOrder: "A" | "D";
  onSort: () => void;
  action?: React.ReactNode;
  note?: string;
  children: React.ReactNode;
  empty?: string;
}) {
  return (
    <section className="overflow-hidden rounded-md border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-3 py-2">
        <label className="min-w-0">
          <span className="sr-only">Filter</span>
          <select
            value={filter}
            onChange={(event) => onFilter(event.target.value)}
            className="h-8 max-w-full rounded-md border border-transparent bg-transparent pr-6 text-base font-semibold text-ink outline-none hover:border-line"
          >
            {filters.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder={searchPlaceholder}
            className={`${fieldClass} w-52`}
          />
          {action}
        </div>
      </div>
      {note ? <p className="border-b border-line bg-accent-soft px-4 py-2 text-xs text-info">{note}</p> : null}
      {total === 0 ? <Empty>{empty ?? "No records in this view."}</Empty> : children}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-2 text-xs text-muted">
        <p>
          {total === 0 ? "0 records" : `${from}–${to} of ${total}`}
          <button type="button" onClick={onSort} className="ml-3 text-info hover:underline">
            Created time {sortOrder === "D" ? "↓" : "↑"}
          </button>
        </p>
        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" className="h-7 px-2" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            Prev
          </Button>
          <span className="tabular-nums">
            {page} / {pages}
          </span>
          <Button type="button" variant="secondary" className="h-7 px-2" disabled={page >= pages} onClick={() => onPage(page + 1)}>
            Next
          </Button>
          <select
            value={perPage}
            onChange={(event) => onPerPage(Number(event.target.value))}
            className={cx(fieldClass, "h-7 w-[110px]")}
            aria-label="Rows per page"
          >
            <option value={10}>10 per page</option>
            <option value={25}>25 per page</option>
            <option value={50}>50 per page</option>
          </select>
        </div>
      </div>
    </section>
  );
}

export function SortableHead({
  label,
  active,
  order,
  onSort,
}: {
  label: string;
  active?: boolean;
  order?: "A" | "D";
  onSort?: () => void;
}) {
  if (!onSort) {
    return <span>{label}</span>;
  }
  return (
    <button type="button" onClick={onSort} className="inline-flex items-center gap-1 hover:text-ink">
      {label}
      <span className={active ? "text-info" : "text-[#c5cad6]"}>{active && order === "A" ? "↑" : "↓"}</span>
    </button>
  );
}

export { TableWrap };
