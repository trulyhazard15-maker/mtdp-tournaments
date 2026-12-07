"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Player = {
  id: string;
  username: string | null;
  avatar_url: string | null;
  role: string | null;
  earnings: number | null;
  pr: number | null;
  epic_username: string | null;
};

const roleOrder = [
  "Champ",
  "Pro",
  "Celestial",
  "Booster",
  "Ascendant",
  "Member",
];

export default function PlayersPage() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"earnings" | "pr">("earnings");

  useEffect(() => {
    async function loadPlayers() {
      const supabase = createClient();

      const { data, error } = await supabase
        .from("profiles")
        .select(
          "id, username, avatar_url, role, earnings, pr, epic_username"
        );

      if (error) {
        setError(error.message);
      } else {
        setPlayers(data || []);
      }

      setLoading(false);
    }

    loadPlayers();
  }, []);

  const sortedPlayers = [...players].sort((a, b) => {
    const earningsDifference =
      Number(b.earnings || 0) - Number(a.earnings || 0);

    const prDifference =
      Number(b.pr || 0) - Number(a.pr || 0);

    if (sortBy === "earnings") {
      if (earningsDifference !== 0) return earningsDifference;
      if (prDifference !== 0) return prDifference;
    } else {
      if (prDifference !== 0) return prDifference;
      if (earningsDifference !== 0) return earningsDifference;
    }

    const roleDifference =
      roleOrder.indexOf(a.role || "Member") -
      roleOrder.indexOf(b.role || "Member");

    if (roleDifference !== 0) return roleDifference;

    return (a.username || "").localeCompare(b.username || "");
  });

  const filteredPlayers = sortedPlayers.filter((player) =>
    `${player.username || ""} ${player.epic_username || ""}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <main style={styles.page}>
      <div style={styles.container}>
        <p style={styles.eyebrow}>MTDP COMPETITIVE</p>

        <h1 style={styles.title}>PLAYERS</h1>

        <p style={styles.subtitle}>
          The players competing in the Money To Da Poor tournament series.
        </p>

        <div style={styles.controls}>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search players..."
            style={styles.input}
          />

          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as "earnings" | "pr")
            }
            style={styles.select}
          >
            <option value="earnings">Rank by Earnings</option>
            <option value="pr">Rank by PR</option>
          </select>
        </div>

        {loading && (
          <p style={styles.message}>Loading players...</p>
        )}

        {error && (
          <p style={styles.error}>{error}</p>
        )}

        {!loading && !error && (
          <>
            <div style={styles.count}>
              {filteredPlayers.length} PLAYERS
            </div>

            <div style={styles.list}>
              {filteredPlayers.map((player, index) => (
                <Link
                  key={player.id}
                  href={`/players/${player.id}`}
                  style={styles.playerCard}
                >
                  <div style={styles.rank}>
                    #{index + 1}
                  </div>

                  <div style={styles.identity}>
                    {player.avatar_url ? (
                      <img
                        src={player.avatar_url}
                        alt=""
                        style={styles.avatar}
                      />
                    ) : (
                      <div style={styles.avatarPlaceholder}>
                        {(player.username || "?")
                          .charAt(0)
                          .toUpperCase()}
                      </div>
                    )}

                    <div>
                      <div style={styles.username}>
                        {player.username || "Unknown Player"}
                      </div>

                      <div style={styles.role}>
                        {player.role || "Member"}
                      </div>

                      {player.epic_username && (
                        <div style={styles.epic}>
                          {player.epic_username}
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={styles.stat}>
                    <span style={styles.statLabel}>EARNINGS</span>
                    <strong>
                      ${Number(player.earnings || 0).toFixed(2)}
                    </strong>
                  </div>

                  <div style={styles.stat}>
                    <span style={styles.statLabel}>PR</span>
                    <strong>
                      {Number(player.pr || 0).toLocaleString()}
                    </strong>
                  </div>
                </Link>
              ))}

              {filteredPlayers.length === 0 && (
                <p style={styles.message}>
                  No players found.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#080808",
    color: "white",
    padding: "45px 5%",
  },
  container: {
    maxWidth: 1150,
    margin: "0 auto",
  },
  eyebrow: {
    color: "#ff4655",
    fontSize: 12,
    fontWeight: "bold",
    letterSpacing: 3,
  },
  title: {
    fontSize: 38,
    margin: "10px 0",
    fontWeight: 900,
  },
  subtitle: {
    color: "#888",
    marginBottom: 30,
  },
  controls: {
    display: "flex",
    gap: 12,
    flexWrap: "wrap",
    marginBottom: 25,
  },
  input: {
    flex: 1,
    minWidth: 200,
    background: "#141414",
    border: "1px solid #333",
    borderRadius: 7,
    padding: 13,
    color: "white",
  },
  select: {
    background: "#141414",
    border: "1px solid #333",
    borderRadius: 7,
    padding: 13,
    color: "white",
  },
  count: {
    color: "#888",
    fontSize: 11,
    letterSpacing: 2,
    marginBottom: 12,
  },
  list: {
    display: "flex",
    flexDirection: "column",
    gap: 9,
  },
  playerCard: {
    display: "flex",
    alignItems: "center",
    gap: 18,
    padding: 16,
    background: "#121212",
    border: "1px solid #292929",
    borderRadius: 9,
    color: "white",
    textDecoration: "none",
    flexWrap: "wrap",
  },
  rank: {
    color: "#ff4655",
    fontSize: 18,
    fontWeight: 900,
    minWidth: 38,
  },
  identity: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    flex: 1,
    minWidth: 180,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: "50%",
    objectFit: "cover",
  },
  avatarPlaceholder: {
    width: 46,
    height: 46,
    borderRadius: "50%",
    background: "#292929",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: "bold",
    fontSize: 18,
  },
  username: {
    fontWeight: 800,
    fontSize: 15,
  },
  role: {
    color: "#ff4655",
    fontSize: 11,
    marginTop: 3,
  },
  epic: {
    color: "#777",
    fontSize: 11,
    marginTop: 3,
  },
  stat: {
    display: "flex",
    flexDirection: "column",
    gap: 5,
    minWidth: 85,
  },
  statLabel: {
    color: "#777",
    fontSize: 10,
    letterSpacing: 1,
  },
  message: {
    color: "#888",
    padding: 20,
  },
  error: {
    color: "#ff4655",
    padding: 20,
  },
};