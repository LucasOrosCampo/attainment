import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("rounded-lg border bg-card p-5 shadow-[0_2px_4px_#0f383b05]", className)}
      {...props}
    />
  );
}
