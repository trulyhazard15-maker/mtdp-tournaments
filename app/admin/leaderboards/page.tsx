"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Tournament = {
  id: string;
  name: string;
  format: string | null;
  tournament_date: string | null;
  start_time: string | null;
  status: string | null;
};

type Player = {
  id: string;
  username: string;
  avatar_url: string | null;
};

type LeaderboardEntry = {
  id: string;
  tournament_id: string;
  team_name: string;
  player_names: string[];
  placement: number;
  wins: number;
  eliminations: number;
  matches_played: number;
  points: number;
};

const emptyEntry = {
  team_name: "",
  placement: 0,
  wins: 0,
  eliminations: 0,
  matches_played: 0,
  points: 0,
};

export default function AdminLeaderboardsPage() {
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [selectedTournament, setSelectedTournament] = useState("");
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [rewardedIds, setRewardedIds] = useState<string[]>([]);
  const [form, setForm] = useState(emptyEntry);
  const [players, setPlayers] = useState<Player[]>([]);
  const [selectedPlayers, setSelectedPlayers] = useState<Player[]>([]);
  const [playerSearch, setPlayerSearch] = useState("");
  const [searchResults, setSearchResults] = useState<Player[]>([]);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [awardingId, setAwardingId] = useState("");

  useEffect(() => {
    checkAdmin();
  }, []);

  useEffect(() => {
    if (authorized && selectedTournament) {
      loadEntries();
    }
  }, [authorized, selectedTournament]);

  async function checkAdmin() {
    setLoading(true);

    const { data: userData } = await supabase.auth.getUser();

    if (!userData.user) {
      window.location.href = "/login";
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("is_admin")
      .eq("id", userData.user.id)
      .single();

    if (!profile?.is_admin) {
      window.location.href = "/";
      return;
    }

    setAuthorized(true);

    const { data, error } = await supabase
      .from("tournaments")
      .select("*")
      .order("tournament_date", { ascending: false });

    if (error) {
      setMessage(error.message);
    } else {
      setTournaments(data || []);
    }

    const { data: playerData, error: playerError } = await supabase
      .from("profiles")
      .select("id, username, avatar_url")
      .order("username", { ascending: true });

    if (playerError) {
      setMessage(playerError.message);
    } else {
      setPlayers((playerData || []) as Player[]);
    }

    setLoading(false);
  }

  async function loadEntries() {
    const { data, error } = await supabase
      .from("tournament_leaderboards")
      .select("*")
      .eq("tournament_id", selectedTournament)
      .order("placement", { ascending: true });

    if (error) {
      setMessage(error.message);
      return;
    }

    setEntries((data || []) as LeaderboardEntry[]);

    const { data: rewards, error: rewardError } = await supabase
      .from("tournament_result_rewards")
      .select("leaderboard_id")
      .eq("tournament_id", selectedTournament);

    if (rewardError) {
      setMessage(rewardError.message);
      return;
    }

    setRewardedIds(
      (rewards || []).map((reward) => reward.leaderboard_id)
    );
  }

  function searchPlayers(value: string) {
    setPlayerSearch(value);

    if (value.trim().length < 2) {
      setSearchResults([]);
      return;
    }

    const results = players
      .filter((player) =>
        player.username.toLowerCase().includes(value.trim().toLowerCase())
      )
      .filter(
        (player) =>
          !selectedPlayers.some((selected) => selected.id === player.id)
      )
      .slice(0, 10);

    setSearchResults(results);
  }

  function addPlayer(player: Player) {
    setSelectedPlayers((current) => [...current, player]);
    setPlayerSearch("");
    setSearchResults([]);
  }

  function removePlayer(playerId: string) {
    setSelectedPlayers((current) =>
      current.filter((player) => player.id !== playerId)
    );
  }

  async function addEntry() {
    if (!selectedTournament) {
      setMessage("Select a tournament first.");
      return;
    }

    if (!form.team_name.trim()) {
      setMessage("Enter a team name.");
      return;
    }

    if (selectedPlayers.length === 0) {
      setMessage("Select at least one MTDP player.");
      return;
    }

    if (!Number.isInteger(form.placement) || form.placement < 1) {
      setMessage("Enter a valid placement starting at 1.");
      return;
    }

    setSaving(true);
    setMessage("");

    const playerNames = selectedPlayers.map((player) => player.username);

    const { data: newEntry, error } = await supabase
      .from("tournament_leaderboards")
      .insert({
        tournament_id: selectedTournament,
        team_name: form.team_name.trim(),
        player_names: playerNames,
        placement: Number(form.placement),
        wins: Number(form.wins),
        eliminations: Number(form.eliminations),
        matches_played: Number(form.matches_played),
        points: Number(form.points),
      })
      .select()
      .single();

    if (error || !newEntry) {
      setMessage(error?.message || "Could not create leaderboard entry.");
      setSaving(false);
      return;
    }

    const playerConnections = selectedPlayers.map((player) => ({
      leaderboard_id: newEntry.id,
      player_id: player.id,
    }));

    const { error: connectionError } = await supabase
      .from("tournament_leaderboard_players")
      .insert(playerConnections);

    if (connectionError) {
      await supabase
        .from("tournament_leaderboards")
        .delete()
        .eq("id", newEntry.id);

      setMessage(
        "Player connections could not be saved. The leaderboard entry was rolled back. " +
          connectionError.message
      );

      setSaving(false);
      return;
    }

    setForm(emptyEntry);
    setSelectedPlayers([]);
    setPlayerSearch("");
    setSearchResults([]);

    setMessage("Leaderboard entry and player connections saved.");

    await loadEntries();
    setSaving(false);
  }

  async function updateEntry(
    id: string,
    field: keyof LeaderboardEntry,
    value: string
  ) {
    if (rewardedIds.includes(id)) {
      setMessage("This result has already awarded rewards and cannot be edited.");
      return;
    }

    const numericFields = [
      "placement",
      "wins",
      "eliminations",
      "matches_played",
      "points",
    ];

    const updatedValue = numericFields.includes(field)
      ? Number(value)
      : value;

    const { error } = await supabase
      .from("tournament_leaderboards")
      .update({ [field]: updatedValue })
      .eq("id", id);

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage("Entry updated.");
    await loadEntries();
  }

  async function updatePlayerNames(id: string, value: string) {
    if (rewardedIds.includes(id)) {
      setMessage("This result has already awarded rewards and cannot be edited.");
      return;
    }

    const names = value
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean);

    const { error } = await supabase
      .from("tournament_leaderboards")
      .update({ player_names: names })
      .eq("id", id);

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage("Player names updated.");
    await loadEntries();
  }

  async function awardRewards(id: string) {
    if (rewardedIds.includes(id)) {
      setMessage("Rewards have already been awarded for this result.");
      return;
    }

    const confirmed = window.confirm(
      "Are you sure the placement and team members are correct? This will permanently award PR and earnings to the linked players."
    );

    if (!confirmed) return;

    setAwardingId(id);
    setMessage("");

    const { data, error } = await supabase.rpc(
      "award_tournament_result",
      {
        p_leaderboard_id: id,
      }
    );

    if (error) {
      setMessage(error.message);
      setAwardingId("");
      return;
    }

    setMessage(
      typeof data === "string"
        ? data
        : "Rewards successfully awarded."
    );

    await loadEntries();
    setAwardingId("");
  }

  async function deleteEntry(id: string) {
    if (rewardedIds.includes(id)) {
      setMessage(
        "This result has already awarded rewards. It cannot be deleted."
      );
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to delete this leaderboard entry?"
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from("tournament_leaderboards")
      .delete()
      .eq("id", id);

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage("Entry deleted.");
    await loadEntries();
  }

  if (loading) {
    return <main style={styles.page}>Loading...</main>;
  }

  if (!authorized) {
    return <main style={styles.page}>Checking access...</main>;
  }

  return (
    <main style={styles.page}>
      <a href="/admin" style={styles.backLink}>
        Back to Admin Dashboard
      </a>

      <h1 style={styles.title}>Leaderboard Manager</h1>

      <p style={styles.subtitle}>
        Add and manage tournament results and player connections.
      </p>

      <section style={styles.card}>
        <h2 style={styles.heading}>Select Tournament</h2>

        <select
          value={selectedTournament}
          onChange={(event) => {
            setSelectedTournament(event.target.value);
            setMessage("");
          }}
          style={styles.input}
        >
          <option value="">Choose a tournament</option>

          {tournaments.map((tournament) => (
            <option key={tournament.id} value={tournament.id}>
              {[
                tournament.name,
                tournament.tournament_date
                  ? new Date(
                      `${tournament.tournament_date}T12:00:00`
                    ).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })
                  : "Date not set",
                tournament.start_time
                  ? new Date(
                      `2000-01-01T${tournament.start_time}`
                    ).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      minute: "2-digit",
                    })
                  : "Time not set",
                tournament.format || "Format not set",
                (tournament.status || "unknown").toUpperCase(),
              ].join(" · ")}
            </option>
          ))}
        </select>
      </section>

      {selectedTournament && (
        <>
          <section style={styles.card}>
            <h2 style={styles.heading}>Add Team Result</h2>

            <div style={styles.formGrid}>
              <label style={styles.field}>
                Team Name
                <input
                  style={styles.input}
                  value={form.team_name}
                  onChange={(event) =>
                    setForm({ ...form, team_name: event.target.value })
                  }
                  placeholder="Enter team name"
                />
              </label>

              <label style={styles.field}>
                Search MTDP Players
                <input
                  style={styles.input}
                  value={playerSearch}
                  onChange={(event) => searchPlayers(event.target.value)}
                  placeholder="Search by MTDP username..."
                />
              </label>
            </div>

            {searchResults.length > 0 && (
              <div style={styles.searchResults}>
                {searchResults.map((player) => (
                  <button
                    key={player.id}
                    type="button"
                    style={styles.searchPlayer}
                    onClick={() => addPlayer(player)}
                  >
                    <span>{player.username}</span>
                    <span style={styles.addText}>+ Add</span>
                  </button>
                ))}
              </div>
            )}

            <div style={styles.selectedPlayers}>
              <h3 style={styles.subheading}>
                Selected Team Members ({selectedPlayers.length})
              </h3>

              {selectedPlayers.length === 0 ? (
                <p style={styles.muted}>
                  Search for players and add them to this team.
                </p>
              ) : (
                selectedPlayers.map((player) => (
                  <div key={player.id} style={styles.playerRow}>
                    <span>{player.username}</span>

                    <button
                      type="button"
                      style={styles.removeButton}
                      onClick={() => removePlayer(player.id)}
                    >
                      Remove
                    </button>
                  </div>
                ))
              )}
            </div>

            <div style={styles.formGrid}>
              <label style={styles.field}>
                Placement
                <input
                  type="number"
                  min="1"
                  style={styles.input}
                  value={form.placement}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      placement: Number(event.target.value),
                    })
                  }
                />
              </label>

              <label style={styles.field}>
                Wins
                <input
                  type="number"
                  min="0"
                  style={styles.input}
                  value={form.wins}
                  onChange={(event) =>
                    setForm({ ...form, wins: Number(event.target.value) })
                  }
                />
              </label>

              <label style={styles.field}>
                Eliminations
                <input
                  type="number"
                  min="0"
                  style={styles.input}
                  value={form.eliminations}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      eliminations: Number(event.target.value),
                    })
                  }
                />
              </label>

              <label style={styles.field}>
                Matches Played
                <input
                  type="number"
                  min="0"
                  style={styles.input}
                  value={form.matches_played}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      matches_played: Number(event.target.value),
                    })
                  }
                />
              </label>

              <label style={styles.field}>
                Total Points
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  style={styles.input}
                  value={form.points}
                  onChange={(event) =>
                    setForm({ ...form, points: Number(event.target.value) })
                  }
                />
              </label>
            </div>

            <button
              onClick={addEntry}
              style={styles.button}
              disabled={saving}
            >
              {saving ? "Saving..." : "Add Result"}
            </button>
          </section>

          <section style={styles.card}>
            <h2 style={styles.heading}>Current Leaderboard</h2>

            {entries.length === 0 ? (
              <p style={styles.muted}>
                No results have been added for this tournament.
              </p>
            ) : (
              <div style={styles.tableWrap}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Place</th>
                      <th style={styles.th}>Team</th>
                      <th style={styles.th}>Players</th>
                      <th style={styles.th}>Wins</th>
                      <th style={styles.th}>Elims</th>
                      <th style={styles.th}>Matches</th>
                      <th style={styles.th}>Points</th>
                      <th style={styles.th}>Rewards</th>
                      <th style={styles.th}>Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {entries.map((entry) => {
                      const alreadyRewarded = rewardedIds.includes(entry.id);

                      return (
                        <tr key={entry.id}>
                          <td style={styles.td}>
                            <input
                              type="number"
                              min="1"
                              style={styles.smallInput}
                              defaultValue={entry.placement}
                              disabled={alreadyRewarded}
                              onBlur={(event) =>
                                updateEntry(
                                  entry.id,
                                  "placement",
                                  event.target.value
                                )
                              }
                            />
                          </td>

                          <td style={styles.td}>
                            <input
                              style={styles.smallInput}
                              defaultValue={entry.team_name}
                              disabled={alreadyRewarded}
                              onBlur={(event) =>
                                updateEntry(
                                  entry.id,
                                  "team_name",
                                  event.target.value
                                )
                              }
                            />
                          </td>

                          <td style={styles.td}>
                            <input
                              style={styles.smallInput}
                              defaultValue={entry.player_names.join(", ")}
                              disabled={alreadyRewarded}
                              onBlur={(event) =>
                                updatePlayerNames(entry.id, event.target.value)
                              }
                            />
                          </td>

                          {(
                            [
                              "wins",
                              "eliminations",
                              "matches_played",
                              "points",
                            ] as const
                          ).map((field) => (
                            <td style={styles.td} key={field}>
                              <input
                                type="number"
                                min="0"
                                style={styles.smallInput}
                                defaultValue={entry[field]}
                                disabled={alreadyRewarded}
                                onBlur={(event) =>
                                  updateEntry(
                                    entry.id,
                                    field,
                                    event.target.value
                                  )
                                }
                              />
                            </td>
                          ))}

                          <td style={styles.td}>
                            {alreadyRewarded ? (
                              <span style={styles.awardedText}>
                                Awarded
                              </span>
                            ) : (
                              <button
                                onClick={() => awardRewards(entry.id)}
                                style={styles.rewardButton}
                                disabled={awardingId === entry.id}
                              >
                                {awardingId === entry.id
                                  ? "Awarding..."
                                  : "Award Rewards"}
                              </button>
                            )}
                          </td>

                          <td style={styles.td}>
                            <button
                              onClick={() => deleteEntry(entry.id)}
                              style={styles.deleteButton}
                              disabled={alreadyRewarded}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {message && <p style={styles.message}>{message}</p>}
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
  backLink: {
    color: "#aaa",
    textDecoration: "none",
  },
  title: {
    fontSize: "38px",
    marginBottom: "8px",
  },
  subtitle: {
    color: "#999",
    marginBottom: "30px",
  },
  card: {
    background: "#111",
    border: "1px solid #292929",
    borderRadius: "10px",
    padding: "25px",
    marginBottom: "22px",
  },
  heading: {
    fontSize: "20px",
    marginTop: 0,
    marginBottom: "20px",
  },
  subheading: {
    fontSize: "15px",
    marginTop: 0,
  },
  formGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
    gap: "16px",
    marginTop: "16px",
  },
  field: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    color: "#bbb",
    fontSize: "13px",
  },
  input: {
    width: "100%",
    boxSizing: "border-box",
    background: "#080808",
    color: "#fff",
    border: "1px solid #383838",
    borderRadius: "6px",
    padding: "12px",
    fontSize: "14px",
  },
  searchResults: {
    background: "#191919",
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
    color: "#fff",
    border: "none",
    borderBottom: "1px solid #333",
    padding: "13px",
    cursor: "pointer",
    textAlign: "left",
  },
  addText: {
    color: "#8BD99B",
  },
  selectedPlayers: {
    background: "#191919",
    border: "1px solid #333",
    borderRadius: "7px",
    padding: "16px",
    marginTop: "20px",
  },
  playerRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    borderTop: "1px solid #333",
    padding: "12px 0",
  },
  removeButton: {
    background: "#351515",
    color: "#ff8888",
    border: "1px solid #743030",
    borderRadius: "5px",
    padding: "7px 10px",
    cursor: "pointer",
  },
  button: {
    background: "#d92323",
    color: "#fff",
    border: "none",
    borderRadius: "6px",
    padding: "13px 22px",
    marginTop: "20px",
    cursor: "pointer",
    fontWeight: "bold",
  },
  rewardButton: {
    background: "#174d2a",
    color: "#b8f5c9",
    border: "1px solid #347c4b",
    borderRadius: "5px",
    padding: "8px 12px",
    cursor: "pointer",
    whiteSpace: "nowrap",
  },
  awardedText: {
    color: "#8bd99b",
    fontWeight: "bold",
  },
  tableWrap: {
    overflowX: "auto",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    minWidth: "1050px",
  },
  th: {
    textAlign: "left",
    color: "#999",
    fontSize: "12px",
    padding: "12px 8px",
    borderBottom: "1px solid #333",
  },
  td: {
    padding: "10px 8px",
    borderBottom: "1px solid #252525",
  },
  smallInput: {
    width: "100%",
    minWidth: "65px",
    boxSizing: "border-box",
    background: "#080808",
    color: "#fff",
    border: "1px solid #333",
    borderRadius: "5px",
    padding: "8px",
  },
  deleteButton: {
    background: "#361111",
    color: "#ff7777",
    border: "1px solid #662222",
    borderRadius: "5px",
    padding: "8px 12px",
    cursor: "pointer",
  },
  muted: {
    color: "#888",
  },
  message: {
    color: "#ff7777",
    marginTop: "15px",
  },
};