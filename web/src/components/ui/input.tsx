import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-11 w-full rounded-md border border-input bg-card px-3 text-base placeholder:text-muted-foreground focus:border-primary aria-invalid:border-destructive aria-invalid:outline-destructive disabled:bg-muted sm:text-sm",
        className,
      )}
      {...props}
    />
  );
}
