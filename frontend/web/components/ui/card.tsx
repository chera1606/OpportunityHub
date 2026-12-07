import type { HTMLAttributes, ReactNode } from "react";

export function Card({
  className = "",
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  return (
    <div
      className={`rounded-[12px] border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardSection({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={`p-4 ${className}`}>{children}</div>;
}
