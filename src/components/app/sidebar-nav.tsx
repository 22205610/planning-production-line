"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ACCOUNT_ITEMS, NAVIGATION, hrefFor, type NavItem } from "@/config/navigation";
import { cn } from "@/lib/utils";

function isActive(pathname: string, item: NavItem) {
  const href = hrefFor(item);
  return item.slug === "" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  const renderItem = (item: NavItem) => {
    const active = isActive(pathname, item);
    const Icon = item.icon;
    return (
      <li key={item.slug}>
        <Link
          href={hrefFor(item)}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className={cn(
            "group flex items-center gap-2.5 rounded-md px-2.5 py-[7px] text-[13.5px] font-medium transition-colors",
            "focus-visible:outline-2 focus-visible:outline-sidebar-ring",
            active
              ? "bg-sidebar-accent text-sidebar-accent-foreground"
              : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
          )}
        >
          <Icon
            className={cn(
              "size-4 shrink-0",
              active ? "text-sidebar-primary" : "opacity-80 group-hover:opacity-100",
            )}
          />
          <span className="truncate">{item.title}</span>
        </Link>
      </li>
    );
  };

  return (
    <nav aria-label="Main" className="grid gap-5">
      {NAVIGATION.map((group) => (
        <div key={group.label} className="grid gap-1">
          <p className="px-2.5 text-[10.5px] font-semibold tracking-[0.1em] text-sidebar-foreground/60 uppercase">
            {group.label}
          </p>
          <ul className="grid gap-0.5">{group.items.map(renderItem)}</ul>
        </div>
      ))}
      <div className="grid gap-1 border-t border-sidebar-border pt-4">
        <ul className="grid gap-0.5">{ACCOUNT_ITEMS.map(renderItem)}</ul>
      </div>
    </nav>
  );
}
