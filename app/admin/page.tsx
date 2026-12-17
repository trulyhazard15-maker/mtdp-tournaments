"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Player = {
  id: string;
  username: string;
  role: string;
  earnings: number;
  pr: number;
  epic_username: string | null;
  is_admin: boolean;
};

const roles = [
  "Champ",
  "Pro",
  "Prestige",
  "Vanguard",
  "Celestial",
  "Booster",
  "Ascendant",
  "Aspirant",
  "Member",
];

const adminSections = [
  {
    title: "Tournament Management",
    description: "Create, edit, organize, and delete tournaments.",
    href: "/admin/tournaments",
    label: "MANAGE TOURNAMENTS",
  },
  {
    title: "Registration Review",
    description: "Review applications and accept or reject players.",
    href: "/admin/registrations",
    label: "REVIEW APPLICATIONS",
  },
  {
    title: "Leaderboard Manager",
    description: "Enter placements, manage results, and award PR.",
    href: "/admin/leaderboards",
    label: "MANAGE LEADERBOARDS",
  },
  {
    title: "Tournament Schedule",
    description: "View the public MTDP tournament calendar.",
    href: "/schedule",
    label: "VIEW SCHEDULE",
  },
  {
    title: "Tournament Listings",
    description: "View the tournaments available to players.",
    href: "/tournaments",
    label: "VIEW TOURNAMENTS",
  },
];


function getRoleBadgeStyle(role: string): React.CSSProperties {
  const styles: Record<string, React.CSSProperties> = {
    Champ: {
      background: "linear-gradient(110deg, #8f6b16, #f5d77b, #9b741e)",
      color: "#fff8dc",
      border: "1px solid #e7c45c",
      boxShadow: "0 0 14px rgba(231, 196, 92, 0.22)",
    },
    Pro: {
      background: "linear-gradient(110deg, #b9d9ed, #f7fbff, #8ebbd8)",
      color: "#17364b",
      border: "1px solid #d9efff",
    },
    Prestige: {
      background: "linear-gradient(110deg, #a832e8, #7d24c9, #4c168d)",
      color: "#fff",
      border: "1px solid #d58aff",
      boxShadow: "0 0 14px rgba(168, 50, 232, 0.28)",
    },
    Vanguard: {
      background: "linear-gradient(110deg, #00d69a, #00a878, #006e59)",
      color: "#fff",
      border: "1px solid #38efbd",
      boxShadow: "0 0 14px rgba(0, 214, 154, 0.22)",
    },
    Celestial: {
      background: "linear-gradient(110deg, #f7b8df, #e85bb9, #a82d91)",
      color: "#fff",
      border: "1px solid #ffc9ec",
    },
    Booster: {
      background: "linear-gradient(110deg, #ff4fb8, #d91b86, #8f145f)",
      color: "#fff",
      border: "1px solid #ff8bd1",
    },
    Ascendant: {
      background: "linear-gradient(110deg, #1b1b1b, #65151d, #26090d)",
      color: "#fff",
      border: "1px solid #9d2935",
    },
    Aspirant: {
      background: "linear-gradient(110deg, #d9dfe8, #9da8b8, #626d7e)",
      color: "#fff",
      border: "1px solid #e6edf5",
      boxShadow: "0 0 12px rgba(190, 202, 218, 0.18)",
    },
    Member: {
      background: "linear-gradient(110deg, #3159d8, #203b9a, #152866)",
      color: "#fff",
      border: "1px solid #6386ff",
    },
  };

  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "7px 13px",
    borderRadius: 6,
    fontSize: 12,
    fontWeight: 800,
    letterSpacing: 1,
    textTransform: "uppercase",
    ...styles[role || "Member"] || styles.Member,
  };
}

