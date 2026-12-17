"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Player = {
  id: string;
  username: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  bio: string | null;
  epic_username: string | null;
  role: string | null;
  earnings: number | null;
  pr: number | null;
};

type TournamentResult = {
  id: string;
  tournament_id: string;
  team_name: string;
  placement: number;
  wins: number;
  eliminations: number;
  matches_played: number;
  points: number;
  earnings: number;
  tournament: {
    name: string;
    tournament_date: string;
    pr_tier: string | null;
  } | null;
};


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

  const normalizedRole = (role || "Member").trim().toLowerCase();
  const matchingRole = Object.keys(styles).find(
    (name) => name.toLowerCase() === normalizedRole
  );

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
    ...(styles[matchingRole || "Member"] || styles.Member),
  };
}

export default function PlayerProfileClient({
  playerId,
}: {
  playerId: string;
}) {
  const [player, setPlayer] = useState<Player | null>(null);
  const [results, setResults] = useState<TournamentResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      const supabase = createClient();

      const { data: playerData, error: playerError } = await supabase
        .from("profiles")
        .select(
          "id, username, avatar_url, banner_url, bio, epic_username, role, earnings, pr"
        )
        .eq("id", playerId)
        .single();

      if (cancelled) return;

      if (playerError || !playerData) {
        setError("Player profile could not be found.");
        setLoading(false);
        return;
      }

      setPlayer(playerData);

      const { data: resultData, error: resultError } = await supabase
        .from("tournament_leaderboard_players")
        .select(`
          id,
          leaderboard:tournament_leaderboards (
            id,
            tournament_id,
            team_name,
            placement,
            wins,
            eliminations,
            matches_played,
            points,
            tournament:tournaments (
              name,
              tournament_date,
              pr_tier
            )
          )
        `)
        .eq("player_id", playerId);

      if (cancelled) return;

      if (resultError) {
        setError(resultError.message);
        setLoading(false);
        return;
      }

      const formattedResults = (resultData || [])
        .map((entry: any) => {
          const leaderboard = Array.isArray(entry.leaderboard)
            ? entry.leaderboard[0]
            : entry.leaderboard;

          if (!leaderboard) return null;

          const tournament = Array.isArray(leaderboard.tournament)
            ? leaderboard.tournament[0]
            : leaderboard.tournament;

          return {
            id: leaderboard.id,
            tournament_id: leaderboard.tournament_id,
            team_name: leaderboard.team_name,
            placement: leaderboard.placement,
            wins: leaderboard.wins,
            eliminations: leaderboard.eliminations,
            matches_played: leaderboard.matches_played,
            points: leaderboard.points,
            earnings: 0,
            tournament,
          };
        })
        .filter(Boolean) as TournamentResult[];

      const tournamentIds = [
        ...new Set(formattedResults.map((result) => result.tournament_id)),
      ];

      if (tournamentIds.length > 0) {
        const { data: payoutData, error: payoutError } = await supabase
          .from("tournament_payouts")
          .select("tournament_id, placement, payout_per_team")
          .in("tournament_id", tournamentIds);

        if (cancelled) return;

        if (payoutError) {
          setError(
            "Tournament history loaded, but payout information could not be loaded: " +
              payoutError.message
          );
        } else {
          formattedResults.forEach((result) => {
            const payout = (payoutData || []).find(
              (item) =>
                item.tournament_id === result.tournament_id &&
                item.placement === result.placement
            );

            result.earnings = Number(payout?.payout_per_team || 0);
          });
        }
      }

      formattedResults.sort((a, b) => {
        const dateA = a.tournament?.tournament_date || "";
        const dateB = b.tournament?.tournament_date || "";
        return dateB.localeCompare(dateA);
      });

      setResults(formattedResults);
      setLoading(false);
    }

    loadProfile();

    return () => {
      cancelled = true;
    };
  }, [playerId]);

  if (loading) {
    return <main style={styles.page}>Loading player profile...</main>;
  }

  if (!player) {
    return (
      <main style={styles.page}>
        <h1>Player Not Found</h1>
        <p>{error}</p>
        <Link href="/players" style={styles.backLink}>
          Back to Players
        </Link>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <div style={styles.container}>
        <Link href="/players" style={styles.backLink}>
          ← Back to Players
        </Link>

        <section style={styles.profileCard}>
          <div
            style={{
              ...styles.banner,
              backgroundImage: player.banner_url
                ? `url(${player.banner_url})`
                : undefined,
            }}
          />

          <div style={styles.profileContent}>
            {player.avatar_url ? (
              <img
                src={player.avatar_url}
                alt=""
                style={styles.avatar}
              />
            ) : (
              <div style={styles.avatarPlaceholder}>
                {(player.username || "?").charAt(0).toUpperCase()}
              </div>
            )}

            <div style={styles.playerInfo}>
              <p style={styles.eyebrow}>MTDP PLAYER PROFILE</p>

              <h1 style={styles.username}>
                {player.username || "Unknown Player"}
              </h1>

              <span style={getRoleBadgeStyle(player.role || "Member")}>
                {player.role || "Member"}
              </span>

              {player.epic_username && (
                <p style={styles.epic}>
                  Epic: {player.epic_username}
                </p>
              )}
            </div>

            {player.bio && (
              <p style={styles.bio}>{player.bio}</p>
            )}
          </div>
        </section>

        <section style={styles.statsGrid}>
          <div style={styles.statCard}>
            <p style={styles.statLabel}>TOTAL EARNINGS</p>
            <h2>${Number(player.earnings || 0).toFixed(2)}</h2>
          </div>

          <div style={styles.statCard}>
            <p style={styles.statLabel}>TOTAL PR</p>
            <h2>{Number(player.pr || 0).toLocaleString()}</h2>
          </div>

          <div style={styles.statCard}>
            <p style={styles.statLabel}>EVENTS PLAYED</p>
            <h2>{results.length}</h2>
          </div>
        </section>

        <section style={styles.historySection}>
          <p style={styles.eyebrow}>COMPETITIVE RECORD</p>
          <h2 style={styles.sectionTitle}>Tournament History</h2>

          {error && <p style={styles.error}>{error}</p>}

          {results.length === 0 ? (
            <p style={styles.empty}>
              No tournament results recorded yet.
            </p>
          ) : (
            <div style={styles.resultsList}>
              {results.map((result) => (
                <div key={result.id} style={styles.resultCard}>
                  <div style={styles.resultTop}>
                    <div>
                      <h3 style={styles.eventName}>
                        {result.tournament?.name || "Tournament"}
                      </h3>

                      <p style={styles.teamName}>
                        Team: {result.team_name}
                      </p>

                      <p style={styles.date}>
                        {result.tournament?.tournament_date
                          ? new Date(
                              `${result.tournament.tournament_date}T12:00:00`
                            ).toLocaleDateString()
                          : "Date unavailable"}
                      </p>
                    </div>

                    <div style={styles.placement}>
                      #{result.placement}
                    </div>
                  </div>

                  <div style={styles.resultStats}>
                    <div style={styles.resultStatItem}>
                      <span style={styles.resultStatLabel}>POINTS</span>
                      <strong style={styles.resultStatValue}>
                        {result.points}
                      </strong>
                    </div>

                    <div style={styles.resultStatItem}>
                      <span style={styles.resultStatLabel}>WINS</span>
                      <strong style={styles.resultStatValue}>
                        {result.wins}
                      </strong>
                    </div>

                    <div style={styles.resultStatItem}>
                      <span style={styles.resultStatLabel}>
                        ELIMINATIONS
                      </span>
                      <strong style={styles.resultStatValue}>
                        {result.eliminations}
                      </strong>
                    </div>

                    <div style={styles.resultStatItem}>
                      <span style={styles.resultStatLabel}>MATCHES</span>
                      <strong style={styles.resultStatValue}>
                        {result.matches_played}
                      </strong>
                    </div>

                    <div style={styles.resultStatItem}>
                      <span style={styles.resultStatLabel}>EARNINGS</span>
                      <strong style={styles.resultEarnings}>
                        ${Number(result.earnings || 0).toFixed(2)}
                      </strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#080808",
    color: "white",
    padding: "35px 5%",
  },

  container: {
    maxWidth: 1100,
    margin: "0 auto",
  },

  backLink: {
    display: "inline-block",
    color: "#ff4655",
    textDecoration: "none",
    marginBottom: 20,
  },

  profileCard: {
    background: "#121212",
    border: "1px solid #292929",
    borderRadius: 12,
    overflow: "hidden",
    marginBottom: 20,
  },

  banner: {
    height: 300,
    background: "linear-gradient(120deg, #300b10, #151515, #080808)",
    backgroundSize: "cover",
    backgroundPosition: "center",
  },

  profileContent: {
    padding: "0 25px 25px",
    position: "relative",
  },

  avatar: {
    width: 105,
    height: 105,
    borderRadius: "50%",
    objectFit: "cover",
    border: "5px solid #121212",
    marginTop: -55,
    background: "#222",
  },

  avatarPlaceholder: {
    width: 105,
    height: 105,
    borderRadius: "50%",
    border: "5px solid #121212",
    marginTop: -55,
    background: "#292929",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 35,
    fontWeight: 900,
  },

  playerInfo: {
    marginTop: 10,
  },

  eyebrow: {
    color: "#ff4655",
    fontSize: 11,
    fontWeight: "bold",
    letterSpacing: 3,
  },

  username: {
    fontSize: 32,
    fontWeight: 900,
    margin: "8px 0",
  },


  epic: {
    color: "#888",
    fontSize: 13,
  },

  bio: {
    color: "#aaa",
    marginTop: 18,
    lineHeight: 1.6,
  },

  statsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
    gap: 12,
    marginBottom: 25,
  },

  statCard: {
    background: "#141414",
    border: "1px solid #292929",
    borderRadius: 10,
    padding: 20,
  },

  statLabel: {
    color: "#888",
    fontSize: 11,
    letterSpacing: 1,
  },

  historySection: {
    background: "#111",
    border: "1px solid #292929",
    borderRadius: 10,
    padding: 22,
  },

  sectionTitle: {
    fontSize: 25,
    marginTop: 8,
    marginBottom: 20,
  },

  resultsList: {
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },

  resultCard: {
    background: "#191919",
    border: "1px solid #303030",
    borderRadius: 9,
    padding: 18,
  },

  resultTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 15,
  },

  eventName: {
    fontSize: 17,
    margin: "0 0 6px",
  },

  teamName: {
    color: "#aaa",
    fontSize: 13,
    margin: "4px 0",
  },

  date: {
    color: "#777",
    fontSize: 12,
    margin: "4px 0",
  },

  placement: {
    color: "#ff4655",
    fontSize: 24,
    fontWeight: 900,
  },

  resultStats: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(90px, 1fr))",
    gap: 15,
    borderTop: "1px solid #333",
    marginTop: 17,
    paddingTop: 15,
  },

  resultStatItem: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },

  resultStatLabel: {
    color: "#888",
    fontSize: 11,
    letterSpacing: 1,
  },

  resultStatValue: {
    fontSize: 18,
    fontWeight: 800,
    color: "#fff",
  },

  resultEarnings: {
    fontSize: 18,
    fontWeight: 800,
    color: "#ff4655",
  },

  empty: {
    color: "#888",
    padding: 15,
  },

  error: {
    color: "#ff4655",
  },
};