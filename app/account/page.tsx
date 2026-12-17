"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Profile = {
  username: string;
  avatar_url: string | null;
  banner_url: string | null;
  bio: string | null;
  epic_username: string | null;
  role: string;
  earnings: number;
  pr: number;
};

const roleThemes: Record<string, {
  background: string;
  card: string;
  banner: string;
  accent: string;
  text: string;
  border: string;
}> = {
  Champ: {
    background: "linear-gradient(135deg, #080808, #30240B)",
    card: "#17140C",
    banner: "linear-gradient(120deg, #5A4512, #D8B84F, #17120A)",
    accent: "#D8B84F",
    text: "#F8E9B5",
    border: "#8D7026",
  },
  Pro: {
    background: "linear-gradient(135deg, #DDF4FF, #A9DDF5, #FFFFFF)",
    card: "#F3FBFF",
    banner: "linear-gradient(120deg, #B9E8FF, #FFFFFF, #8BCFEB)",
    accent: "#4D9FC7",
    text: "#17364A",
    border: "#A8D9EE",
  },
  Prestige: {
    background: "linear-gradient(135deg, #170824, #351052, #10051B)",
    card: "#21102F",
    banner: "linear-gradient(120deg, #A832E8, #7D24C9, #4C168D)",
    accent: "#B95BEE",
    text: "#F5E8FF",
    border: "#8E43B8",
  },
  Vanguard: {
    background: "linear-gradient(135deg, #061F1A, #0B4033, #061A16)",
    card: "#0B2B23",
    banner: "linear-gradient(120deg, #00D69A, #00A878, #006E59)",
    accent: "#00D69A",
    text: "#E1FFF5",
    border: "#168B70",
  },
  Celestial: {
    background: "linear-gradient(135deg, #FCE8F4, #EBC5E5, #F8D8EE)",
    card: "#FFF5FB",
    banner: "linear-gradient(120deg, #F8D8EC, #F4B9DE, #E8A5D8)",
    accent: "#D64C9C",
    text: "#542343",
    border: "#E9B5D5",
  },
  Booster: {
    background: "linear-gradient(135deg, #260719, #5C1037, #250817)",
    card: "#310B20",
    banner: "linear-gradient(120deg, #F02082, #A90E45, #FF4D9D)",
    accent: "#FF3F9B",
    text: "#FFE0EF",
    border: "#B82B70",
  },
  Ascendant: {
    background: "linear-gradient(135deg, #050505, #26080D, #080808)",
    card: "#12090B",
    banner: "linear-gradient(120deg, #080808, #450B12, #160609)",
    accent: "#B52B3B",
    text: "#F0D8DB",
    border: "#64202A",
  },
  Aspirant: {
    background: "linear-gradient(135deg, #252B35, #424D5D, #1B2029)",
    card: "#303946",
    banner: "linear-gradient(120deg, #D9DFE8, #9DA8B8, #626D7E)",
    accent: "#B9C4D3",
    text: "#F3F6FA",
    border: "#8996A8",
  },
  Member: {
    background: "linear-gradient(135deg, #071333, #102B70, #080F24)",
    card: "#101D40",
    banner: "linear-gradient(120deg, #2454D8, #15378E, #071B50)",
    accent: "#6590FF",
    text: "#E2EAFF",
    border: "#3159B2",
  },
};

