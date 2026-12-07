"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import TournamentChat from "@/app/components/tournament-chat";

type Tournament = {
  id: string;
  name: string;
  description: string | null;
  format: string;
  map_code: string | null;
  tournament_date: string | null;
  start_time: string | null;
  prize_pool: number;
  rules: string[] | null;
  status: string;
  registration_open: boolean;
};

type Payout = {
  id: string;
  placement: number;
  payout_per_team: number;
};

type LeaderboardEntry = {
  id: string;
  team_name: string;
  player_names: string[];
  placement: number;
  wins: number;
  eliminations: number;
  matches_played: number;
  points: number;
};

type TournamentTeamPlayer = {
  registration_id: string;
  team_name: string | null;
  captain_id: string;
  player_id: string;
  username: string;
  avatar_url: string | null;
  role: string | null;
};

type Tab = "overview" | "teams" | "prizes" | "leaderboard" | "chat";

export default function TournamentDetailPage() {
  const supabase = createClient();
  const params = useParams();
  const tournamentId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [teams, setTeams] = useState<TournamentTeamPlayer[]>([]);
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [canAccessChat, setCanAccessChat] = useState(false);
  const [chatAccessLoading, setChatAccessLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    loadTournament();
  }, [tournamentId]);

  async function loadTournament() {
    setLoading(true);
    setMessage("");

    const { data, error } = await supabase
      .from("tournaments")
      .select("*")
      .eq("id", tournamentId)
      .single();

    if (error || !data) {
      setMessage("Tournament could not be found.");
      setLoading(false);
      return;
    }

    setTournament(data as Tournament);

    // Only accepted participants and admins can see this tournament's chat.
    setChatAccessLoading(true);
    const { data: userData } = await supabase.auth.getUser();

    if (userData.user) {
      const { data: chatAccess, error: chatAccessError } = await supabase.rpc(
        "can_access_tournament_chat",
        {
          p_tournament_id: tournamentId,
          p_user_id: userData.user.id,
        }
      );

      const hasTournamentAccess = !chatAccessError && chatAccess === true;
      setCanAccessChat(hasTournamentAccess);

      // The same server-side access check protects the accepted team list.
      if (hasTournamentAccess) {
        const { data: teamData, error: teamError } = await supabase.rpc(
          "get_tournament_teams",
          { p_tournament_id: tournamentId }
        );

        if (teamError) {
          setMessage("Team list could not be loaded: " + teamError.message);
        } else {
          setTeams((teamData || []) as TournamentTeamPlayer[]);
        }
      } else {
        setTeams([]);
      }
    } else {
      setCanAccessChat(false);
      setTeams([]);
    }

    setChatAccessLoading(false);

    const { data: payoutData, error: payoutError } = await supabase
      .from("tournament_payouts")
      .select("*")
      .eq("tournament_id", tournamentId)
      .order("placement", { ascending: true });

    if (payoutError) {
      setMessage(payoutError.message);
    } else {
      setPayouts((payoutData || []) as Payout[]);
    }

    const { data: leaderboardData, error: leaderboardError } =
      await supabase
        .from("tournament_leaderboards")
        .select("*")
        .eq("tournament_id", tournamentId)
        .order("placement", { ascending: true });

    if (leaderboardError) {
      setMessage(leaderboardError.message);
    } else {
      setLeaderboard((leaderboardData || []) as LeaderboardEntry[]);
    }

    setLoading(false);
  }

  function formatDate(date: string | null) {
    if (!date) return "Date not announced";

    return new Date(`${date}T12:00:00`).toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  }

  function formatTime(time: string | null) {
    if (!time) return "Time not announced";

    const [hours, minutes] = time.split(":");
    const date = new Date();
    date.setHours(Number(hours), Number(minutes), 0, 0);

    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  if (loading) {
    return (
      <main style={styles.page}>
        <p>Loading tournament...</p>
      </main>
    );
  }

  if (!tournament) {
    return (
      <main style={styles.page}>
        <h1>Tournament Not Found</h1>
        <p>{message}</p>
        <a href="/tournaments" style={styles.backLink}>
          Back to tournaments
        </a>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <a href="/tournaments" style={styles.backLink}>
          Back to tournaments
        </a>

        <span style={styles.status}>
          {tournament.status.toUpperCase()}
        </span>
      </header>

      <section style={styles.hero}>
        <p style={styles.eyebrow}>MTDP COMPETITIVE SERIES</p>

        <h1 style={styles.title}>{tournament.name}</h1>

        <p style={styles.subtitle}>
          {tournament.format} Competition
        </p>

        <div style={styles.infoGrid}>
          <div style={styles.infoCard}>
            <span style={styles.infoLabel}>DATE</span>
            <strong>{formatDate(tournament.tournament_date)}</strong>
          </div>

          <div style={styles.infoCard}>
            <span style={styles.infoLabel}>START TIME</span>
            <strong>{formatTime(tournament.start_time)}</strong>
          </div>

          <div style={styles.infoCard}>
            <span style={styles.infoLabel}>PRIZE POOL</span>
            <strong>${Number(tournament.prize_pool).toFixed(2)}</strong>
          </div>

          <div style={styles.infoCard}>
            <span style={styles.infoLabel}>FORMAT</span>
            <strong>{tournament.format}</strong>
          </div>
        </div>
      </section>

      <nav style={styles.tabs}>
        <button
          style={activeTab === "overview" ? styles.activeTab : styles.tab}
          onClick={() => setActiveTab("overview")}
        >
          Overview
        </button>

        {!chatAccessLoading && canAccessChat && (
          <button
            style={activeTab === "teams" ? styles.activeTab : styles.tab}
            onClick={() => setActiveTab("teams")}
          >
            Teams
          </button>
        )}

        <button
          style={activeTab === "prizes" ? styles.activeTab : styles.tab}
          onClick={() => setActiveTab("prizes")}
        >
          Prize Pool
        </button>

        <button
          style={activeTab === "leaderboard" ? styles.activeTab : styles.tab}
          onClick={() => setActiveTab("leaderboard")}
        >
          Leaderboard
        </button>

        {!chatAccessLoading && canAccessChat && (
          <button
            style={activeTab === "chat" ? styles.activeTab : styles.tab}
            onClick={() => setActiveTab("chat")}
          >
            Chat
          </button>
        )}
      </nav>

      {message && <p style={styles.message}>{message}</p>}

      {activeTab === "overview" && (
        <section style={styles.contentCard}>
          <h2 style={styles.sectionTitle}>Tournament Overview</h2>

          <p style={styles.description}>
            {tournament.description ||
              "No tournament description has been added yet."}
          </p>

          <div style={styles.detailBlock}>
            <h3>Map Code</h3>
            <p>{tournament.map_code || "To be announced"}</p>
          </div>

          <div style={styles.detailBlock}>
            <h3>Tournament Rules</h3>

            {tournament.rules && tournament.rules.length > 0 ? (
              <ul style={styles.rulesList}>
                {tournament.rules.map((rule, index) => (
                  <li key={index}>{rule}</li>
                ))}
              </ul>
            ) : (
              <p>No rules have been added yet.</p>
            )}
          </div>

          {tournament.registration_open && (
            <a href="/tournaments" style={styles.registerButton}>
              Register for Tournament
            </a>
          )}
        </section>
      )}

      {activeTab === "teams" && canAccessChat && (
        <section style={styles.contentCard}>
          <h2 style={styles.sectionTitle}>Accepted Teams</h2>
          <p style={styles.description}>
            All teams approved for this tournament. Select a player to view their profile.
          </p>

          {teams.length === 0 ? (
            <div style={styles.emptyLeaderboard}>
              <h3>No Accepted Teams Yet</h3>
              <p>Accepted teams will appear here once MTDP staff approves them.</p>
            </div>
          ) : (
            <div style={styles.acceptedTeamsList}>
              {Array.from(new Set(teams.map((player) => player.registration_id))).map(
                (registrationId) => {
                  const teamPlayers = teams.filter(
                    (player) => player.registration_id === registrationId
                  );
                  const teamName = teamPlayers[0]?.team_name?.trim();

                  return (
                    <article key={registrationId} style={styles.acceptedTeamCard}>
                      <h3 style={styles.acceptedTeamName}>
                        {teamName || teamPlayers[0]?.username + "'s Team"}
                      </h3>

                      <div style={styles.acceptedTeamPlayers}>
                        {teamPlayers.map((player) => (
                          <div key={player.player_id} style={styles.acceptedPlayerRow}>
                            <div style={styles.acceptedPlayerIdentity}>
                              {player.avatar_url ? (
                                <img
                                  src={player.avatar_url}
                                  alt=""
                                  style={styles.acceptedPlayerAvatar}
                                />
                              ) : (
                                <div style={styles.acceptedPlayerAvatarPlaceholder}>
                                  {(player.username || "?").charAt(0).toUpperCase()}
                                </div>
                              )}
                              <div>
                                <Link
                                  href={`/players/${player.player_id}`}
                                  style={styles.acceptedPlayerLink}
                                >
                                  {player.username}
                                </Link>
                                <p style={styles.acceptedPlayerRole}>
                                  {player.player_id === player.captain_id
                                    ? "Team Captain"
                                    : player.role || "Player"}
                                </p>
                              </div>
                            </div>
                            {player.player_id === player.captain_id && (
                              <span style={styles.captainTag}>CAPTAIN</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </article>
                  );
                }
              )}
            </div>
          )}
        </section>
      )}

      {activeTab === "prizes" && (
        <section style={styles.contentCard}>
          <h2 style={styles.sectionTitle}>Prize Breakdown</h2>

          <p style={styles.prizeTotal}>
            Total Prize Pool: ${Number(tournament.prize_pool).toFixed(2)}
          </p>

          {payouts.length === 0 ? (
            <p>No prize breakdown has been added yet.</p>
          ) : (
            <div style={styles.payoutList}>
              {payouts.map((payout) => (
                <div key={payout.id} style={styles.payoutRow}>
                  <strong>
                    {payout.placement}
                    {getOrdinal(payout.placement)} Place
                  </strong>
                  <strong>
                    ${Number(payout.payout_per_team).toFixed(2)}
                  </strong>
                </div>
              ))}
            </div>
          )}

          <p style={styles.smallNote}>
            Payout amounts are listed per team.
          </p>
        </section>
      )}

      {activeTab === "leaderboard" && (
        <section style={styles.contentCard}>
          <h2 style={styles.sectionTitle}>Tournament Leaderboard</h2>

          {leaderboard.length === 0 ? (
            <div style={styles.emptyLeaderboard}>
              <h3>Results Pending</h3>
              <p>
                The leaderboard has not been published yet.
                Check back after the tournament.
              </p>
            </div>
          ) : (
            <>
              <p style={styles.description}>
                Official tournament standings and team performance.
              </p>

              <div style={styles.leaderboardList}>
                {leaderboard.map((entry) => (
                  <div key={entry.id} style={styles.leaderboardRow}>
                    <div style={styles.placement}>
                      <span style={styles.placementNumber}>
                        #{entry.placement}
                      </span>
                      <span style={styles.placementLabel}>
                        {getOrdinal(entry.placement)} Place
                      </span>
                    </div>

                    <div style={styles.teamInfo}>
                      <strong style={styles.teamName}>
                        {entry.team_name}
                      </strong>

                      <p style={styles.playerNames}>
                        {entry.player_names?.length
                          ? entry.player_names.join(" · ")
                          : "Players not listed"}
                      </p>
                    </div>

                    <div style={styles.statsGrid}>
                      <div style={styles.statItem}>
                        <strong>{entry.points}</strong>
                        <span>Points</span>
                      </div>

                      <div style={styles.statItem}>
                        <strong>{entry.eliminations}</strong>
                        <span>Elims</span>
                      </div>

                      <div style={styles.statItem}>
                        <strong>{entry.wins}</strong>
                        <span>Wins</span>
                      </div>

                      <div style={styles.statItem}>
                        <strong>{entry.matches_played}</strong>
                        <span>Matches</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <p style={styles.smallNote}>
                Results are entered and managed by MTDP staff.
              </p>
            </>
          )}
        </section>
      )}

      {activeTab === "chat" && canAccessChat && (
        <TournamentChat
          tournamentId={tournament.id}
          tournamentStatus={tournament.status}
        />
      )}
    </main>
  );
}

function getOrdinal(number: number) {
  if (number % 100 >= 11 && number % 100 <= 13) return "th";

  switch (number % 10) {
    case 1:
      return "st";
    case 2:
      return "nd";
    case 3:
      return "rd";
    default:
      return "th";
  }
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#080808",
    color: "#fff",
    padding: "40px",
    fontFamily: "Arial, sans-serif",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "35px",
  },
  backLink: {
    color: "#aaa",
    textDecoration: "none",
  },
  status: {
    color: "#ff4545",
    border: "1px solid #ff4545",
    padding: "8px 14px",
    fontSize: "12px",
    letterSpacing: "1px",
  },
  hero: {
    background: "linear-gradient(120deg, #1b0808, #111, #080808)",
    border: "1px solid #292929",
    padding: "45px",
    borderRadius: "12px",
    marginBottom: "25px",
  },
  eyebrow: {
    color: "#ff4545",
    fontSize: "12px",
    letterSpacing: "3px",
    fontWeight: "bold",
  },
  title: {
    fontSize: "clamp(32px, 5vw, 58px)",
    margin: "15px 0",
    fontWeight: 900,
  },
  subtitle: {
    color: "#aaa",
    fontSize: "17px",
  },
  infoGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
    gap: "12px",
    marginTop: "35px",
  },
  infoCard: {
    background: "#111",
    border: "1px solid #292929",
    borderRadius: "8px",
    padding: "18px",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
  },
  infoLabel: {
    color: "#888",
    fontSize: "11px",
    letterSpacing: "1px",
  },
  tabs: {
    display: "flex",
    gap: "10px",
    borderBottom: "1px solid #292929",
    marginBottom: "25px",
    flexWrap: "wrap",
  },
  tab: {
    background: "transparent",
    color: "#888",
    border: "none",
    padding: "15px 20px",
    cursor: "pointer",
    fontSize: "14px",
  },
  activeTab: {
    background: "transparent",
    color: "#ff4545",
    borderTop: "none",
    borderLeft: "none",
    borderRight: "none",
    padding: "15px 20px",
    cursor: "pointer",
    fontSize: "14px",
    fontWeight: "bold",
  },
  contentCard: {
    background: "#111",
    border: "1px solid #292929",
    borderRadius: "10px",
    padding: "30px",
  },
  sectionTitle: {
    fontSize: "25px",
    marginTop: 0,
    marginBottom: "20px",
  },
  description: {
    color: "#bbb",
    lineHeight: 1.7,
  },
  detailBlock: {
    marginTop: "30px",
    borderTop: "1px solid #292929",
    paddingTop: "20px",
  },
  rulesList: {
    color: "#bbb",
    lineHeight: 2,
    paddingLeft: "20px",
  },
  registerButton: {
    display: "inline-block",
    background: "#d92323",
    color: "#fff",
    textDecoration: "none",
    padding: "14px 22px",
    borderRadius: "6px",
    fontWeight: "bold",
    marginTop: "25px",
  },
  prizeTotal: {
    color: "#ff5555",
    fontSize: "20px",
    fontWeight: "bold",
  },
  payoutList: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    marginTop: "25px",
  },
  payoutRow: {
    display: "flex",
    justifyContent: "space-between",
    background: "#191919",
    border: "1px solid #292929",
    padding: "18px",
    borderRadius: "7px",
  },
  smallNote: {
    color: "#777",
    fontSize: "12px",
    marginTop: "20px",
  },
  emptyLeaderboard: {
    background: "#191919",
    border: "1px dashed #444",
    borderRadius: "8px",
    padding: "30px",
    textAlign: "center",
    marginTop: "25px",
    color: "#aaa",
  },
  leaderboardList: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    marginTop: "25px",
  },
  leaderboardRow: {
    display: "grid",
    gridTemplateColumns: "90px minmax(150px, 1fr) minmax(220px, 1.5fr)",
    alignItems: "center",
    gap: "18px",
    background: "#191919",
    border: "1px solid #292929",
    borderRadius: "8px",
    padding: "18px",
  },
  placement: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
  placementNumber: {
    color: "#ff5555",
    fontSize: "25px",
    fontWeight: "bold",
  },
  placementLabel: {
    color: "#888",
    fontSize: "11px",
  },
  teamInfo: {
    minWidth: 0,
  },
  teamName: {
    fontSize: "16px",
  },
  playerNames: {
    color: "#888",
    fontSize: "12px",
    margin: "7px 0 0",
  },
  statsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(4, minmax(45px, 1fr))",
    gap: "10px",
  },
  statItem: {
    display: "flex",
    flexDirection: "column",
    gap: "5px",
    textAlign: "center",
  },
  acceptedTeamsList: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
    gap: "15px",
    marginTop: "25px",
  },
  acceptedTeamCard: {
    background: "#191919",
    border: "1px solid #292929",
    borderRadius: "8px",
    padding: "18px",
  },
  acceptedTeamName: {
    margin: "0 0 12px",
    fontSize: "17px",
  },
  acceptedTeamPlayers: {
    display: "flex",
    flexDirection: "column",
  },
  acceptedPlayerRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "10px",
    borderTop: "1px solid #303030",
    padding: "12px 0",
  },
  acceptedPlayerIdentity: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    minWidth: 0,
  },
  acceptedPlayerAvatar: {
    width: "36px",
    height: "36px",
    borderRadius: "50%",
    objectFit: "cover",
  },
  acceptedPlayerAvatarPlaceholder: {
    width: "36px",
    height: "36px",
    borderRadius: "50%",
    background: "#303030",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: "bold",
  },
  acceptedPlayerLink: {
    color: "#fff",
    textDecoration: "none",
    fontWeight: "bold",
    fontSize: "13px",
  },
  acceptedPlayerRole: {
    color: "#888",
    fontSize: "11px",
    margin: "5px 0 0",
  },
  captainTag: {
    color: "#ff6666",
    fontSize: "9px",
    fontWeight: "bold",
    letterSpacing: "1px",
  },
  message: {
    color: "#ff7777",
    marginBottom: "20px",
  },
};