import { cva } from "class-variance-authority";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-control text-sm font-semibold whitespace-nowrap transition-all disabled:pointer-events-none disabled:opacity-60 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-gradient-to-r from-cta-from to-cta-to text-cta-foreground shadow-md shadow-[#1D63DC]/25 hover:from-[#1856C4] hover:to-[#1064AE] active:scale-[0.99]",
        secondary:
          "border border-border bg-surface/90 text-text hover:border-primary/35 hover:bg-surface-raised dark:border-[#24385D] dark:bg-[#101E38]/90 dark:hover:bg-[#152748]",
        ghost: "font-medium text-text-muted hover:bg-surface-raised hover:text-text",
        danger: "bg-danger text-danger-foreground hover:bg-danger/90",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        sm: "h-9 px-3.5 text-xs",
        md: "h-10 px-4",
        lg: "h-12 px-5 text-base",
        icon: "size-10",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);