export default function AccountPage() {
  const [supabase] = useState(() => createClient());
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [bio, setBio] = useState("");
  const [epicUsername, setEpicUsername] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function loadAccount() {
      const { data } = await supabase.auth.getUser();

      if (!data.user) {
        setLoading(false);
        return;
      }

      setUser(data.user);

      const { data: profileData, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", data.user.id)
        .single();

      if (error) {
        setMessage("Could not load your player profile.");
      } else if (profileData) {
        setProfile(profileData);
        setBio(profileData.bio || "");
        setEpicUsername(profileData.epic_username || "");
      }

      setLoading(false);
    }

    loadAccount();
  }, [supabase]);

  async function saveProfile() {
    if (!user) return;

    setSaving(true);
    setMessage("");

    const { error } = await supabase
      .from("profiles")
      .update({
        bio,
        epic_username: epicUsername,
      })
      .eq("id", user.id);

    if (error) {
      setMessage(error.message);
    } else {
      setProfile((previous) =>
        previous ? { ...previous, bio, epic_username: epicUsername } : previous
      );
      setMessage("Profile updated successfully.");
    }

    setSaving(false);
  }

  async function uploadImage(
    file: File | undefined,
    imageType: "avatar" | "banner"
  ) {
    if (!file || !user) return;

    if (!file.type.startsWith("image/")) {
      setMessage("Please select an image file.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setMessage("Your image must be smaller than 5 MB.");
      return;
    }

    setUploading(imageType);
    setMessage("");

    const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const path = `${user.id}/${imageType}-${Date.now()}.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from("profile-images")
      .upload(path, file);

    if (uploadError) {
      setMessage(uploadError.message);
      setUploading("");
      return;
    }

    const { data } = supabase.storage
      .from("profile-images")
      .getPublicUrl(path);

    const column = imageType === "avatar" ? "avatar_url" : "banner_url";

    const { error: updateError } = await supabase
      .from("profiles")
      .update({ [column]: data.publicUrl })
      .eq("id", user.id);

    if (updateError) {
      setMessage(updateError.message);
    } else {
      setProfile((previous) =>
        previous ? { ...previous, [column]: data.publicUrl } : previous
      );

      setMessage(
        imageType === "avatar"
          ? "Profile picture updated."
          : "Banner updated."
      );
    }

    setUploading("");
  }

  async function logout() {
    await supabase.auth.signOut();
    window.location.href = "/login";
  }

  const normalizedRole = (profile?.role || "Member").trim().toLowerCase();
  const matchingRole = Object.keys(roleThemes).find(
    (role) => role.toLowerCase() === normalizedRole
  );
  const theme = roleThemes[matchingRole || "Member"];

  const cardStyle: React.CSSProperties = {
    background: theme.card,
    border: `1px solid ${theme.border}`,
    borderRadius: 12,
    padding: 22,
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: 13,
    background: "#080808",
    color: "white",
    border: `1px solid ${theme.border}`,
    borderRadius: 7,
    marginTop: 8,
    outline: "none",
  };

  const buttonStyle: React.CSSProperties = {
    background: theme.accent,
    color: ["pro", "celestial"].includes(normalizedRole)
      ? "#14202A"
      : "#FFFFFF",
    border: "none",
    padding: "12px 20px",
    borderRadius: 7,
    cursor: "pointer",
    fontWeight: "bold",
  };

  if (loading) {
    return (
      <main style={{
        background: "#080808",
        color: "white",
        minHeight: "100vh",
        padding: 40,
      }}>
        Loading your profile...
      </main>
    );
  }

  if (!user) {
    return (
      <main style={{
        background: "#080808",
        color: "white",
        minHeight: "100vh",
        padding: 40,
      }}>
        <h1>You are not logged in.</h1>
        <a href="/login" style={{ color: "#ff3333" }}>Go to Login</a>
      </main>
    );
  }

  if (!profile) {
    return (
      <main style={{
        background: "#080808",
        color: "white",
        minHeight: "100vh",
        padding: 40,
      }}>
        <h1>Player profile unavailable</h1>
        <p>{message || "Your profile could not be loaded."}</p>
        <button style={buttonStyle} onClick={logout}>Log Out</button>
      </main>
    );
  }

  return (
    <main style={{
      minHeight: "100vh",
      background: theme.background,
      color: theme.text,
      padding: "35px 5%",
      transition: "background 0.4s ease",
    }}>
      <div style={{ maxWidth: 1050, margin: "0 auto" }}>

        <div style={{ marginBottom: 30 }}>
          <p style={{
            color: theme.accent,
            fontWeight: "bold",
            letterSpacing: 3,
          }}>
            MTDP PLAYER CENTER
          </p>

          <h1 style={{ fontSize: 34, margin: "8px 0" }}>
            My Profile
          </h1>

          <p style={{ opacity: 0.7 }}>
            Manage your player information and account.
          </p>
        </div>

        <section style={{
          ...cardStyle,
          padding: 0,
          overflow: "hidden",
          marginBottom: 22,
        }}>
          <div style={{
            height: 190,
            background: profile.banner_url
              ? `linear-gradient(#0005,#0005), url("${profile.banner_url}") center/cover`
              : theme.banner,
            transition: "background 0.4s ease",
          }} />

          <div style={{ padding: "0 24px 24px", marginTop: -48 }}>
            <div style={{
              width: 100,
              height: 100,
              borderRadius: "50%",
              border: `4px solid ${theme.card}`,
              background: "#292929",
              overflow: "hidden",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}>
              {profile.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt="Profile"
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                  }}
                />
              ) : (
                <span style={{ fontSize: 35 }}>?</span>
              )}
            </div>

            <h2 style={{ marginBottom: 8 }}>
              {profile.username}
            </h2>

            <span style={{
              background: theme.accent,
              color: ["pro", "celestial"].includes(normalizedRole)
                ? "#14202A"
                : "#FFFFFF",
              padding: "7px 14px",
              borderRadius: 5,
              fontSize: 12,
              fontWeight: "bold",
            }}>
              {profile.role.toUpperCase()}
            </span>

            <div style={{
              display: "flex",
              gap: 12,
              flexWrap: "wrap",
              marginTop: 22,
            }}>
              <label style={buttonStyle}>
                {uploading === "avatar"
                  ? "Uploading..."
                  : "Change Profile Picture"}
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  disabled={!!uploading}
                  onChange={(e) =>
                    uploadImage(e.target.files?.[0], "avatar")
                  }
                />
              </label>

              <label style={{
                ...buttonStyle,
                background: theme.border,
              }}>
                {uploading === "banner"
                  ? "Uploading..."
                  : "Change Banner"}
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  disabled={!!uploading}
                  onChange={(e) =>
                    uploadImage(e.target.files?.[0], "banner")
                  }
                />
              </label>
            </div>
          </div>
        </section>

        <section style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: 15,
          marginBottom: 22,
        }}>
          {[
            { label: "MTDP ROLE", value: profile.role },
            {
              label: "TOURNAMENT EARNINGS",
              value: `$${Number(profile.earnings || 0).toFixed(2)}`,
            },
            {
              label: "FORTNITE PR",
              value: Number(profile.pr || 0).toLocaleString(),
            },
          ].map((stat) => (
            <div key={stat.label} style={cardStyle}>
              <p style={{ opacity: 0.65, fontSize: 11, letterSpacing: 1 }}>
                {stat.label}
              </p>
              <h2 style={{ color: theme.accent, margin: 0 }}>
                {stat.value}
              </h2>
            </div>
          ))}
        </section>

        <section style={{ ...cardStyle, marginBottom: 22 }}>
          <h2 style={{ marginTop: 0 }}>Player Information</h2>

          <label>Discord Username</label>
          <input
            style={{ ...inputStyle, opacity: 0.65 }}
            value={profile.username}
            disabled
          />

          <label style={{ display: "block", marginTop: 20 }}>
            Epic Games Username
          </label>
          <input
            style={inputStyle}
            value={epicUsername}
            onChange={(e) => setEpicUsername(e.target.value)}
            placeholder="Enter your Epic Games username"
            maxLength={40}
          />

          <label style={{ display: "block", marginTop: 20 }}>
            Player Bio
          </label>
          <textarea
            style={{
              ...inputStyle,
              minHeight: 110,
              resize: "vertical",
              fontFamily: "inherit",
            }}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Tell other players about yourself..."
            maxLength={250}
          />

          <p style={{ opacity: 0.6, fontSize: 12 }}>
            {bio.length}/250 characters
          </p>

          <button
            style={buttonStyle}
            onClick={saveProfile}
            disabled={saving}
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>

          {message && (
            <p style={{ color: theme.accent }}>
              {message}
            </p>
          )}
        </section>

        <section style={cardStyle}>
          <h2 style={{ marginTop: 0 }}>Account</h2>
          <p style={{ opacity: 0.7 }}>
            Your account is connected through Discord.
          </p>

          <button
            style={{
              ...buttonStyle,
              background: theme.border,
            }}
            onClick={logout}
          >
            Log Out
          </button>
        </section>

      </div>
    </main>
  );
}