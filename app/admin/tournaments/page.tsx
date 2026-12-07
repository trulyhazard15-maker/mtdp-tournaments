"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type PRTier = "regular" | "qualifier" | "heat" | "grand_finals";

type Tournament = {
  id: string;
  name: string;
  description: string | null;
  format: string;
  map_code: string | null;
  tournament_date: string | null;
  start_time: string | null;
  prize_pool: number;
  rules: string[];
  status: string;
  registration_open: boolean;
  pr_tier: PRTier;
};

type Payout = {
  id: string;
  tournament_id: string;
  placement: number;
  payout_per_team: number;
};

type TournamentEditForm = {
  name: string;
  format: string;
  description: string;
  map_code: string;
  tournament_date: string;
  start_time: string;
  prize_pool: string;
  rules: string;
  status: string;
  registration_open: boolean;
  pr_tier: PRTier;
};

const prTierLabels: Record<PRTier, string> = {
  regular: "Regular Cup",
  qualifier: "Major Qualifier",
  heat: "Major Heat",
  grand_finals: "Major Grand Finals",
};

export default function TournamentManagementPage() {
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<TournamentEditForm | null>(null);
  const [editPayoutAmounts, setEditPayoutAmounts] = useState<string[]>([
    "0", "0", "0", "0", "0",
  ]);

  const [name, setName] = useState("");
  const [format, setFormat] = useState("Solo");
  const [description, setDescription] = useState("");
  const [mapCode, setMapCode] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [prizePool, setPrizePool] = useState("0");
  const [rules, setRules] = useState("");
  const [prTier, setPrTier] = useState<PRTier>("regular");

  const [payoutAmounts, setPayoutAmounts] = useState([
    "0", "0", "0", "0", "0",
  ]);

  const allocatedPayout = payoutAmounts.reduce(
    (total, amount) => total + (Number(amount) || 0),
    0
  );

  const remainingPrizePool =
    (Number(prizePool) || 0) - allocatedPayout;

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

    const { data: profile } = await supabase
      .from("profiles")
      .select("is_admin")
      .eq("id", user.id)
      .single();

    if (!profile?.is_admin) {
      setIsAdmin(false);
      setLoading(false);
      return;
    }

    setIsAdmin(true);
    await loadTournaments();
    setLoading(false);
  }

  async function loadTournaments() {
    const { data, error } = await supabase
      .from("tournaments")
      .select("*")
      .order("tournament_date", { ascending: true });

    if (error) {
      setMessage(error.message);
      return;
    }

    const tournamentList = (data || []) as Tournament[];
    setTournaments(tournamentList);

    const { data: payoutData, error: payoutError } = await supabase
      .from("tournament_payouts")
      .select("*");

    if (payoutError) {
      setMessage(payoutError.message);
      return;
    }

    setPayouts((payoutData || []) as Payout[]);
  }

  async function createTournament(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setMessage("");

    if (allocatedPayout > Number(prizePool)) {
      setMessage("Your payouts cannot be greater than the prize pool.");
      setSaving(false);
      return;
    }

    const { data: tournament, error } = await supabase
      .from("tournaments")
      .insert({
        name,
        format,
        description,
        map_code: mapCode || null,
        tournament_date: date || null,
        start_time: time || null,
        prize_pool: Number(prizePool),
        pr_tier: prTier,
        rules: rules
          .split("\n")
          .map((rule) => rule.trim())
          .filter(Boolean),
      })
      .select()
      .single();

    if (error) {
      setMessage(error.message);
      setSaving(false);
      return;
    }

    const payoutRows = payoutAmounts
      .map((amount, index) => ({
        tournament_id: tournament.id,
        placement: index + 1,
        payout_per_team: Number(amount) || 0,
      }))
      .filter((payout) => payout.payout_per_team > 0);

    if (payoutRows.length > 0) {
      const { error: payoutError } = await supabase
        .from("tournament_payouts")
        .insert(payoutRows);

      if (payoutError) {
        setMessage(
          "Tournament created, but payouts could not be saved: " +
            payoutError.message
        );
        await loadTournaments();
        setSaving(false);
        return;
      }
    }

    setMessage("Tournament and payouts created successfully.");

    setName("");
    setFormat("Solo");
    setDescription("");
    setMapCode("");
    setDate("");
    setTime("");
    setPrizePool("0");
    setRules("");
    setPrTier("regular");
    setPayoutAmounts(["0", "0", "0", "0", "0"]);

    await loadTournaments();
    setSaving(false);
  }

  async function updateTournament(
    id: string,
    changes: Partial<Tournament>
  ) {
    const { error } = await supabase
      .from("tournaments")
      .update(changes)
      .eq("id", id);

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage("Tournament updated.");
    await loadTournaments();
  }

  function beginEditing(tournament: Tournament) {
    const currentPayouts = payouts
      .filter((payout) => payout.tournament_id === tournament.id)
      .sort((a, b) => a.placement - b.placement);

    setEditingId(tournament.id);
    setEditForm({
      name: tournament.name || "",
      format: tournament.format || "Solo",
      description: tournament.description || "",
      map_code: tournament.map_code || "",
      tournament_date: tournament.tournament_date || "",
      start_time: tournament.start_time || "",
      prize_pool: String(tournament.prize_pool ?? 0),
      rules: (tournament.rules || []).join("\n"),
      status: tournament.status || "upcoming",
      registration_open: Boolean(tournament.registration_open),
      pr_tier: tournament.pr_tier || "regular",
    });

    const amounts = ["0", "0", "0", "0", "0"];
    currentPayouts.forEach((payout) => {
      if (payout.placement >= 1 && payout.placement <= 5) {
        amounts[payout.placement - 1] = String(payout.payout_per_team);
      }
    });
    setEditPayoutAmounts(amounts);
    setMessage("");
  }

  function cancelEditing() {
    setEditingId(null);
    setEditForm(null);
    setEditPayoutAmounts(["0", "0", "0", "0", "0"]);
  }

  async function saveTournamentEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingId || !editForm || saving) return;

    const editAllocatedPayout = editPayoutAmounts.reduce(
      (total, amount) => total + (Number(amount) || 0),
      0
    );
    const editPrizePool = Number(editForm.prize_pool);

    if (!editForm.name.trim()) {
      setMessage("Tournament name is required.");
      return;
    }

    if (!Number.isFinite(editPrizePool) || editPrizePool < 0) {
      setMessage("Enter a valid prize pool amount.");
      return;
    }

    if (editAllocatedPayout > editPrizePool) {
      setMessage("Your payouts cannot be greater than the prize pool.");
      return;
    }

    setSaving(true);
    setMessage("");

    const { error: tournamentError } = await supabase
      .from("tournaments")
      .update({
        name: editForm.name.trim(),
        format: editForm.format,
        description: editForm.description.trim() || null,
        map_code: editForm.map_code.trim() || null,
        tournament_date: editForm.tournament_date || null,
        start_time: editForm.start_time || null,
        prize_pool: editPrizePool,
        rules: editForm.rules
          .split("\n")
          .map((rule) => rule.trim())
          .filter(Boolean),
        status: editForm.status,
        registration_open: editForm.registration_open,
        pr_tier: editForm.pr_tier,
      })
      .eq("id", editingId);

    if (tournamentError) {
      setMessage(tournamentError.message);
      setSaving(false);
      return;
    }

    const existingPayouts = payouts.filter(
      (payout) => payout.tournament_id === editingId
    );
    const desiredPayouts = editPayoutAmounts
      .map((amount, index) => ({
        placement: index + 1,
        payout_per_team: Number(amount) || 0,
      }))
      .filter((payout) => payout.payout_per_team > 0);

    for (const desired of desiredPayouts) {
      const existing = existingPayouts.find(
        (payout) => payout.placement === desired.placement
      );

      const result = existing
        ? await supabase
            .from("tournament_payouts")
            .update({ payout_per_team: desired.payout_per_team })
            .eq("id", existing.id)
        : await supabase.from("tournament_payouts").insert({
            tournament_id: editingId,
            placement: desired.placement,
            payout_per_team: desired.payout_per_team,
          });

      if (result.error) {
        setMessage(
          "Tournament details were saved, but a payout could not be updated: " +
            result.error.message
        );
        await loadTournaments();
        setSaving(false);
        return;
      }
    }

    const desiredPlacements = new Set(
      desiredPayouts.map((payout) => payout.placement)
    );
    const payoutsToRemove = existingPayouts.filter(
      (payout) => !desiredPlacements.has(payout.placement)
    );

    for (const payout of payoutsToRemove) {
      const { error } = await supabase
        .from("tournament_payouts")
        .delete()
        .eq("id", payout.id);

      if (error) {
        setMessage(
          "Tournament details were saved, but an old payout could not be removed: " +
            error.message
        );
        await loadTournaments();
        setSaving(false);
        return;
      }
    }

    setMessage("Tournament updated successfully.");
    cancelEditing();
    await loadTournaments();
    setSaving(false);
  }

  async function deleteTournament(id: string) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this tournament?"
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from("tournaments")
      .delete()
      .eq("id", id);

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage("Tournament deleted.");
    await loadTournaments();
  }

  if (loading) {
    return (
      <main style={styles.page}>
        <p>Loading tournament manager...</p>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main style={styles.page}>
        <h1>Access Denied</h1>
        <p>You do not have permission to manage tournaments.</p>
        <a href="/admin" style={styles.link}>
          Return to Admin Dashboard
        </a>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <div style={styles.header}>
        <div>
          <p style={styles.eyebrow}>MTDP ADMINISTRATION</p>
          <h1 style={styles.title}>Tournament Management</h1>
          <p style={styles.subtitle}>
            Create, organize, and manage MTDP competitions.
          </p>
        </div>

        <a href="/admin" style={styles.backButton}>
          Back to Admin
        </a>
      </div>

      {message && <div style={styles.message}>{message}</div>}

      <section style={styles.section}>
        <h2 style={styles.sectionTitle}>Create Tournament</h2>

        <form onSubmit={createTournament} style={styles.form}>
          <label style={styles.label}>
            Tournament Name
            <input
              style={styles.input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Example: Solo Cup Endgame"
              required
            />
          </label>

          <label style={styles.label}>
            Tournament Format
            <select
              style={styles.input}
              value={format}
              onChange={(e) => setFormat(e.target.value)}
            >
              <option value="Solo">Solo</option>
              <option value="Duo">Duo</option>
              <option value="Trio">Trio</option>
              <option value="Squad">Squad</option>
            </select>
          </label>

          <label style={styles.label}>
            PR Tier
            <select
              style={styles.input}
              value={prTier}
              onChange={(e) => setPrTier(e.target.value as PRTier)}
            >
              <option value="regular">Regular Cup - 1x PR</option>
              <option value="qualifier">Major Qualifier - 1.5x PR</option>
              <option value="heat">Major Heat - 2x PR</option>
              <option value="grand_finals">Major Grand Finals - 3x PR</option>
            </select>
            <span style={styles.hint}>
              This determines how much PR players earn from their placement.
            </span>
          </label>

          <label style={styles.label}>
            Tournament Description
            <textarea
              style={styles.textarea}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain how the tournament works..."
            />
          </label>

          <div style={styles.twoColumns}>
            <label style={styles.label}>
              Tournament Date
              <input
                type="date"
                style={styles.input}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>

            <label style={styles.label}>
              Start Time
              <input
                type="time"
                style={styles.input}
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </label>
          </div>

          <div style={styles.twoColumns}>
            <label style={styles.label}>
              Total Prize Pool ($)
              <input
                type="number"
                min="0"
                step="0.01"
                style={styles.input}
                value={prizePool}
                onChange={(e) => setPrizePool(e.target.value)}
                required
              />
            </label>

            <label style={styles.label}>
              Map Code
              <input
                style={styles.input}
                value={mapCode}
                onChange={(e) => setMapCode(e.target.value)}
                placeholder="Example: 5075-1953-0397"
              />
            </label>
          </div>

          <div style={styles.payoutSection}>
            <h3 style={styles.payoutTitle}>Team Payouts</h3>
            <p style={styles.hint}>
              Enter the total amount the entire team receives for each
              placement. Leave a field at 0 if that placement has no payout.
            </p>

            {payoutAmounts.map((amount, index) => (
              <label key={index} style={styles.label}>
                {index + 1}
                {index === 0 ? "st" : index === 1 ? "nd" : index === 2 ? "rd" : "th"}{" "}
                Place Payout ($)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  style={styles.input}
                  value={amount}
                  onChange={(e) => {
                    const updated = [...payoutAmounts];
                    updated[index] = e.target.value;
                    setPayoutAmounts(updated);
                  }}
                />
              </label>
            ))}

            <div style={styles.payoutSummary}>
              <div>
                <span style={styles.summaryLabel}>Total prize pool</span>
                <strong>${(Number(prizePool) || 0).toFixed(2)}</strong>
              </div>
              <div>
                <span style={styles.summaryLabel}>Payouts assigned</span>
                <strong>${allocatedPayout.toFixed(2)}</strong>
              </div>
              <div>
                <span style={styles.summaryLabel}>Remaining</span>
                <strong
                  style={{
                    color:
                      remainingPrizePool < 0 ? "#ff7777" : "#8bd99b",
                  }}
                >
                  ${remainingPrizePool.toFixed(2)}
                </strong>
              </div>
            </div>

            {remainingPrizePool < 0 && (
              <p style={styles.warning}>
                Your assigned payouts are greater than the prize pool.
              </p>
            )}
          </div>

          <label style={styles.label}>
            Tournament Rules
            <textarea
              style={styles.textarea}
              value={rules}
              onChange={(e) => setRules(e.target.value)}
              placeholder={"Default Skin Required\nAnonymous OFF\nNo Backing Out"}
            />
            <span style={styles.hint}>
              Put each rule on a separate line.
            </span>
          </label>

          <button
            type="submit"
            disabled={saving || remainingPrizePool < 0}
            style={{
              ...styles.createButton,
              opacity:
                saving || remainingPrizePool < 0 ? 0.5 : 1,
            }}
          >
            {saving ? "Creating..." : "Create Tournament"}
          </button>
        </form>
      </section>

      <section style={styles.section}>
        <div style={styles.listHeader}>
          <h2 style={styles.sectionTitle}>All Tournaments</h2>
          <span style={styles.count}>
            {tournaments.length} tournaments
          </span>
        </div>

        {tournaments.length === 0 ? (
          <p style={styles.empty}>
            No tournaments have been created yet.
          </p>
        ) : (
          <div style={styles.tournamentList}>
            {tournaments.map((tournament) => {
              const tournamentPayouts = payouts
                .filter((p) => p.tournament_id === tournament.id)
                .sort((a, b) => a.placement - b.placement);

              const currentTier = tournament.pr_tier || "regular";

              return (
                <article
                  key={tournament.id}
                  style={styles.tournamentCard}
                >
                  <div style={styles.cardTop}>
                    <div>
                      <h3 style={styles.tournamentName}>
                        {tournament.name}
                      </h3>
                      <p style={styles.cardSubtitle}>
                        {tournament.format} · $
                        {Number(tournament.prize_pool).toFixed(2)} prize pool
                      </p>
                    </div>

                    <span style={styles.status}>
                      {tournament.status.toUpperCase()}
                    </span>
                  </div>

                  <p style={styles.cardDetails}>
                    Date: {tournament.tournament_date || "Not set"}
                    {" · "}
                    Time: {tournament.start_time || "Not set"}
                  </p>

                  <p style={styles.cardDetails}>
                    Map Code: {tournament.map_code || "Not set"}
                  </p>

                  <div style={styles.savedPayouts}>
                    <strong>Team Payouts</strong>
                    {tournamentPayouts.length === 0 ? (
                      <p style={styles.cardDetails}>
                        No placement payouts set.
                      </p>
                    ) : (
                      tournamentPayouts.map((payout) => (
                        <p key={payout.id} style={styles.cardDetails}>
                          {payout.placement}
                          {payout.placement === 1
                            ? "st"
                            : payout.placement === 2
                            ? "nd"
                            : payout.placement === 3
                            ? "rd"
                            : "th"}{" "}
                          Place: ${Number(payout.payout_per_team).toFixed(2)}
                        </p>
                      ))
                    )}
                  </div>

                  {editingId === tournament.id && editForm && (
                    <form onSubmit={saveTournamentEdit} style={styles.editForm}>
                      <h4 style={styles.editTitle}>Edit Tournament</h4>

                      <label style={styles.label}>
                        Tournament Name
                        <input
                          style={styles.input}
                          value={editForm.name}
                          onChange={(e) =>
                            setEditForm({ ...editForm, name: e.target.value })
                          }
                          required
                        />
                      </label>

                      <div style={styles.twoColumns}>
                        <label style={styles.label}>
                          Format
                          <select
                            style={styles.input}
                            value={editForm.format}
                            onChange={(e) =>
                              setEditForm({ ...editForm, format: e.target.value })
                            }
                          >
                            <option value="Solo">Solo</option>
                            <option value="Duo">Duo</option>
                            <option value="Trio">Trio</option>
                            <option value="Squad">Squad</option>
                          </select>
                        </label>

                        <label style={styles.label}>
                          PR Tier
                          <select
                            style={styles.input}
                            value={editForm.pr_tier}
                            onChange={(e) =>
                              setEditForm({
                                ...editForm,
                                pr_tier: e.target.value as PRTier,
                              })
                            }
                          >
                            <option value="regular">Regular Cup - 1x PR</option>
                            <option value="qualifier">Major Qualifier - 1.5x PR</option>
                            <option value="heat">Major Heat - 2x PR</option>
                            <option value="grand_finals">Major Grand Finals - 3x PR</option>
                          </select>
                        </label>
                      </div>

                      <label style={styles.label}>
                        Description
                        <textarea
                          style={styles.textarea}
                          value={editForm.description}
                          onChange={(e) =>
                            setEditForm({ ...editForm, description: e.target.value })
                          }
                        />
                      </label>

                      <div style={styles.twoColumns}>
                        <label style={styles.label}>
                          Tournament Date
                          <input
                            type="date"
                            style={styles.input}
                            value={editForm.tournament_date}
                            onChange={(e) =>
                              setEditForm({ ...editForm, tournament_date: e.target.value })
                            }
                          />
                        </label>
                        <label style={styles.label}>
                          Start Time
                          <input
                            type="time"
                            style={styles.input}
                            value={editForm.start_time}
                            onChange={(e) =>
                              setEditForm({ ...editForm, start_time: e.target.value })
                            }
                          />
                        </label>
                      </div>

                      <div style={styles.twoColumns}>
                        <label style={styles.label}>
                          Prize Pool ($)
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            style={styles.input}
                            value={editForm.prize_pool}
                            onChange={(e) =>
                              setEditForm({ ...editForm, prize_pool: e.target.value })
                            }
                            required
                          />
                        </label>
                        <label style={styles.label}>
                          Map Code
                          <input
                            style={styles.input}
                            value={editForm.map_code}
                            onChange={(e) =>
                              setEditForm({ ...editForm, map_code: e.target.value })
                            }
                          />
                        </label>
                      </div>

                      <div style={styles.twoColumns}>
                        <label style={styles.label}>
                          Tournament Status
                          <select
                            style={styles.input}
                            value={editForm.status}
                            onChange={(e) =>
                              setEditForm({ ...editForm, status: e.target.value })
                            }
                          >
                            <option value="upcoming">Upcoming</option>
                            <option value="live">Live</option>
                            <option value="completed">Completed</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </label>
                        <label style={styles.registrationLabel}>
                          <input
                            type="checkbox"
                            checked={editForm.registration_open}
                            onChange={(e) =>
                              setEditForm({
                                ...editForm,
                                registration_open: e.target.checked,
                              })
                            }
                          />
                          Registration Open
                        </label>
                      </div>

                      <label style={styles.label}>
                        Tournament Rules
                        <textarea
                          style={styles.textarea}
                          value={editForm.rules}
                          onChange={(e) =>
                            setEditForm({ ...editForm, rules: e.target.value })
                          }
                          placeholder="Put each rule on a separate line"
                        />
                      </label>

                      <div style={styles.payoutSection}>
                        <h4 style={styles.payoutTitle}>Team Payouts</h4>
                        <p style={styles.hint}>
                          These amounts are paid to the entire team for each placement.
                        </p>
                        {editPayoutAmounts.map((amount, index) => (
                          <label key={index} style={styles.label}>
                            {index + 1}
                            {index === 0 ? "st" : index === 1 ? "nd" : index === 2 ? "rd" : "th"} Place Payout ($)
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              style={styles.input}
                              value={amount}
                              onChange={(e) => {
                                const updated = [...editPayoutAmounts];
                                updated[index] = e.target.value;
                                setEditPayoutAmounts(updated);
                              }}
                            />
                          </label>
                        ))}
                        <p style={styles.hint}>
                          Assigned payouts: ${editPayoutAmounts.reduce(
                            (total, amount) => total + (Number(amount) || 0), 0
                          ).toFixed(2)} / ${((Number(editForm.prize_pool) || 0)).toFixed(2)}
                        </p>
                      </div>

                      <div style={styles.editActions}>
                        <button type="submit" disabled={saving} style={styles.createButton}>
                          {saving ? "Saving Changes..." : "Save Changes"}
                        </button>
                        <button type="button" onClick={cancelEditing} style={styles.cancelButton}>
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  <div style={styles.cardControls}>
                    <label style={styles.controlLabel}>
                      PR Tier
                      <select
                        style={styles.smallInput}
                        value={currentTier}
                        onChange={(e) =>
                          updateTournament(tournament.id, {
                            pr_tier: e.target.value as PRTier,
                          })
                        }
                      >
                        <option value="regular">Regular Cup - 1x</option>
                        <option value="qualifier">Major Qualifier - 1.5x</option>
                        <option value="heat">Major Heat - 2x</option>
                        <option value="grand_finals">Grand Finals - 3x</option>
                      </select>
                    </label>

                    <label style={styles.controlLabel}>
                      Status
                      <select
                        style={styles.smallInput}
                        value={tournament.status}
                        onChange={(e) =>
                          updateTournament(tournament.id, {
                            status: e.target.value,
                          })
                        }
                      >
                        <option value="upcoming">Upcoming</option>
                        <option value="live">Live</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </label>

                    <label style={styles.registrationLabel}>
                      <input
                        type="checkbox"
                        checked={tournament.registration_open}
                        onChange={(e) =>
                          updateTournament(tournament.id, {
                            registration_open: e.target.checked,
                          })
                        }
                      />
                      Registration Open
                    </label>

                    <button
                      type="button"
                      onClick={() => beginEditing(tournament)}
                      style={styles.editButton}
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteTournament(tournament.id)}
                      style={styles.deleteButton}
                    >
                      Delete
                    </button>
                  </div>

                  <p style={styles.cardDetails}>
                    Current PR Tier: {prTierLabels[currentTier]}
                  </p>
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
    gap: "20px",
    flexWrap: "wrap",
    marginBottom: "35px",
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
    margin: 0,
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
  section: {
    background: "#111",
    border: "1px solid #292929",
    borderRadius: "10px",
    padding: "25px",
    marginBottom: "25px",
  },
  sectionTitle: {
    fontSize: "20px",
    margin: "0 0 22px",
  },
  form: {
    display: "flex",
    flexDirection: "column",
    gap: "18px",
    maxWidth: "800px",
  },
  label: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    color: "#ddd",
    fontSize: "13px",
    fontWeight: "bold",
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
  textarea: {
    background: "#1c1c1c",
    border: "1px solid #383838",
    borderRadius: "6px",
    padding: "12px",
    color: "#fff",
    minHeight: "100px",
    resize: "vertical",
    fontFamily: "Arial, sans-serif",
  },
  twoColumns: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
    gap: "18px",
  },
  hint: {
    color: "#777",
    fontSize: "11px",
    fontWeight: "normal",
  },
  payoutSection: {
    background: "#191919",
    border: "1px solid #333",
    borderRadius: "8px",
    padding: "18px",
    display: "flex",
    flexDirection: "column",
    gap: "14px",
  },
  payoutTitle: {
    margin: 0,
    fontSize: "16px",
  },
  payoutSummary: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
    gap: "12px",
    padding: "15px",
    background: "#101010",
    borderRadius: "6px",
  },
  summaryLabel: {
    display: "block",
    color: "#999",
    fontSize: "11px",
    marginBottom: "6px",
  },
  warning: {
    color: "#ff7777",
    fontSize: "12px",
    margin: 0,
  },
  createButton: {
    background: "#C92828",
    border: "none",
    borderRadius: "6px",
    color: "#fff",
    padding: "14px",
    fontWeight: "bold",
    cursor: "pointer",
    marginTop: "5px",
  },
  message: {
    background: "#202020",
    border: "1px solid #444",
    borderRadius: "6px",
    padding: "14px",
    marginBottom: "20px",
    color: "#eee",
  },
  listHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
  },
  count: {
    color: "#999",
    fontSize: "13px",
  },
  empty: {
    color: "#888",
  },
  tournamentList: {
    display: "flex",
    flexDirection: "column",
    gap: "15px",
  },
  tournamentCard: {
    background: "#191919",
    border: "1px solid #333",
    borderRadius: "8px",
    padding: "20px",
  },
  cardTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "15px",
    flexWrap: "wrap",
  },
  tournamentName: {
    margin: "0 0 7px",
    fontSize: "18px",
  },
  cardSubtitle: {
    color: "#aaa",
    fontSize: "13px",
    margin: 0,
  },
  status: {
    color: "#ff7777",
    background: "#351515",
    padding: "6px 10px",
    borderRadius: "4px",
    fontSize: "10px",
    fontWeight: "bold",
  },
  cardDetails: {
    color: "#999",
    fontSize: "13px",
    margin: "8px 0",
  },
  savedPayouts: {
    borderTop: "1px solid #333",
    paddingTop: "12px",
    marginTop: "12px",
    color: "#ddd",
    fontSize: "13px",
  },
  cardControls: {
    display: "flex",
    alignItems: "center",
    gap: "18px",
    flexWrap: "wrap",
    borderTop: "1px solid #333",
    paddingTop: "15px",
    marginTop: "15px",
  },
  controlLabel: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    color: "#aaa",
    fontSize: "12px",
  },
  smallInput: {
    background: "#252525",
    color: "#fff",
    border: "1px solid #444",
    borderRadius: "5px",
    padding: "8px",
  },
  registrationLabel: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    color: "#ddd",
    fontSize: "12px",
  },
  editForm: {
    background: "#101010",
    border: "1px solid #493030",
    borderRadius: "8px",
    padding: "20px",
    marginTop: "18px",
    display: "flex",
    flexDirection: "column",
    gap: "16px",
  },
  editTitle: {
    margin: 0,
    color: "#fff",
    fontSize: "16px",
  },
  editActions: {
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
  },
  editButton: {
    background: "#252525",
    border: "1px solid #555",
    color: "#fff",
    padding: "9px 13px",
    borderRadius: "5px",
    cursor: "pointer",
  },
  cancelButton: {
    background: "#252525",
    border: "1px solid #555",
    color: "#ddd",
    padding: "12px 18px",
    borderRadius: "6px",
    cursor: "pointer",
  },
  deleteButton: {
    background: "#351515",
    border: "1px solid #743030",
    color: "#ff8888",
    padding: "9px 13px",
    borderRadius: "5px",
    cursor: "pointer",
  },
};