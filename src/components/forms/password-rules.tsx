"use client";

import { CheckIcon, CircleIcon } from "lucide-react";
import { PASSWORD_RULES } from "@/lib/validation/auth";
import { cn } from "@/lib/utils";

export function PasswordRules({ value }: { value: string }) {
  return (
    <ul className="grid gap-1 text-[13px]" aria-label="Password requirements">
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(value);
        return (
          <li
            key={rule.id}
            className={cn(
              "flex items-center gap-1.5 transition-colors",
              met ? "text-success" : "text-muted-foreground",
            )}
          >
            {met ? <CheckIcon className="size-3.5" /> : <CircleIcon className="size-3" />}
            {rule.label}
            <span className="sr-only">{met ? "(met)" : "(not met yet)"}</span>
          </li>
        );
      })}
    </ul>
  );
}
