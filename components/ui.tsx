import Link from "next/link";
import type { Product, Tone } from "@/lib/types";

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

const TONE: Record<Tone, string> = {
  good: "bg-[#e5f2ea] text-[#1f6b45]",
  warn: "bg-[#f8efd4] text-[#8a5a00]",
  bad: "bg-[#f8e4e1] text-[#9f2d2d]",
  info: "bg-[#e5eef6] text-[#1e4d7b]",
  neutral: "bg-[#efeae2] text-[#5c564e]",
};

const MARK: Record<string, string> = {
  Ceramics: "bg-[#9c4a2b]",
  Textiles: "bg-[#1f6b45]",
  Cookware: "bg-[#1e4d7b]",
  Fragrance: "bg-[#9a6700]",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", TONE[tone])}>
      {children}
    </span>
  );
}

export function Mark({ name, category, imageUrl }: { name: string; category: string; imageUrl?: string }) {
  const letters = name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  if (imageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={imageUrl}
        alt={name}
        loading="lazy"
        className="h-10 w-10 shrink-0 rounded-lg border border-line bg-white object-cover"
      />
    );
  }
  return (
    <span
      className={cx(
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xs font-semibold text-white",
        MARK[category] ?? "bg-ink",
      )}
      aria-hidden
    >
      {letters}
    </span>
  );
}

export function ProductLabel({ product }: { product: Product }) {
  return (
    <span className="flex items-center gap-3">
      <Mark name={product.name} category={product.category} imageUrl={product.imageUrl} />
      <span className="min-w-0">
        <span className="block truncate font-medium text-ink">{product.name}</span>
        <span className="block font-mono text-xs text-muted">{product.sku}</span>
      </span>
    </span>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        {eyebrow ? (
          <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.16em] text-muted">{eyebrow}</p>
        ) : null}
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
        {description ? <p className="mt-1 text-sm leading-6 text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Button({
  variant = "primary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
}) {
  const styles = {
    primary: "bg-accent text-white hover:bg-[#1b6de0]",
    secondary: "border border-line bg-white text-ink hover:bg-[#f5f8fc]",
    danger: "border border-[#f0c9c9] bg-white text-bad hover:bg-[#fdecec]",
    ghost: "text-muted hover:bg-[#eef3fb] hover:text-ink",
  }[variant];
  return (
    <button
      {...props}
      className={cx(
        "inline-flex h-8 items-center justify-center rounded-md px-3 text-[13px] font-medium transition disabled:cursor-not-allowed disabled:opacity-50",
        styles,
        className,
      )}
    />
  );
}

export const fieldClass =
  "h-8 w-full rounded-md border border-line bg-white px-2.5 text-[13px] text-ink outline-none placeholder:text-[#9aa3b8] focus:border-accent";

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function Banner({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-4 rounded-xl border border-[#efd3c4] bg-accent-soft px-4 py-3 text-sm leading-6 text-[#6e3416]">
      {children}
    </div>
  );
}

export function Panel({
  title,
  action,
  children,
  className,
}: {
  title?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cx("rounded-2xl border border-line bg-card", className)}>
      {title ? (
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Tabs({
  tabs,
  value,
  onChange,
}: {
  tabs: { id: string; label: string; count?: number }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="mb-4 flex flex-wrap gap-1 rounded-xl bg-[#ebe4d6] p-1">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={cx(
            "rounded-lg px-3 py-1.5 text-sm transition",
            value === tab.id ? "bg-card font-medium text-ink shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          {tab.label}
          {tab.count !== undefined ? (
            <span className="ml-1.5 tabular-nums text-xs">{tab.count}</span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

export function Dialog({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <button type="button" className="absolute inset-0 bg-[#1c1915]/40" aria-label="Close" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative z-10 w-full max-w-lg rounded-2xl border border-line bg-card p-5 shadow-xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" onClick={onClose} className="text-sm text-muted hover:text-ink">
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-4 py-8 text-sm text-muted">{children}</p>;
}

export function TableWrap({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-sm">{children}</table>
    </div>
  );
}

export function Th({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <th className={cx("px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.14em] text-muted", className)}>
      {children}
    </th>
  );
}

export function Td({ children, className, colSpan }: { children: React.ReactNode; className?: string; colSpan?: number }) {
  return <td colSpan={colSpan} className={cx("px-4 py-3 align-middle", className)}>{children}</td>;
}

export function Splash() {
  return (
    <div suppressHydrationWarning className="flex min-h-screen items-center justify-center bg-bg">
      <div suppressHydrationWarning className="text-center">
        <div suppressHydrationWarning className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-ink text-sm font-semibold text-[#f3efe6]">
          S
        </div>
        <p className="text-sm text-muted">Loading inventory…</p>
      </div>
    </div>
  );
}

export function TextLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="text-sm font-medium text-accent hover:underline">
      {children}
    </Link>
  );
}
