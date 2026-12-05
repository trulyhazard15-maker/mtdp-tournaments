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
  rules: string[] | null;
  status: string;
  registration_open: boolean;
};

export default function Schedule() {
  const supabase = createClient();

  const [events, setEvents] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [firstEvent, setFirstEvent] = useState(0);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  // Start with December 2026 to avoid the Next.js prerender error.
  const [month, setMonth] = useState(new Date(2026, 11, 1));

  useEffect(() => {
    loadTournaments();
  }, []);

  async function loadTournaments() {
    setLoading(true);
    setMessage("");

    const { data, error } = await supabase
      .from("tournaments")
      .select(
        "id, name, format, tournament_date, start_time, prize_pool, description, rules, status, registration_open"
      )
      .order("tournament_date", { ascending: true });

    if (error) {
      setMessage(error.message);
      setLoading(false);
      return;
    }

    setEvents((data || []) as Tournament[]);
    setLoading(false);
  }

  const year = month.getFullYear();
  const monthIndex = month.getMonth();

  const monthName = month.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const monthEvents = events.filter((event) => {
    if (!event.tournament_date) return false;

    const date = new Date(`${event.tournament_date}T12:00:00`);

    return (
      date.getFullYear() === year &&
      date.getMonth() === monthIndex
    );
  });

  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const firstWeekday =
    (new Date(year, monthIndex, 1).getDay() + 6) % 7;

  const days = Array.from(
    { length: daysInMonth },
    (_, index) => index + 1
  );

  const selectedEvents = monthEvents.filter((event) => {
    if (!event.tournament_date || selectedDay === null) return false;

    return (
      new Date(`${event.tournament_date}T12:00:00`).getDate() ===
      selectedDay
    );
  });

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

    date.setHours(Number(hours), Number(minutes || 0), 0, 0);

    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  function getStatus(status: string) {
    return status.toLowerCase() === "completed"
      ? "COMPLETED"
      : status.toUpperCase();
  }

  function getEventType(format: string) {
    const value = format.toLowerCase();

    if (value.includes("reload")) return "reload";

    if (
      value.includes("major") ||
      value.includes("qualifier") ||
      value.includes("heat") ||
      value.includes("final")
    ) {
      return "major";
    }

    return "endgame";
  }

  function changeEvents(direction: number) {
    setFirstEvent((current) =>
      Math.max(
        0,
        Math.min(Math.max(monthEvents.length - 3, 0), current + direction)
      )
    );
  }

  function changeMonth(direction: number) {
    setMonth(new Date(year, monthIndex + direction, 1));
    setSelectedDay(null);
    setFirstEvent(0);
  }

  function viewEvent(event: Tournament) {
    if (!event.tournament_date) return;

    const date = new Date(`${event.tournament_date}T12:00:00`);

    setSelectedDay(date.getDate());

    const index = monthEvents.findIndex((item) => item.id === event.id);

    if (index >= 0) {
      setFirstEvent(
        Math.min(
          Math.max(index - 1, 0),
          Math.max(monthEvents.length - 3, 0)
        )
      );
    }
  }

  if (loading) {
    return (
      <div className="schedule-page">
        <p className="description">Loading tournament schedule...</p>
      </div>
    );
  }

  return (
    <div className="schedule-page">
      <div className="schedule-heading">
        <div>
          <p className="subtitle">MTDP COMPETITIVE SERIES</p>

          <h1>
            {month.toLocaleDateString("en-US", {
              month: "long",
            }).toUpperCase()}{" "}
            <span>{year}.</span>
          </h1>

          <p className="description">
            Explore every tournament, check the prize pools, and review the rules before competing.
          </p>
        </div>

        <div className="schedule-count">
          <strong>{monthEvents.length.toString().padStart(2, "0")}</strong>
          <span>EVENTS THIS MONTH</span>
        </div>
      </div>

      {message && (
        <p className="description">{message}</p>
      )}

      <div className="event-section">
        <div className="section-heading">
          <div>
            <p className="subtitle">THE COMPETITION</p>
            <h2>FEATURED EVENTS</h2>
          </div>

          <div className="carousel-controls">
            <button
              onClick={() => changeEvents(-1)}
              disabled={firstEvent === 0}
              aria-label="Previous events"
            >
              &#8592;
            </button>

            <button
              onClick={() => changeEvents(1)}
              disabled={firstEvent >= monthEvents.length - 3}
              aria-label="Next events"
            >
              &#8594;
            </button>
          </div>
        </div>

        {monthEvents.length > 0 ? (
          <>
            <div className="event-grid">
              {monthEvents
                .slice(firstEvent, firstEvent + 3)
                .map((event) => (
                  <article
                    className={`event-card ${getEventType(event.format)} ${
                      getStatus(event.status) === "COMPLETED"
                        ? "completed-card"
                        : ""
                    }`}
                    key={event.id}
                  >
                    <div className="event-card-top">
                      <span>MTDP</span>

                      <span
                        className={`event-status ${
                          getStatus(event.status) === "COMPLETED"
                            ? "completed-status"
                            : ""
                        }`}
                      >
                        {getStatus(event.status)}
                      </span>
                    </div>

                    <div className="event-card-info">
                      <p>
                        {formatDate(event.tournament_date).toUpperCase()}
                      </p>

                      <h3>{event.name}</h3>

                      <div className="event-tags">
                        <span>{event.format}</span>
                        <span>{formatTime(event.start_time)}</span>
                      </div>

                      <div className="event-prize-preview">
                        <span>PRIZE POOL</span>
                        <strong>
                          ${Number(event.prize_pool || 0).toLocaleString()}
                        </strong>
                      </div>
                    </div>

                    <button
                      className="event-button"
                      onClick={() => viewEvent(event)}
                    >
                      VIEW DETAILS
                    </button>
                  </article>
                ))}
            </div>

            <p className="carousel-position">
              SHOWING {firstEvent + 1}–
              {Math.min(firstEvent + 3, monthEvents.length)} OF{" "}
              {monthEvents.length} EVENTS
            </p>
          </>
        ) : (
          <p className="description no-event">
            No tournaments scheduled for this month.
          </p>
        )}
      </div>

      <div className="calendar-section">
        <div className="section-heading">
          <div>
            <p className="subtitle">EVENT TRACKER</p>
            <h2>MONTHLY CALENDAR</h2>
          </div>

          <div className="carousel-controls">
            <button
              onClick={() => changeMonth(-1)}
              aria-label="Previous month"
            >
              &#8592;
            </button>

            <span className="calendar-month">
              {monthName.toUpperCase()}
            </span>

            <button
              onClick={() => changeMonth(1)}
              aria-label="Next month"
            >
              &#8594;
            </button>
          </div>
        </div>

        <div className="calendar-grid">
          {["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map((day) => (
            <div className="calendar-weekday" key={day}>
              {day}
            </div>
          ))}

          {Array.from({ length: firstWeekday }, (_, index) => (
            <div className="calendar-empty" key={`empty-${index}`} />
          ))}

          {days.map((day) => {
            const dayEvents = monthEvents.filter((event) => {
              if (!event.tournament_date) return false;

              return (
                new Date(`${event.tournament_date}T12:00:00`).getDate() ===
                day
              );
            });

            const completed =
              dayEvents.length > 0 &&
              dayEvents.every(
                (event) => getStatus(event.status) === "COMPLETED"
              );

            return (
              <button
                key={day}
                className={`calendar-day ${
                  selectedDay === day ? "active-day" : ""
                } ${dayEvents.length ? "has-event" : ""} ${
                  completed ? "completed-day" : ""
                }`}
                onClick={() => setSelectedDay(day)}
              >
                <span className="calendar-number">{day}</span>

                {dayEvents.length > 0 && (
                  <>
                    <span className="calendar-event-count">
                      {completed ? "Completed" : "Tournament"}
                    </span>

                    <span className="calendar-dot" />
                  </>
                )}
              </button>
            );
          })}
        </div>

        <div className="selected-date">
          <p className="subtitle">
            {selectedEvents.length ? "EVENT DETAILS" : "SELECTED DATE"}
            {selectedDay !== null
              ? ` · ${monthName.toUpperCase()} ${selectedDay}`
              : ""}
          </p>

          {selectedDay === null ? (
            <p className="description no-event">
              Select a date on the calendar to view its tournaments.
            </p>
          ) : selectedEvents.length > 0 ? (
            selectedEvents.map((event) => (
              <div className="selected-event" key={event.id}>
                <div className="selected-event-main">
                  <div className="selected-event-title">
                    <h3>{event.name}</h3>

                    <span
                      className={`detail-status ${
                        getStatus(event.status) === "COMPLETED"
                          ? "completed-status"
                          : ""
                      }`}
                    >
                      {getStatus(event.status)}
                    </span>
                  </div>

                  <p>
                    {formatDate(event.tournament_date)} ·{" "}
                    {formatTime(event.start_time)} · {event.format}
                  </p>

                  <div className="detail-prize">
                    <span>TOTAL PRIZE POOL</span>
                    <strong>
                      ${Number(event.prize_pool || 0).toLocaleString()}
                    </strong>
                  </div>

                  {event.description && (
                    <p className="prize-description">
                      {event.description}
                    </p>
                  )}

                  <div className="rules-block">
                    <h4>TOURNAMENT RULES</h4>

                    {event.rules && event.rules.length > 0 ? (
                      <ul>
                        {event.rules.map((rule, index) => (
                          <li key={`${event.id}-rule-${index}`}>
                            {rule}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>No rules have been added yet.</p>
                    )}
                  </div>
                </div>

                <div>
                  <Link
                    href={`/tournaments/${event.id}`}
                    className="primary-button detail-register"
                  >
                    VIEW TOURNAMENT
                  </Link>

                  {event.registration_open &&
                    getStatus(event.status) !== "COMPLETED" && (
                      <Link
                        href="/tournaments"
                        className="primary-button detail-register"
                      >
                        REGISTER
                      </Link>
                    )}
                </div>
              </div>
            ))
          ) : (
            <p className="description no-event">
              No tournaments scheduled for this date.
            </p>
          )}
        </div>
      </div>

      <p className="schedule-warning">
        Breaking tournament rules may result in a temporary ban from upcoming MTDP customs.
      </p>
    </div>
  );
}