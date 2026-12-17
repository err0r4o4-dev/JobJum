import { cn } from "@/shared/lib/cn";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn("size-7 shrink-0", className)}
    >
      <path
        d="M28.6 4.4a1.2 1.2 0 0 0-1.32-.24L3.88 13.78a1.2 1.2 0 0 0 .08 2.25l7.95 2.75 2.75 7.95a1.2 1.2 0 0 0 2.25.08L28.84 5.72a1.2 1.2 0 0 0-.24-1.32Z"
        fill="var(--jj-cta-from)"
      />
      <path
        d="M11.91 18.78 27.6 5.2l-12.94 15.8-.93 4.35-1.82-6.57Z"
        fill="var(--jj-cta-foreground)"
        fillOpacity="0.32"
      />
    </svg>
  );
}

export function BrandWordmark({
  className,
  markClassName,
}: {
  className?: string;
  markClassName?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-xl font-bold tracking-tight", className)}>
      <BrandMark className={cn("size-8", markClassName)} />
      <span aria-hidden className="uppercase tracking-wide">
        <span className="text-text">JOB</span>
        <span className="text-primary">JUM</span>
      </span>
    </span>
  );
}
