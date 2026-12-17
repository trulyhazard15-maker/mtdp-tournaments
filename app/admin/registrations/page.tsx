"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Registration = {
  id: string;
  tournament_id: string;
  captain_id: string;
  team_name: string | null;
  status: string;
  created_at: string;
};

type Tournament = {
  id: string;
  name: string;
  format: string;
};

type Player = {
  id: string;
  username: string;
  role: string;
  epic_username: string | null;
};

type TeamMember = {
  id: string;
  registration_id: string;
  player_id: string;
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

export default function RegistrationReviewPage() {
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [filter, setFilter] = useState("pending");
  const [tournamentFilter, setTournamentFilter] = useState("all");
  const [message, setMessage] = useState("");
  const [updatingId, setUpdatingId] = useState("");

  useEffect(() => {
    checkAdmin();
  }, []);

  async function checkAdmin() {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      window.location.href = "/login";
      return;
    }

    const { data: profile, error } = await supabase
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .single();

    if (error || !profile?.is_admin) {
      setIsAdmin(false);
      setLoading(false);
      return;
    }

    setIsAdmin(true);
    await loadApplications();
    setLoading(false);
  }

  async function loadApplications() {
    setMessage("");

    const { data: registrationData, error: registrationError } =
      await supabase
        .from("tournament_registrations")
        .select("*")
        .order("created_at", { ascending: false });

    if (registrationError) {
      setMessage(registrationError.message);
      return;
    }

    const { data: tournamentData, error: tournamentError } =
      await supabase
        .from("tournaments")
        .select("id, name, format");

    if (tournamentError) {
      setMessage(tournamentError.message);
      return;
    }

    const { data: playerData, error: playerError } =
      await supabase
        .from("profiles")
        .select("id, username, role, epic_username");

    if (playerError) {
      setMessage(playerError.message);
      return;
    }

    const { data: memberData, error: memberError } =
      await supabase
        .from("tournament_registration_members")
        .select("*");

    if (memberError) {
      setMessage(memberError.message);
      return;
    }

    setRegistrations((registrationData || []) as Registration[]);
    setTournaments((tournamentData || []) as Tournament[]);
    setPlayers((playerData || []) as Player[]);
    setMembers((memberData || []) as TeamMember[]);
  }

  async function updateStatus(id: string, status: string) {
    setUpdatingId(id);
    setMessage("");

    const { error } = await supabase
      .from("tournament_registrations")
      .update({ status })
      .eq("id", id);

    if (error) {
      setMessage(error.message);
    } else {
      setMessage(`Application ${status}.`);
      await loadApplications();
    }

    setUpdatingId("");
  }

  function getTournament(id: string) {
    return tournaments.find((tournament) => tournament.id === id);
  }

  function getPlayer(id: string) {
    return players.find((player) => player.id === id);
  }

  function getTeamMembers(registrationId: string) {
    return members
      .filter((member) => member.registration_id === registrationId)
      .map((member) => getPlayer(member.player_id))
      .filter((player): player is Player => Boolean(player));
  }

  // MTDP role priority
  const rolePriority: Record<string, number> = {
    Champ: 1,
    Pro: 2,
    Prestige: 3,
    Vanguard: 4,
    Celestial: 5,
    Booster: 6,
    Ascendant: 7,
    Aspirant: 8,
    Member: 9,
  };

  // Sort applications by captain role, then earliest application
  const filteredRegistrations = registrations
    .filter((registration) => {
      const matchesStatus =
        filter === "all" || registration.status === filter;
      const matchesTournament =
        tournamentFilter === "all" ||
        registration.tournament_id === tournamentFilter;

      return matchesStatus && matchesTournament;
    })
    .sort((a, b) => {
      const captainA = players.find((player) => player.id === a.captain_id);
      const captainB = players.find((player) => player.id === b.captain_id);

      const priorityA = rolePriority[captainA?.role || "Member"] ?? 99;
      const priorityB = rolePriority[captainB?.role || "Member"] ?? 99;

      if (priorityA !== priorityB) {
        return priorityA - priorityB;
      }

      return (
        new Date(a.created_at).getTime() -
        new Date(b.created_at).getTime()
      );
    });

  const pendingCount = registrations.filter(
    (registration) => registration.status === "pending"
  ).length;

  const acceptedCount = registrations.filter(
    (registration) => registration.status === "accepted"
  ).length;

  const rejectedCount = registrations.filter(
    (registration) => registration.status === "rejected"
  ).length;

  if (loading) {
    return (
      <main style={styles.page}>
        <p>Loading applications...</p>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main style={styles.page}>
        <h1>Access Denied</h1>
        <p>You do not have permission to review applications.</p>
        <a href="/admin" style={styles.link}>
          Return to Admin Dashboard
        </a>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div>
          <p style={styles.eyebrow}>MTDP ADMINISTRATION</p>
          <h1 style={styles.title}>Application Review</h1>
          <p style={styles.subtitle}>
            Review and manage tournament registrations.
          </p>
        </div>

        <a href="/admin" style={styles.backButton}>
          Back to Admin
        </a>
      </header>

      {message && <div style={styles.message}>{message}</div>}

      <section style={styles.stats}>
        <div style={styles.statCard}>
          <span>Pending</span>
          <strong>{pendingCount}</strong>
        </div>

        <div style={styles.statCard}>
          <span>Accepted</span>
          <strong>{acceptedCount}</strong>
        </div>

        <div style={styles.statCard}>
          <span>Rejected</span>
          <strong>{rejectedCount}</strong>
        </div>
      </section>

      <section style={styles.section}>
        <div style={styles.filterHeader}>
          <h2 style={styles.sectionTitle}>Applications</h2>

          <div style={styles.filterControls}>
            <select
              style={styles.filter}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              aria-label="Filter applications by status"
            >
              <option value="pending">Pending</option>
              <option value="accepted">Accepted</option>
              <option value="rejected">Rejected</option>
              <option value="withdrawn">Withdrawn</option>
              <option value="all">All Applications</option>
            </select>

            <select
              style={styles.filter}
              value={tournamentFilter}
              onChange={(e) => setTournamentFilter(e.target.value)}
              aria-label="Filter applications by tournament"
            >
              <option value="all">All Tournaments</option>
              {tournaments.map((tournament) => (
                <option key={tournament.id} value={tournament.id}>
                  {tournament.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredRegistrations.length === 0 ? (
          <div style={styles.empty}>
            <h3>No Applications Found</h3>
            <p>There are no applications in this category.</p>
          </div>
        ) : (
          <div style={styles.applicationList}>
            {filteredRegistrations.map((registration) => {
              const tournament = getTournament(registration.tournament_id);
              const captain = getPlayer(registration.captain_id);
              const team = getTeamMembers(registration.id);

              return (
                <article
                  key={registration.id}
                  style={styles.applicationCard}
                >
                  <div style={styles.cardHeader}>
                    <div>
                      <p style={styles.eyebrow}>
                        {tournament?.format || "Tournament"}
                      </p>

                      <h3 style={styles.tournamentName}>
                        {tournament?.name || "Unknown Tournament"}
                      </h3>

                      {registration.team_name && (
                        <p style={styles.teamName}>
                          Team: {registration.team_name}
                        </p>
                      )}
                    </div>

                    <span
                      style={{
                        ...styles.status,
                        ...(registration.status === "accepted"
                          ? styles.accepted
                          : registration.status === "rejected"
                          ? styles.rejected
                          : {}),
                      }}
                    >
                      {registration.status.toUpperCase()}
                    </span>
                  </div>

                  <div style={styles.teamSection}>
                    <h4 style={styles.teamHeading}>
                      Registered Players
                    </h4>

                    {team.map((player) => (
                      <div key={player.id} style={styles.playerCard}>
                        <div>
                          <strong>{player.username}</strong>
                          <p style={styles.playerInfo}>
                            {player.id === registration.captain_id
                              ? "Team Captain"
                              : "Teammate"}
                          </p>
                        </div>

                        <div style={styles.playerDetails}>
                          <span style={getRoleBadgeStyle(player.role || "Member")}>{player.role || "Member"}</span>
                          <span style={styles.epic}>
                            Epic: {player.epic_username || "Not linked"}
                          </span>
                        </div>
                      </div>
                    ))}

                    {!team.some(
                      (player) => player.id === registration.captain_id
                    ) && captain && (
                      <div style={styles.playerCard}>
                        <div>
                          <strong>{captain.username}</strong>
                          <p style={styles.playerInfo}>Team Captain</p>
                        </div>
                        <span style={getRoleBadgeStyle(captain.role || "Member")}>{captain.role || "Member"}</span>
                      </div>
                    )}
                  </div>

                  <p style={styles.date}>
                    Submitted:{" "}
                    {new Date(registration.created_at).toLocaleString()}
                  </p>

                  {registration.status === "pending" && (
                    <div style={styles.actions}>
                      <button
                        style={styles.acceptButton}
                        disabled={updatingId === registration.id}
                        onClick={() =>
                          updateStatus(registration.id, "accepted")
                        }
                      >
                        {updatingId === registration.id
                          ? "Updating..."
                          : "Accept Application"}
                      </button>

                      <button
                        style={styles.rejectButton}
                        disabled={updatingId === registration.id}
                        onClick={() =>
                          updateStatus(registration.id, "rejected")
                        }
                      >
                        Reject
                      </button>
                    </div>
                  )}

                  {registration.status !== "pending" && (
                    <div style={styles.actions}>
                      <button
                        style={styles.resetButton}
                        disabled={updatingId === registration.id}
                        onClick={() =>
                          updateStatus(registration.id, "pending")
                        }
                      >
                        Return to Pending
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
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
    flexWrap: "wrap",
    gap: "20px",
    marginBottom: "35px",
  },
  eyebrow: {
    color: "#E53939",
    fontSize: "11px",
    fontWeight: "bold",
    letterSpacing: "2px",
    margin: "0 0 7px",
  },
  title: {
    fontSize: "32px",
    margin: "8px 0",
  },
  subtitle: {
    color: "#999",
  },
  backButton: {
    color: "#fff",
    textDecoration: "none",
    background: "#242424",
    padding: "12px 18px",
    borderRadius: "6px",
  },
  link: {
    color: "#E53939",
  },
  stats: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
    gap: "15px",
    marginBottom: "25px",
  },
  statCard: {
    background: "#151515",
    border: "1px solid #303030",
    borderRadius: "8px",
    padding: "20px",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    color: "#999",
    fontSize: "13px",
  },
  section: {
    background: "#111",
    border: "1px solid #292929",
    borderRadius: "10px",
    padding: "25px",
  },
  filterHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "15px",
    marginBottom: "22px",
  },
  sectionTitle: {
    fontSize: "20px",
    margin: 0,
  },
  filterControls: {
    display: "flex",
    flexWrap: "wrap",
    gap: "10px",
  },
  filter: {
    background: "#202020",
    border: "1px solid #444",
    borderRadius: "6px",
    padding: "10px",
    color: "#fff",
    minWidth: "180px",
  },
  applicationList: {
    display: "flex",
    flexDirection: "column",
    gap: "18px",
  },
  applicationCard: {
    background: "#191919",
    border: "1px solid #333",
    borderRadius: "8px",
    padding: "20px",
  },
  cardHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "15px",
    flexWrap: "wrap",
  },
  tournamentName: {
    fontSize: "19px",
    margin: "5px 0",
  },
  teamName: {
    color: "#aaa",
    fontSize: "13px",
  },
  status: {
    background: "#39301B",
    color: "#E9C56A",
    padding: "7px 10px",
    borderRadius: "4px",
    fontSize: "10px",
    fontWeight: "bold",
  },
  accepted: {
    background: "#173522",
    color: "#8BD99B",
  },
  rejected: {
    background: "#351515",
    color: "#ff8888",
  },
  teamSection: {
    marginTop: "20px",
    borderTop: "1px solid #333",
    paddingTop: "15px",
  },
  teamHeading: {
    fontSize: "13px",
    color: "#aaa",
    marginBottom: "12px",
  },
  playerCard: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "12px",
    background: "#111",
    borderRadius: "6px",
    padding: "13px",
    marginBottom: "8px",
  },
  playerInfo: {
    color: "#888",
    fontSize: "11px",
    margin: "5px 0 0",
  },
  playerDetails: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: "5px",
  },
  role: {
    color: "#E55B5B",
    fontSize: "12px",
    fontWeight: "bold",
  },
  epic: {
    color: "#888",
    fontSize: "11px",
  },
  date: {
    color: "#777",
    fontSize: "11px",
    marginTop: "15px",
  },
  actions: {
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
    borderTop: "1px solid #333",
    paddingTop: "15px",
    marginTop: "15px",
  },
  acceptButton: {
    background: "#1D6535",
    border: "none",
    color: "#fff",
    padding: "11px 16px",
    borderRadius: "5px",
    cursor: "pointer",
  },
  rejectButton: {
    background: "#351515",
    border: "1px solid #743030",
    color: "#ff8888",
    padding: "11px 16px",
    borderRadius: "5px",
    cursor: "pointer",
  },
  resetButton: {
    background: "#292929",
    border: "1px solid #444",
    color: "#ddd",
    padding: "11px 16px",
    borderRadius: "5px",
    cursor: "pointer",
  },
  empty: {
    background: "#191919",
    borderRadius: "8px",
    padding: "35px",
    textAlign: "center",
    color: "#888",
  },
  message: {
    background: "#202020",
    border: "1px solid #444",
    borderRadius: "6px",
    padding: "14px",
    marginBottom: "20px",
    color: "#eee",
  },
};