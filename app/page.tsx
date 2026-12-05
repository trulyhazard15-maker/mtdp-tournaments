"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Stats = {
  upcomingTournaments: number;
  registeredPlayers: number;
  totalPrizeMoney: number;
};

export default function Home() {
  const supabase = createClient();

  const [stats, setStats] = useState<Stats>({
    upcomingTournaments: 0,
    registeredPlayers: 0,
    totalPrizeMoney: 0,
  });

  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    loadStats();
  }, []);

  async function loadStats() {
    setLoading(true);
    setMessage("");

    // Get accepted registrations and their team members.
    const { data: registrations, error: playerError } = await supabase
      .from("tournament_registrations")
      .select(`
        captain_id,
        tournament_registration_members (
          player_id
        )
      `)
      .eq("status", "accepted");

    if (playerError) {
      setMessage(playerError.message);
      setLoading(false);
      return;
    }

    // Count each player only once, including team captains.
    const playerIds = new Set<string>();

    (registrations || []).forEach((registration) => {
      if (registration.captain_id) {
        playerIds.add(registration.captain_id);
      }

      (registration.tournament_registration_members || []).forEach(
        (member) => {
          if (member.player_id) {
            playerIds.add(member.player_id);
          }
        }
      );
    });

    const { data: tournaments, error: tournamentError } = await supabase
      .from("tournaments")
      .select("status, prize_pool");

    if (tournamentError) {
      setMessage(tournamentError.message);
      setLoading(false);
      return;
    }

    const upcoming = (tournaments || []).filter(
      (tournament) =>
        !["completed", "cancelled"].includes(
          (tournament.status || "").toLowerCase()
        )
    );

    const totalPrizeMoney = upcoming.reduce(
      (total, tournament) =>
        total + Number(tournament.prize_pool || 0),
      0
    );

    setStats({
      upcomingTournaments: upcoming.length,
      registeredPlayers: playerIds.size,
      totalPrizeMoney,
    });

    setLoading(false);
  }

  return (
    <div className="content">
      <p className="subtitle">WELCOME TO THE COMPETITION</p>

      <h1>
        FORTNITE
        <br />
        <span>Customs.</span>
      </h1>

      <p className="description">
        Compete against the best players for money.
        Climb the rankings and make your name known.
      </p>

      <Link href="/tournaments" className="primary-button">
        REGISTER NOW ↗
      </Link>

      <div className="stats">
        <div className="stat-card">
          <p>UPCOMING TOURNAMENTS</p>
          <h2>
            {loading
              ? "..."
              : stats.upcomingTournaments.toString().padStart(2, "0")}
          </h2>
        </div>

        <div className="stat-card">
          <p>REGISTERED PLAYERS</p>
          <h2>
            {loading
              ? "..."
              : stats.registeredPlayers.toLocaleString()}
          </h2>
        </div>

        <div className="stat-card">
          <p>UPCOMING PRIZE MONEY</p>
          <h2>
            {loading
              ? "..."
              : `$${stats.totalPrizeMoney.toLocaleString()}`}
          </h2>
        </div>
      </div>

      {message && (
        <p className="description">{message}</p>
      )}

      <div style={{ marginTop: "35px" }}>
        <Link href="/schedule" className="event-button">
          VIEW TOURNAMENT SCHEDULE
        </Link>
      </div>
    </div>
  );
}