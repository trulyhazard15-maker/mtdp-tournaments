"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type ChatMessage = {
  id: string;
  tournament_id: string;
  user_id: string;
  message: string;
  created_at: string;
  username?: string;
};

type TournamentChatProps = {
  tournamentId: string;
  tournamentStatus: string;
};

export default function TournamentChat({
  tournamentId,
  tournamentStatus,
}: TournamentChatProps) {
  const [supabase] = useState(() => createClient());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [userId, setUserId] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [hasAccess, setHasAccess] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);

  const isLive = tournamentStatus === "live";

  const loadMessages = useCallback(async () => {
    const { data, error: fetchError } = await supabase
      .from("tournament_chat_messages")
      .select("*")
      .eq("tournament_id", tournamentId)
      .order("created_at", { ascending: true });

    if (fetchError) {
      setError(fetchError.message);
      return;
    }

    const messageData = (data || []) as ChatMessage[];
    const userIds = [...new Set(messageData.map((item) => item.user_id))];

    let usernames: Record<string, string> = {};

    if (userIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, username")
        .in("id", userIds);

      (profiles || []).forEach((profile) => {
        usernames[profile.id] = profile.username || "Player";
      });
    }

    setMessages(
      messageData.map((item) => ({
        ...item,
        username: usernames[item.user_id] || "Player",
      }))
    );
  }, [supabase, tournamentId]);

  useEffect(() => {
    let active = true;

    async function initializeChat() {
      setLoading(true);
      setError("");

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active) return;

      if (!user) {
        setLoading(false);
        setError("You must be logged in to access tournament chat.");
        return;
      }

      setUserId(user.id);

      const { data: profile } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", user.id)
        .single();

      if (!active) return;

      setIsAdmin(Boolean(profile?.is_admin));

      const { data: access, error: accessError } = await supabase.rpc(
        "can_access_tournament_chat",
        {
          p_tournament_id: tournamentId,
          p_user_id: user.id,
        }
      );

      if (!active) return;

      if (accessError || !access) {
        setHasAccess(false);
        setLoading(false);
        return;
      }

      setHasAccess(true);
      await loadMessages();

      if (active) {
        setLoading(false);
      }
    }

    initializeChat();

    return () => {
      active = false;
    };
  }, [supabase, tournamentId, loadMessages]);

  useEffect(() => {
    if (!hasAccess) return;

    const channel = supabase
      .channel(`tournament-chat-${tournamentId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tournament_chat_messages",
          filter: `tournament_id=eq.${tournamentId}`,
        },
        () => {
          loadMessages();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, tournamentId, hasAccess, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (cooldown <= 0) return;

    const timer = window.setTimeout(() => {
      setCooldown((current) => Math.max(0, current - 1));
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [cooldown]);

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault();

    const cleanMessage = message.trim();

    if (!cleanMessage || sending || cooldown > 0 || !isLive) return;

    setSending(true);
    setError("");

    const { error: insertError } = await supabase
      .from("tournament_chat_messages")
      .insert({
        tournament_id: tournamentId,
        user_id: userId,
        message: cleanMessage,
      });

    if (insertError) {
      setError(insertError.message);
    } else {
      setMessage("");
      setCooldown(5);
      await loadMessages();
    }

    setSending(false);
  }

  async function deleteMessage(messageId: string) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this message?"
    );

    if (!confirmed) return;

    const { error: deleteError } = await supabase
      .from("tournament_chat_messages")
      .delete()
      .eq("id", messageId);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    await loadMessages();
  }

  if (loading) {
    return (
      <section style={styles.container}>
        <p style={styles.muted}>Loading tournament chat...</p>
      </section>
    );
  }

  if (!hasAccess) {
    return (
      <section style={styles.container}>
        <h2 style={styles.title}>Tournament Chat</h2>
        <p style={styles.muted}>
          You must have an accepted registration for this tournament to view
          its chat.
        </p>
        {error && <p style={styles.error}>{error}</p>}
      </section>
    );
  }

  return (
    <section style={styles.container}>
      <div style={styles.header}>
        <div>
          <h2 style={styles.title}>Tournament Chat</h2>
          <p style={styles.muted}>
            Only accepted participants and MTDP admins can access this chat.
          </p>
        </div>

        <span
          style={{
            ...styles.status,
            color: isLive ? "#55d98a" : "#aaa",
            borderColor: isLive ? "#55d98a" : "#555",
          }}
        >
          {isLive ? "LIVE" : "CLOSED"}
        </span>
      </div>

      <div style={styles.messages}>
        {messages.length === 0 ? (
          <p style={styles.empty}>
            No messages yet. Start the conversation.
          </p>
        ) : (
          messages.map((item) => (
            <div key={item.id} style={styles.messageRow}>
              <div style={styles.messageContent}>
                <div style={styles.messageHeader}>
                  <strong style={styles.username}>
                    {item.username}
                    {item.user_id === userId ? " (You)" : ""}
                  </strong>
                  <span style={styles.timestamp}>
                    {new Date(item.created_at).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </span>
                </div>

                <p style={styles.messageText}>{item.message}</p>
              </div>

              {isAdmin && (
                <button
                  type="button"
                  style={styles.deleteButton}
                  onClick={() => deleteMessage(item.id)}
                >
                  Delete
                </button>
              )}
            </div>
          ))
        )}

        <div ref={bottomRef} />
      </div>

      {error && <p style={styles.error}>{error}</p>}

      {isLive ? (
        <form onSubmit={sendMessage} style={styles.form}>
          <input
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Write a message..."
            maxLength={500}
            disabled={sending || cooldown > 0}
            style={styles.input}
          />

          <button
            type="submit"
            disabled={!message.trim() || sending || cooldown > 0}
            style={{
              ...styles.sendButton,
              opacity:
                !message.trim() || sending || cooldown > 0 ? 0.5 : 1,
            }}
          >
            {sending
              ? "Sending..."
              : cooldown > 0
                ? `${cooldown}s`
                : "Send"}
          </button>
        </form>
      ) : (
        <p style={styles.closedNotice}>
          This tournament chat is closed. Messages can no longer be sent.
        </p>
      )}

      <p style={styles.footer}>
        500 character limit · 5-second slow mode
      </p>
    </section>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    background: "#111",
    border: "1px solid #292929",
    borderRadius: "10px",
    padding: "25px",
    color: "#fff",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "15px",
    flexWrap: "wrap",
    marginBottom: "20px",
  },
  title: {
    fontSize: "25px",
    margin: "0 0 8px",
  },
  muted: {
    color: "#888",
    fontSize: "13px",
    lineHeight: 1.6,
  },
  status: {
    border: "1px solid",
    borderRadius: "5px",
    padding: "7px 12px",
    fontSize: "11px",
    fontWeight: "bold",
    letterSpacing: "1px",
  },
  messages: {
    height: "400px",
    overflowY: "auto",
    background: "#090909",
    border: "1px solid #292929",
    borderRadius: "7px",
    padding: "15px",
    display: "flex",
    flexDirection: "column",
    gap: "15px",
  },
  empty: {
    color: "#777",
    textAlign: "center",
    margin: "auto",
  },
  messageRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "12px",
  },
  messageContent: {
    minWidth: 0,
    flex: 1,
  },
  messageHeader: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    flexWrap: "wrap",
  },
  username: {
    color: "#ff5555",
    fontSize: "13px",
  },
  timestamp: {
    color: "#666",
    fontSize: "11px",
  },
  messageText: {
    color: "#ddd",
    fontSize: "14px",
    lineHeight: 1.6,
    overflowWrap: "anywhere",
    margin: "5px 0 0",
  },
  deleteButton: {
    background: "transparent",
    border: "1px solid #633",
    color: "#ff7777",
    borderRadius: "4px",
    padding: "5px 8px",
    cursor: "pointer",
    fontSize: "11px",
  },
  form: {
    display: "flex",
    gap: "10px",
    marginTop: "15px",
  },
  input: {
    flex: 1,
    minWidth: 0,
    background: "#191919",
    border: "1px solid #333",
    borderRadius: "6px",
    padding: "13px",
    color: "#fff",
    outline: "none",
  },
  sendButton: {
    background: "#d92323",
    color: "#fff",
    border: "none",
    borderRadius: "6px",
    padding: "0 20px",
    fontWeight: "bold",
    cursor: "pointer",
  },
  closedNotice: {
    color: "#999",
    background: "#191919",
    border: "1px solid #333",
    borderRadius: "6px",
    padding: "14px",
    textAlign: "center",
    marginTop: "15px",
    fontSize: "13px",
  },
  footer: {
    color: "#666",
    fontSize: "11px",
    marginTop: "12px",
  },
  error: {
    color: "#ff7777",
    fontSize: "13px",
    marginTop: "12px",
  },
};