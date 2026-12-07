"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

function SidebarContent() {
  const pathname = usePathname();
  const supabase = createClient();

  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    async function checkAdmin() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setIsAdmin(false);
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", user.id)
        .single();

      setIsAdmin(Boolean(profile?.is_admin));
    }

    checkAdmin();
  }, []);

  const links = [
    { name: "Home", href: "/" },
    { name: "Schedule", href: "/schedule" },
    { name: "Players", href: "/players" },
    { name: "Register", href: "/tournaments" },
    { name: "Account", href: "/account" },
  ];

  return (
    <aside className="sidebar">
      <div className="logo">
        <h2>MONEY TO DA POOR</h2>
        <p>TOURNAMENT SERIES</p>
      </div>

      <nav>
        {links.map((link) => {
          const active =
            pathname === link.href ||
            (link.href === "/players" &&
              pathname.startsWith("/players/"));

          return (
            <Link
              key={link.href}
              href={link.href}
              className={active ? "selected" : ""}
            >
              {link.name}
            </Link>
          );
        })}

        {isAdmin && (
          <Link
            href="/admin"
            className={pathname.startsWith("/admin") ? "selected" : ""}
          >
            Admin Panel
          </Link>
        )}
      </nav>

      <div className="sidebar-footer">
        BETA · 2026
      </div>
    </aside>
  );
}

export default function Sidebar() {
  return (
    <Suspense fallback={<aside className="sidebar" />}>
      <SidebarContent />
    </Suspense>
  );
}