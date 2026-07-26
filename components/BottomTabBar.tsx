"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MapPin, FileText, User } from "lucide-react";

const TABS = [
  { href: "/", label: "Bản đồ", icon: MapPin },
  { href: "/my-locations", label: "Của tôi", icon: FileText },
  { href: "/admin", label: "Admin", icon: User },
];

export default function BottomTabBar() {
  const pathname = usePathname();
  return (
    <nav className="sticky bottom-0 z-30 flex border-t border-border bg-surface pb-[max(10px,env(safe-area-inset-bottom))] pt-2">
      {TABS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href;
        return (
          <Link key={href} href={href} className="flex flex-1 flex-col items-center gap-1">
            <Icon size={20} className={active ? "text-accent" : "text-ink-mute/60"} />
            <span className={`text-[10px] ${active ? "font-extrabold text-ink" : "font-semibold text-ink-mute"}`}>
              {label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