export default function AdminPage() {
  const [supabase] = useState(() => createClient());
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function loadDashboard() {
      const { data: authData } = await supabase.auth.getUser();

      if (!authData.user) {
        setLoading(false);
        return;
      }

      const { data: adminData, error: adminError } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", authData.user.id)
        .single();

      if (adminError || !adminData?.is_admin) {
        setLoading(false);
        return;
      }

      setIsAdmin(true);

      const { data, error } = await supabase
        .from("profiles")
        .select("id, username, role, earnings, pr, epic_username, is_admin")
        .order("username");

      if (error) {
        setMessage(error.message);
      } else {
        setPlayers(data || []);
      }

      setLoading(false);
    }

    loadDashboard();
  }, [supabase]);

  async function updatePlayer(
    id: string,
    changes: Partial<Pick<Player, "role" | "earnings" | "pr">>
  ) {
    setMessage("");

    const { error } = await supabase
      .from("profiles")
      .update(changes)
      .eq("id", id);

    if (error) {
      setMessage(error.message);
      return;
    }

    setPlayers((current) =>
      current.map((player) =>
        player.id === id ? { ...player, ...changes } : player
      )
    );

    setMessage("Player updated successfully.");
  }

  const filteredPlayers = players.filter((player) =>
    `${player.username} ${player.epic_username || ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  if (loading) {
    return <main style={pageStyle}>Loading admin dashboard...</main>;
  }

  if (!isAdmin) {
    return (
      <main style={pageStyle}>
        <h1>Access Denied</h1>
        <p>You do not have permission to access the MTDP Admin Dashboard.</p>
        <Link href="/account" style={linkStyle}>
          Return to Account
        </Link>
      </main>
    );
  }

  return (
    <main style={pageStyle}>
      <div style={{ maxWidth: 1200, margin: "0 auto" }}>
        <p style={eyebrowStyle}>MTDP MANAGEMENT</p>

        <h1 style={titleStyle}>Admin Control Center</h1>

        <p style={subtitleStyle}>
          Manage tournaments, registrations, leaderboards, and players.
        </p>

        <section style={statsGrid}>
          <div style={statCard}>
            <p style={muted}>TOTAL PLAYERS</p>
            <h2>{players.length}</h2>
          </div>

          <div style={statCard}>
            <p style={muted}>ADMINISTRATORS</p>
            <h2>{players.filter((p) => p.is_admin).length}</h2>
          </div>

          <div style={statCard}>
            <p style={muted}>TOTAL EARNINGS</p>
            <h2>
              $
              {players
                .reduce((sum, p) => sum + Number(p.earnings || 0), 0)
                .toFixed(2)}
            </h2>
          </div>
        </section>

        <section style={sectionStyle}>
          <div style={sectionHeading}>
            <div>
              <p style={eyebrowStyle}>ADMIN TOOLS</p>
              <h2 style={sectionTitle}>Management Center</h2>
            </div>
          </div>

          <div style={toolsGrid}>
            {adminSections.map((section) => (
              <Link
                key={section.href}
                href={section.href}
                style={toolCard}
              >
                <h3 style={toolTitle}>{section.title}</h3>

                <p style={toolDescription}>
                  {section.description}
                </p>

                <span style={toolLink}>{section.label} →</span>
              </Link>
            ))}
          </div>
        </section>

        <section style={sectionStyle}>
          <p style={eyebrowStyle}>PLAYER DATABASE</p>
          <h2 style={sectionTitle}>Player Management</h2>

          <p style={subtitleStyle}>
            Manage player roles, earnings, and Fortnite PR.
          </p>

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Discord or Epic username..."
            style={inputStyle}
          />

          {message && (
            <p style={{ color: "#ff4655", marginTop: 12 }}>{message}</p>
          )}

          <div style={{ overflowX: "auto", marginTop: 22 }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                minWidth: 850,
                textAlign: "left",
              }}
            >
              <thead>
                <tr style={{ color: "#999", borderBottom: "1px solid #333" }}>
                  <th style={cellStyle}>PLAYER</th>
                  <th style={cellStyle}>ROLE</th>
                  <th style={cellStyle}>EARNINGS ($)</th>
                  <th style={cellStyle}>FORTNITE PR</th>
                  <th style={cellStyle}>STATUS</th>
                </tr>
              </thead>

              <tbody>
                {filteredPlayers.map((player) => (
                  <tr
                    key={player.id}
                    style={{ borderBottom: "1px solid #292929" }}
                  >
                    <td style={cellStyle}>
                      <strong>{player.username}</strong>
                      <p style={{ color: "#777", fontSize: 12, margin: 0 }}>
                        {player.epic_username || "No Epic username"}
                      </p>
                    </td>

                    <td style={cellStyle}>
                      <select
                        value={player.role}
                        onChange={(e) =>
                          updatePlayer(player.id, {
                            role: e.target.value,
                          })
                        }
                        style={{ ...inputStyle, ...getRoleBadgeStyle(player.role || "Member"), minWidth: 135 }}
                      >
                        {roles.map((role) => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td style={cellStyle}>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        defaultValue={player.earnings}
                        onBlur={(e) => {
                          const value = Number(e.target.value);
                          if (
                            Number.isFinite(value) &&
                            value >= 0 &&
                            value !== Number(player.earnings)
                          ) {
                            updatePlayer(player.id, { earnings: value });
                          }
                        }}
                        style={{ ...inputStyle, width: 110 }}
                      />
                    </td>

                    <td style={cellStyle}>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        defaultValue={player.pr}
                        onBlur={(e) => {
                          const value = Number(e.target.value);
                          if (
                            Number.isInteger(value) &&
                            value >= 0 &&
                            value !== Number(player.pr)
                          ) {
                            updatePlayer(player.id, { pr: value });
                          }
                        }}
                        style={{ ...inputStyle, width: 110 }}
                      />
                    </td>

                    <td style={cellStyle}>
                      {player.is_admin ? "Admin" : "Player"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {filteredPlayers.length === 0 && (
              <p style={{ color: "#888" }}>No players found.</p>
            )}
          </div>
        </section>

        <Link href="/account" style={linkStyle}>
          Back to Account
        </Link>
      </div>
    </main>
  );
}

const pageStyle: React.CSSProperties = {
  minHeight: "100vh",
  background: "#080808",
  color: "white",
  padding: "40px 5%",
};

const eyebrowStyle: React.CSSProperties = {
  color: "#ff4655",
  letterSpacing: 3,
  fontWeight: "bold",
  fontSize: 12,
};

const titleStyle: React.CSSProperties = {
  fontSize: 36,
  marginBottom: 8,
};

const subtitleStyle: React.CSSProperties = {
  color: "#888",
  marginTop: 8,
};

const statsGrid: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
  gap: 15,
  margin: "30px 0",
};

const statCard: React.CSSProperties = {
  background: "#151515",
  border: "1px solid #292929",
  borderRadius: 10,
  padding: 22,
};

const sectionStyle: React.CSSProperties = {
  background: "#111",
  border: "1px solid #292929",
  borderRadius: 10,
  padding: 22,
  marginBottom: 25,
};

const sectionHeading: React.CSSProperties = {
  marginBottom: 20,
};

const sectionTitle: React.CSSProperties = {
  fontSize: 24,
  marginTop: 8,
  marginBottom: 12,
};

const toolsGrid: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
  gap: 15,
};

const toolCard: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  justifyContent: "space-between",
  minHeight: 155,
  padding: 20,
  background: "#191919",
  border: "1px solid #383838",
  borderRadius: 9,
  textDecoration: "none",
  color: "white",
  transition: "border-color 0.2s",
};

const toolTitle: React.CSSProperties = {
  fontSize: 18,
  marginBottom: 10,
};

const toolDescription: React.CSSProperties = {
  color: "#999",
  fontSize: 13,
  lineHeight: 1.6,
  marginBottom: 18,
};

const toolLink: React.CSSProperties = {
  color: "#ff4655",
  fontSize: 11,
  fontWeight: "bold",
  letterSpacing: 1,
};

const muted: React.CSSProperties = {
  color: "#888",
  fontSize: 12,
  letterSpacing: 1,
};

const inputStyle: React.CSSProperties = {
  background: "#0b0b0b",
  color: "white",
  border: "1px solid #333",
  borderRadius: 6,
  padding: 10,
};

const cellStyle: React.CSSProperties = {
  padding: "14px 10px",
};

const linkStyle: React.CSSProperties = {
  color: "#ff4655",
  textDecoration: "none",
};