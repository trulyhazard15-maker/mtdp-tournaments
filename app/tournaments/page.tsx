"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Tournament = {
  id: string;
  name: string;
  format: string;
  tournament_date: string | null;
  start_time: string | null;
  prize_pool: number;
  description: string | null;
  map_code: string | null;
};

type Player = {
  id: string;
  username: string;
  avatar_url: string | null;
};

type Registration = {
  id: string;
  tournament_id: string;
  captain_id: string;
  team_name: string | null;
  status: string;
  created_at: string;
};

export default function TournamentRegistrationPage() {
  const [supabase] = useState(() => createClient());

  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState("");
  const [username, setUsername] = useState("");

  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [submittedRegistrations, setSubmittedRegistrations] =
    useState<Registration[]>([]);

  const [selectedTournament, setSelectedTournament] =
    useState<Tournament | null>(null);

  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState<Player[]>([]);
  const [teammates, setTeammates] = useState<Player[]>([]);
  const [teamName, setTeamName] = useState("");

  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadPage();
  }, []);

  async function loadPage() {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      window.location.href = "/login";
      return;
    }

    setUserId(user.id);

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("username")
      .eq("id", user.id)
      .single();

    if (profileError || !profile) {
      setMessage("Could not load your player profile.");
      setLoading(false);
      return;
    }

    setUsername(profile.username);

    const { data: tournamentData, error: tournamentError } =
      await supabase
        .from("tournaments")
        .select("*")
        .eq("registration_open", true)
        .eq("status", "upcoming")
        .order("tournament_date", { ascending: true });

    if (tournamentError) {
      setMessage(tournamentError.message);
      setLoading(false);
      return;
    }

    setTournaments((tournamentData || []) as Tournament[]);

    // Supabase RLS returns applications where this player
    // is either the captain or a registered team member.
    const { data: registrationData, error: registrationError } =
      await supabase
        .from("tournament_registrations")
        .select("id, tournament_id, captain_id, team_name, status, created_at")
        .order("created_at", { ascending: false });

    if (registrationError) {
      setMessage(registrationError.message);
      setLoading(false);
      return;
    }

    setSubmittedRegistrations(
      (registrationData || []) as Registration[]
    );

    setLoading(false);
  }

  async function searchPlayers(value: string) {
    setSearch(value);

    if (value.trim().length < 2) {
      setSearchResults([]);
      return;
    }

    const { data, error } = await supabase
      .from("profiles")
      .select("id, username, avatar_url")
      .ilike("username", `%${value.trim()}%`)
      .neq("id", userId)
      .limit(10);

    if (error) {
      setMessage(error.message);
      return;
    }

    setSearchResults((data || []) as Player[]);
  }

  function addTeammate(player: Player) {
    if (!selectedTournament) return;

    const format = selectedTournament.format.toLowerCase();

    const teamSize =
      format === "duo" ? 2 : format === "trio" ? 3 : 1;

    if (teammates.length >= teamSize - 1) {
      setMessage("Your team already has enough players.");
      return;
    }

    if (teammates.some((teammate) => teammate.id === player.id)) {
      return;
    }

    setTeammates([...teammates, player]);
    setSearch("");
    setSearchResults([]);
    setMessage("");
  }

  function removeTeammate(playerId: string) {
    setTeammates(
      teammates.filter((player) => player.id !== playerId)
    );
  }

  function chooseTournament(tournament: Tournament) {
    setSelectedTournament(tournament);
    setTeammates([]);
    setTeamName("");
    setSearch("");
    setSearchResults([]);
    setMessage("");
  }

  function getTournamentName(tournamentId: string) {
    return tournaments.find(
      (tournament) => tournament.id === tournamentId
    )?.name || "Tournament";
  }

  function getStatusText(status: string) {
    switch (status) {
      case "pending":
        return "Waiting for MTDP Review";
      case "accepted":
        return "Accepted";
      case "rejected":
        return "Rejected";
      case "withdrawn":
        return "Withdrawn";
      default:
        return status.toUpperCase();
    }
  }

  function getStatusStyle(status: string): React.CSSProperties {
    switch (status) {
      case "accepted":
        return styles.acceptedStatus;
      case "rejected":
        return styles.rejectedStatus;
      case "withdrawn":
        return styles.withdrawnStatus;
      default:
        return styles.pendingStatus;
    }
  }

  async function submitRegistration() {
    if (!selectedTournament || saving) return;

    // Prevent another application for a tournament
    // where this player is already registered.
    const alreadyApplied = submittedRegistrations.some(
      (registration) =>
        registration.tournament_id === selectedTournament.id
    );

    if (alreadyApplied) {
      setMessage(
        "You already have an application for this tournament."
      );
      setSelectedTournament(null);
      return;
    }

    const format = selectedTournament.format.toLowerCase();

    const requiredPlayers =
      format === "duo" ? 2 : format === "trio" ? 3 : 1;

    if (teammates.length + 1 !== requiredPlayers) {
      setMessage(
        `You need ${requiredPlayers - 1} teammate(s) to complete your team.`
      );
      return;
    }

    setSaving(true);
    setMessage("");

    const { data: registration, error: registrationError } =
      await supabase
        .from("tournament_registrations")
        .insert({
          tournament_id: selectedTournament.id,
          captain_id: userId,
          team_name: teamName.trim() || null,
          status: "pending",
        })
        .select()
        .single();

    if (registrationError) {
      setMessage(registrationError.message);
      setSaving(false);
      return;
    }

    const members = [
      {
        registration_id: registration.id,
        player_id: userId,
      },
      ...teammates.map((player) => ({
        registration_id: registration.id,
        player_id: player.id,
      })),
    ];

    const { error: membersError } = await supabase
      .from("tournament_registration_members")
      .insert(members);

    if (membersError) {
      setMessage(
        "Your application was created, but the team members could not all be saved. Contact an MTDP admin. " +
          membersError.message
      );

      // The captain's application still exists.
      setSubmittedRegistrations((current) => [
        registration as Registration,
        ...current,
      ]);

      setSelectedTournament(null);
      setTeammates([]);
      setTeamName("");
      setSaving(false);
      return;
    }

    setSubmittedRegistrations((current) => [
      registration as Registration,
      ...current,
    ]);

    setMessage(
      "Your tournament application has been submitted successfully!"
    );

    setSelectedTournament(null);
    setTeammates([]);
    setTeamName("");
    setSearch("");
    setSearchResults([]);
    setSaving(false);
  }

  // Hide tournaments where this player already has an application.
  const availableTournaments = tournaments.filter(
    (tournament) =>
      !submittedRegistrations.some(
        (registration) =>
          registration.tournament_id === tournament.id
      )
  );

  // Match submitted applications with their tournament details.
  const myApplications = submittedRegistrations.map(
    (registration) => ({
      registration,
      tournament: tournaments.find(
        (tournament) =>
          tournament.id === registration.tournament_id
      ),
    })
  );

  if (loading) {
    return (
      <main style={styles.page}>
        <p>Loading tournaments...</p>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div>
          <p style={styles.eyebrow}>MTDP COMPETITIONS</p>
          <h1 style={styles.title}>Tournament Registration</h1>
          <p style={styles.subtitle}>
            Welcome, {username}. Find your next competition.
          </p>
        </div>

        <a href="/account" style={styles.backButton}>
          My Account
        </a>
      </header>

      {message && (
        <div style={styles.message}>
          {message}
        </div>
      )}

      {!selectedTournament ? (
        <>
          <section style={styles.applicationsSection}>
            <h2 style={styles.sectionTitle}>My Applications</h2>

            {myApplications.length === 0 ? (
              <div style={styles.empty}>
                <p>You have not submitted any applications yet.</p>
              </div>
            ) : (
              <div style={styles.tournamentList}>
                {myApplications.map(
                  ({ registration, tournament }) => (
                    <article
                      key={registration.id}
                      style={styles.card}
                    >
                      <div style={styles.cardTop}>
                        <div>
                          <span style={styles.format}>
                            {tournament?.format || "Tournament"}
                          </span>

                          <h3 style={styles.tournamentName}>
                            {tournament?.name ||
                              getTournamentName(registration.tournament_id)}
                          </h3>

                          {registration.team_name && (
                            <p style={styles.details}>
                              Team: {registration.team_name}
                            </p>
                          )}
                        </div>

                        <span
                          style={{
                            ...styles.status,
                            ...getStatusStyle(registration.status),
                          }}
                        >
                          {registration.status.toUpperCase()}
                        </span>
                      </div>

                      <p style={styles.details}>
                        {getStatusText(registration.status)}
                      </p>

                      <p style={styles.details}>
                        Submitted:{" "}
                        {new Date(
                          registration.created_at
                        ).toLocaleString()}
                      </p>

                      <div style={styles.submittedNotice}>
                        You have already submitted an application
                        for this tournament. Registration is no
                        longer available.
                      </div>
                    </article>
                  )
                )}
              </div>
            )}
          </section>

          <section>
            <h2 style={styles.sectionTitle}>
              Available Tournaments
            </h2>

            {availableTournaments.length === 0 ? (
              <div style={styles.empty}>
                <h3>No Available Registrations</h3>
                <p>
                  There are currently no tournaments available
                  for you to register for.
                </p>
              </div>
            ) : (
              <div style={styles.tournamentList}>
                {availableTournaments.map((tournament) => (
                  <article
                    key={tournament.id}
                    style={styles.card}
                  >
                    <div style={styles.cardTop}>
                      <div>
                        <span style={styles.format}>
                          {tournament.format}
                        </span>

                        <h3 style={styles.tournamentName}>
                          {tournament.name}
                        </h3>
                      </div>

                      <span style={styles.openBadge}>
                        REGISTRATION OPEN
                      </span>
                    </div>

                    <p style={styles.details}>
                      Date:{" "}
                      {tournament.tournament_date ||
                        "Not announced"}
                    </p>

                    <p style={styles.details}>
                      Prize Pool: $
                      {Number(tournament.prize_pool).toFixed(2)}
                    </p>

                    <button
                      style={styles.registerButton}
                      onClick={() => chooseTournament(tournament)}
                    >
                      Register Now
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      ) : (
        <section style={styles.formCard}>
          <button
            style={styles.backText}
            onClick={() => setSelectedTournament(null)}
          >
            Back to Tournaments
          </button>

          <p style={styles.eyebrow}>APPLICATION</p>

          <h2 style={styles.sectionTitle}>
            {selectedTournament.name}
          </h2>

          <p style={styles.details}>
            Format: {selectedTournament.format}
          </p>

          <p style={styles.details}>
            You are registering as the team captain.
          </p>

          <div style={styles.teamBox}>
            <h3 style={styles.teamTitle}>Your Team</h3>

            <div style={styles.playerRow}>
              <div>
                <strong>{username}</strong>
                <p style={styles.playerRole}>You · Captain</p>
              </div>
            </div>

            {teammates.map((player) => (
              <div key={player.id} style={styles.playerRow}>
                <div>
                  <strong>{player.username}</strong>
                  <p style={styles.playerRole}>Teammate</p>
                </div>

                <button
                  style={styles.removeButton}
                  onClick={() => removeTeammate(player.id)}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          {selectedTournament.format.toLowerCase() !== "solo" && (
            <>
              <label style={styles.label}>
                Team Name
                <input
                  style={styles.input}
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="Enter your team name"
                />
              </label>

              <label style={styles.label}>
                Search for Teammates
                <input
                  style={styles.input}
                  value={search}
                  onChange={(e) => searchPlayers(e.target.value)}
                  placeholder="Search by MTDP username..."
                />
              </label>

              {searchResults.length > 0 && (
                <div style={styles.searchResults}>
                  {searchResults.map((player) => (
                    <button
                      key={player.id}
                      style={styles.searchPlayer}
                      onClick={() => addTeammate(player)}
                    >
                      <span>{player.username}</span>
                      <span style={styles.addText}>+ Add</span>
                    </button>
                  ))}
                </div>
              )}

              <p style={styles.hint}>
                Add{" "}
                {selectedTournament.format.toLowerCase() === "duo"
                  ? 1
                  : 2}{" "}
                teammate(s) to complete your team.
              </p>
            </>
          )}

          <div style={styles.notice}>
            Your application will be sent to MTDP staff for review.
            Submitting an application does not guarantee acceptance.
          </div>

          <button
            style={styles.registerButton}
            onClick={submitRegistration}
            disabled={saving}
          >
            {saving ? "Submitting..." : "Submit Application"}
          </button>
        </section>
      )}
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
    marginBottom: "40px",
  },
  eyebrow: {
    color: "#E53939",
    fontSize: "12px",
    fontWeight: "bold",
    letterSpacing: "2px",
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
  sectionTitle: {
    fontSize: "23px",
    margin: "10px 0 22px",
  },
  applicationsSection: {
    marginBottom: "40px",
  },
  tournamentList: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))",
    gap: "18px",
  },
  card: {
    background: "#151515",
    border: "1px solid #303030",
    borderRadius: "9px",
    padding: "22px",
  },
  cardTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    flexWrap: "wrap",
    gap: "12px",
  },
  format: {
    color: "#E55B5B",
    fontSize: "11px",
    fontWeight: "bold",
    textTransform: "uppercase",
  },
  tournamentName: {
    fontSize: "19px",
    margin: "8px 0",
  },
  openBadge: {
    color: "#8BD99B",
    fontSize: "9px",
    fontWeight: "bold",
  },
  status: {
    padding: "7px 10px",
    borderRadius: "4px",
    fontSize: "10px",
    fontWeight: "bold",
  },
  pendingStatus: {
    color: "#E9C56A",
    background: "#39301B",
  },
  acceptedStatus: {
    color: "#8BD99B",
    background: "#173522",
  },
  rejectedStatus: {
    color: "#ff8888",
    background: "#351515",
  },
  withdrawnStatus: {
    color: "#aaa",
    background: "#292929",
  },
  details: {
    color: "#999",
    fontSize: "13px",
    lineHeight: 1.6,
  },
  registerButton: {
    width: "100%",
    background: "#C92828",
    color: "#fff",
    border: "none",
    borderRadius: "6px",
    padding: "14px",
    fontWeight: "bold",
    cursor: "pointer",
    marginTop: "15px",
  },
  empty: {
    background: "#151515",
    border: "1px solid #303030",
    borderRadius: "9px",
    padding: "35px",
    color: "#999",
    textAlign: "center",
  },
  formCard: {
    maxWidth: "650px",
    background: "#151515",
    border: "1px solid #303030",
    borderRadius: "9px",
    padding: "25px",
  },
  backText: {
    background: "transparent",
    border: "none",
    color: "#aaa",
    cursor: "pointer",
    padding: "0",
    marginBottom: "25px",
  },
  teamBox: {
    background: "#101010",
    border: "1px solid #333",
    borderRadius: "7px",
    padding: "16px",
    margin: "20px 0",
  },
  teamTitle: {
    fontSize: "16px",
    marginTop: 0,
  },
  playerRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    borderTop: "1px solid #292929",
    padding: "12px 0",
  },
  playerRole: {
    color: "#888",
    fontSize: "11px",
    margin: "5px 0 0",
  },
  removeButton: {
    background: "#351515",
    border: "1px solid #743030",
    color: "#ff8888",
    padding: "7px 10px",
    borderRadius: "5px",
    cursor: "pointer",
  },
  label: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    fontSize: "13px",
    fontWeight: "bold",
    marginTop: "18px",
  },
  input: {
    background: "#1c1c1c",
    border: "1px solid #383838",
    borderRadius: "6px",
    padding: "12px",
    color: "#fff",
    width: "100%",
    boxSizing: "border-box",
  },
  searchResults: {
    background: "#202020",
    border: "1px solid #383838",
    borderRadius: "6px",
    marginTop: "8px",
    overflow: "hidden",
  },
  searchPlayer: {
    width: "100%",
    display: "flex",
    justifyContent: "space-between",
    background: "transparent",
    border: "none",
    borderBottom: "1px solid #333",
    color: "#fff",
    padding: "13px",
    cursor: "pointer",
    textAlign: "left",
  },
  addText: {
    color: "#8BD99B",
  },
  hint: {
    color: "#888",
    fontSize: "12px",
  },
  notice: {
    background: "#202020",
    border: "1px solid #383838",
    borderRadius: "6px",
    padding: "13px",
    color: "#aaa",
    fontSize: "12px",
    lineHeight: 1.5,
    marginTop: "20px",
  },
  submittedNotice: {
    background: "#202020",
    border: "1px solid #383838",
    borderRadius: "6px",
    padding: "12px",
    color: "#aaa",
    fontSize: "12px",
    lineHeight: 1.5,
    marginTop: "15px",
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