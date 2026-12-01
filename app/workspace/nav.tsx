"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export type NavItem = {
  href: string;
  icon: ReactNode;
  /** Show in the mobile tab bar only. */
  tabOnly?: boolean;
  label: ReactNode;
  /** "exact" matches /workspace only; a string matches any path containing it. */
  current?: "exact" | string;
};

export function NavLinks({
  items,
  className,
}: {
  items: NavItem[];
  className?: string;
}) {
  const visible = className ? items : items.filter((i) => !i.tabOnly);
  const path = usePathname();
  return (
    <nav className={className} aria-label={className ? "Tabs" : "Main"}>
      {visible.map((item) => {
        const here =
          item.current === "exact"
            ? path === "/workspace"
            : item.current
              ? path.includes(item.current)
              : false;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={here ? "page" : undefined}
          >
            {item.icon}
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
