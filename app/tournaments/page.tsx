"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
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
  status: string;
  registration_open: boolean;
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

type TeamMember = {
  id: string;
  registration_id: string;
  player_id: string;
};

export default function TournamentRegistrationPage() {
  const [supabase] = useState(() => createClient());

  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState("");
  const [username, setUsername] = useState("");

  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [submittedRegistrations, setSubmittedRegistrations] =
    useState<Registration[]>([]);
  const [applicationTournamentFilter, setApplicationTournamentFilter] =
    useState("all");
  const [applicationStatusFilter, setApplicationStatusFilter] =
    useState("all");

  const [players, setPlayers] = useState<Player[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);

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

    // Load all tournaments so past and accepted registrations
    // can still display their tournament details.
    const { data: tournamentData, error: tournamentError } =
      await supabase
        .from("tournaments")
        .select(
          "id, name, format, tournament_date, start_time, prize_pool, description, map_code, status, registration_open"
        )
        .order("tournament_date", { ascending: true });

    if (tournamentError) {
      setMessage(tournamentError.message);
      setLoading(false);
      return;
    }

    setTournaments((tournamentData || []) as Tournament[]);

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

    const registrations = (registrationData || []) as Registration[];
    setSubmittedRegistrations(registrations);

    // Load the roster for the player's submitted registrations.
    const registrationIds = registrations.map((registration) => registration.id);

    if (registrationIds.length > 0) {
      const { data: memberData, error: memberError } = await supabase
        .from("tournament_registration_members")
        .select("id, registration_id, player_id")
        .in("registration_id", registrationIds);

      if (memberError) {
        setMessage(
          "Your applications loaded, but team members could not be loaded: " +
            memberError.message
        );
      } else {
        const loadedMembers = (memberData || []) as TeamMember[];
        setMembers(loadedMembers);

        const playerIds = [
          ...new Set([
            ...loadedMembers.map((member) => member.player_id),
            ...registrations.map((registration) => registration.captain_id),
          ]),
        ];

        if (playerIds.length > 0) {
          const { data: playerData, error: playerError } = await supabase
            .from("profiles")
            .select("id, username, avatar_url")
            .in("id", playerIds);

          if (playerError) {
            setMessage(
              "Your applications loaded, but player names could not be loaded: " +
                playerError.message
            );
          } else {
            setPlayers((playerData || []) as Player[]);
          }
        }
      }
    }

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

  function getTournament(id: string) {
    return tournaments.find((tournament) => tournament.id === id);
  }

  function getPlayer(id: string) {
    return players.find((player) => player.id === id);
  }

  function getTeamMembers(registration: Registration) {
    const registeredMembers = members
      .filter((member) => member.registration_id === registration.id)
      .map((member) => getPlayer(member.player_id))
      .filter((player): player is Player => Boolean(player));

    // Make sure the captain appears even if the captain's
    // membership row is missing.
    const captain = getPlayer(registration.captain_id);

    if (
      captain &&
      !registeredMembers.some((player) => player.id === captain.id)
    ) {
      registeredMembers.unshift(captain);
    }

    return registeredMembers;
  }

  function getStatusText(status: string) {
    switch (status) {
      case "pending":
        return "Waiting for MTDP Review";
      case "accepted":
        return "Your team has been accepted";
      case "rejected":
        return "Your application was not accepted";
      case "withdrawn":
        return "Application withdrawn";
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

    const membersToInsert = [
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
      .insert(membersToInsert);

    if (membersError) {
      setMessage(
        "Your application was created, but the team members could not all be saved. Contact an MTDP admin. " +
          membersError.message
      );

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

    setMembers((current) => [
      ...current,
      ...membersToInsert.map((member, index) => ({
        id: `new-${registration.id}-${index}`,
        ...member,
      })),
    ]);

    setPlayers((current) => {
      const newPlayers = [
        {
          id: userId,
          username,
          avatar_url: null,
        },
        ...teammates,
      ];

      const existingIds = new Set(current.map((player) => player.id));

      return [
        ...current,
        ...newPlayers.filter((player) => !existingIds.has(player.id)),
      ];
    });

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

  const availableTournaments = tournaments.filter(
    (tournament) =>
      tournament.registration_open &&
      tournament.status === "upcoming" &&
      !submittedRegistrations.some(
        (registration) =>
          registration.tournament_id === tournament.id
      )
  );

  const myApplications = submittedRegistrations.map((registration) => ({
    registration,
    tournament: getTournament(registration.tournament_id),
    team: getTeamMembers(registration),
  }));

  const filteredApplications = myApplications.filter(
    ({ registration }) => {
      const matchesTournament =
        applicationTournamentFilter === "all" ||
        registration.tournament_id === applicationTournamentFilter;
      const matchesStatus =
        applicationStatusFilter === "all" ||
        registration.status.toLowerCase() === applicationStatusFilter;

      return matchesTournament && matchesStatus;
    }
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
              <>
                <div style={styles.applicationFilters}>
                  <label style={styles.applicationFilterLabel}>
                    Tournament
                    <select
                      style={styles.applicationFilterSelect}
                      value={applicationTournamentFilter}
                      onChange={(e) =>
                        setApplicationTournamentFilter(e.target.value)
                      }
                    >
                      <option value="all">All tournaments</option>
                      {Array.from(
                        new Map(
                          myApplications
                            .filter(({ tournament }) => Boolean(tournament))
                            .map(({ registration, tournament }) => [
                              registration.tournament_id,
                              tournament!.name,
                            ] as const)
                        ).entries()
                      ).map(([tournamentId, tournamentName]) => (
                        <option key={tournamentId} value={tournamentId}>
                          {tournamentName}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label style={styles.applicationFilterLabel}>
                    Status
                    <select
                      style={styles.applicationFilterSelect}
                      value={applicationStatusFilter}
                      onChange={(e) =>
                        setApplicationStatusFilter(e.target.value)
                      }
                    >
                      <option value="all">All statuses</option>
                      <option value="pending">Pending</option>
                      <option value="accepted">Accepted</option>
                      <option value="rejected">Rejected</option>
                      <option value="withdrawn">Withdrawn</option>
                    </select>
                  </label>
                </div>

                {filteredApplications.length === 0 ? (
                  <div style={styles.empty}>
                    <p>No applications match these filters.</p>
                  </div>
                ) : (
                  <div style={styles.tournamentList}>
                    {filteredApplications.map(
                      ({ registration, tournament, team }) => (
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
                            <Link
                              href={`/tournaments/${registration.tournament_id}`}
                              style={styles.tournamentLink}
                            >
                              {tournament?.name || "View Tournament"}
                            </Link>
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

                      {tournament?.tournament_date && (
                        <p style={styles.details}>
                          Date: {tournament.tournament_date}
                          {tournament.start_time
                            ? ` · ${tournament.start_time}`
                            : ""}
                        </p>
                      )}

                      <div style={styles.teamSection}>
                        <h4 style={styles.teamHeading}>
                          {registration.status === "accepted"
                            ? "Accepted Team"
                            : "Registered Team"}
                        </h4>

                        {team.length > 0 ? (
                          team.map((player) => (
                            <div
                              key={player.id}
                              style={styles.playerRow}
                            >
                              <div style={styles.playerIdentity}>
                                {player.avatar_url ? (
                                  <img
                                    src={player.avatar_url}
                                    alt=""
                                    style={styles.playerAvatar}
                                  />
                                ) : (
                                  <div style={styles.playerAvatarPlaceholder}>
                                    {(player.username || "?")
                                      .charAt(0)
                                      .toUpperCase()}
                                  </div>
                                )}

                                <div>
                                  <Link
                                    href={`/players/${player.id}`}
                                    style={styles.playerLink}
                                  >
                                    {player.username || "Unknown Player"}
                                  </Link>

                                  <p style={styles.playerRole}>
                                    {player.id === registration.captain_id
                                      ? "Team Captain"
                                      : "Teammate"}
                                  </p>
                                </div>
                              </div>

                              {player.id === registration.captain_id && (
                                <span style={styles.captainBadge}>
                                  CAPTAIN
                                </span>
                              )}
                            </div>
                          ))
                        ) : (
                          <p style={styles.details}>
                            Team information is not available.
                          </p>
                        )}
                      </div>

                      <p style={styles.details}>
                        Submitted:{" "}
                        {new Date(
                          registration.created_at
                        ).toLocaleString()}
                      </p>

                      {registration.status === "accepted" ? (
                        <Link
                          href={`/tournaments/${registration.tournament_id}`}
                          style={styles.tournamentButton}
                        >
                          View Tournament
                        </Link>
                      ) : (
                        <div style={styles.submittedNotice}>
                          You have already submitted an application
                          for this tournament. Registration is no
                          longer available.
                        </div>
                      )}
                    </article>
                  )
                    )}
                  </div>
                )}
              </>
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

  applicationFilters: {
    display: "flex",
    flexWrap: "wrap",
    gap: "14px",
    marginBottom: "20px",
  },

  applicationFilterLabel: {
    display: "flex",
    flexDirection: "column",
    gap: "7px",
    color: "#aaa",
    fontSize: "12px",
    fontWeight: "bold",
    minWidth: "190px",
  },

  applicationFilterSelect: {
    background: "#1c1c1c",
    border: "1px solid #383838",
    borderRadius: "6px",
    padding: "11px 12px",
    color: "#fff",
    minWidth: "190px",
    cursor: "pointer",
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

  tournamentLink: {
    color: "#fff",
    textDecoration: "none",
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

  playerRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    borderTop: "1px solid #292929",
    padding: "12px 0",
    gap: "12px",
  },

  playerIdentity: {
    display: "flex",
    alignItems: "center",
    gap: "11px",
  },

  playerAvatar: {
    width: "36px",
    height: "36px",
    borderRadius: "50%",
    objectFit: "cover",
  },

  playerAvatarPlaceholder: {
    width: "36px",
    height: "36px",
    borderRadius: "50%",
    background: "#292929",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: "bold",
  },

  playerLink: {
    color: "#fff",
    textDecoration: "none",
    fontWeight: "bold",
    fontSize: "13px",
  },

  playerRole: {
    color: "#888",
    fontSize: "11px",
    margin: "5px 0 0",
  },

  captainBadge: {
    color: "#E55B5B",
    fontSize: "9px",
    fontWeight: "bold",
    letterSpacing: "1px",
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

  tournamentButton: {
    display: "block",
    width: "100%",
    boxSizing: "border-box",
    background: "#242424",
    border: "1px solid #444",
    color: "#fff",
    borderRadius: "6px",
    padding: "13px",
    fontWeight: "bold",
    textAlign: "center",
    textDecoration: "none",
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