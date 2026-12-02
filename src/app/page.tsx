
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type NameEntry = {
  id: number;
  name: string;
  createdAt: number;
  stars: number;
  weeklyStars: number;
  peopleCount: number;
  hasRated: number;
};

const API = process.env.NEXT_PUBLIC_NAME_API_URL;

export default function Home() {
  const [name, setName] = useState("");
  const [names, setNames] = useState<NameEntry[]>([]);
  const [visitorId, setVisitorId] = useState("");
  const [tab, setTab] = useState("top");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [copyMessage, setCopyMessage] = useState("");

  // LOAD GLOBAL NAMES
  const loadNames = useCallback(async (visitor: string) => {
    if (!API) {
      setMessage("API URL is missing in .env.local");
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(
        `${API}/api/names?visitorId=${encodeURIComponent(visitor)}`,
        { cache: "no-store" }
      );

      if (!response.ok) throw new Error("Could not load names");

      const data = await response.json();

      setNames(
        (data.names || []).map((item: NameEntry) => ({
          ...item,
          peopleCount: Number(item.peopleCount ?? 1),
          stars: Number(item.stars ?? 0),
          weeklyStars: Number(item.weeklyStars ?? 0),
        }))
      );
    } catch {
      setMessage("Unable to connect. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  // VISITOR ID + AUTO REFRESH
  useEffect(() => {
    let visitor = localStorage.getItem("naam-kiya-user-v2");

    if (!visitor) {
      visitor = crypto.randomUUID();
      localStorage.setItem("naam-kiya-user-v2", visitor);
    }

    setVisitorId(visitor);
    loadNames(visitor);

    const interval = window.setInterval(() => {
      loadNames(visitor!);
    }, 15000);

    return () => window.clearInterval(interval);
  }, [loadNames]);

  // SHARE CONTENT
  function getShareContent() {
    const url = window.location.origin;

    const text =
      "Kya aapne apna naam kiya? 😎\n\n" +
      "NAAM KIYA? par apna naam submit karo aur dekho leaderboard par kaun sabse aage hai!\n\n" +
      "Apne friends aur family ko bhi invite karo 👇";

    return {
      url,
      text,
      full: `${text}\n\n${url}`,
    };
  }

  // OPEN CUSTOM SHARE POPUP
  function shareApp() {
    setCopyMessage("");
    setShareOpen(true);
  }

  // COPY SHARE MESSAGE
  async function copyShare() {
    const { full } = getShareContent();

    try {
      await navigator.clipboard.writeText(full);
      setCopyMessage("Message and link copied!");
    } catch {
      window.prompt("Copy and share this message:", full);
    }
  }

  // SHARE TO DIFFERENT PLATFORMS
  async function shareTo(platform: string) {
    const { url, text, full } = getShareContent();

    const encodedUrl = encodeURIComponent(url);
    const encodedText = encodeURIComponent(text);
    const encodedFull = encodeURIComponent(full);

    let destination = "";

    switch (platform) {
      case "whatsapp":
        destination = `https://wa.me/?text=${encodedFull}`;
        break;

      case "telegram":
        destination = `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`;
        break;

      case "facebook":
        destination = `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`;
        break;

      case "gmail":
        destination = `https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent("Check out NAAM KIYA?")}&body=${encodedFull}`;
        break;

      case "messages":
        destination = `sms:?body=${encodedFull}`;
        break;

      case "instagram":
        await copyShare();
        window.open("https://www.instagram.com/", "_blank");
        return;

      case "snapchat":
        await copyShare();
        window.open("https://www.snapchat.com/", "_blank");
        return;

      default:
        return;
    }

    window.open(destination, "_blank", "noopener,noreferrer");
  }

  // NATIVE SHARE - MORE APPS
  async function shareMore() {
    const { url, text } = getShareContent();

    if (navigator.share) {
      try {
        await navigator.share({
          title: "NAAM KIYA?",
          text,
          url,
        });
      } catch (error) {
        if (error instanceof Error && error.name !== "AbortError") {
          setCopyMessage("Unable to open device sharing.");
        }
      }
    } else {
      await copyShare();
    }
  }

  // SUBMIT NAME
  async function submitName() {
    if (!API) {
      setMessage("API URL is missing in .env.local");
      return;
    }

    const clean = name.trim().replace(/\s+/g, " ");

    if (!clean || clean.length > 24) {
      setMessage("Enter a name between 1 and 24 characters.");
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const response = await fetch(`${API}/api/names`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: clean }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Submission failed");
      }

      setName("");
      setMessage("Your name entry has been counted!");
      setTab("top");

      await loadNames(visitorId);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Error submitting name"
      );
    } finally {
      setBusy(false);
    }
  }

  // STAR VOTING
  async function rateName(id: number) {
    if (!API) {
      setMessage("API URL is missing in .env.local");
      return;
    }

    if (!visitorId || busy) return;

    setBusy(true);

    try {
      const response = await fetch(`${API}/api/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nameId: id, visitorId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Vote failed");
      }

      await loadNames(visitorId);
      setMessage("Your star has been counted!");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to vote"
      );
      await loadNames(visitorId);
    } finally {
      setBusy(false);
    }
  }

  // MAIN RANKING
  const rankedNames = useMemo(() => {
    return [...names].sort(
      (a, b) =>
        b.peopleCount - a.peopleCount ||
        b.stars - a.stars ||
        a.name.localeCompare(b.name)
    );
  }, [names]);

  const displayed =
    tab === "top" ? rankedNames.slice(0, 10) : rankedNames;

  const topThree = rankedNames.slice(0, 3);

  const totalSubmissions = names.reduce(
    (sum, item) => sum + item.peopleCount,
    0
  );

  const sharePlatforms = [
    {
      id: "whatsapp",
      name: "WhatsApp",
      icon: "◉",
      color: "bg-[#25D366]",
      textColor: "text-black",
    },
    {
      id: "instagram",
      name: "Instagram",
      icon: "◎",
      color: "bg-gradient-to-br from-purple-600 via-pink-500 to-orange-400",
      textColor: "text-white",
    },
    {
      id: "snapchat",
      name: "Snapchat",
      icon: "👻",
      color: "bg-[#FFFC00]",
      textColor: "text-black",
    },
    {
      id: "telegram",
      name: "Telegram",
      icon: "➤",
      color: "bg-[#229ED9]",
      textColor: "text-white",
    },
    {
      id: "facebook",
      name: "Facebook",
      icon: "f",
      color: "bg-[#1877F2]",
      textColor: "text-white",
    },
    {
      id: "gmail",
      name: "Gmail",
      icon: "✉",
      color: "bg-white",
      textColor: "text-red-600",
    },
    {
      id: "messages",
      name: "Messages",
      icon: "▰",
      color: "bg-[#20C96B]",
      textColor: "text-white",
    },
    {
      id: "copy",
      name: "Copy Link",
      icon: "⧉",
      color: "bg-[#292929]",
      textColor: "text-white",
    },
  ];

  return (
    <main className="min-h-screen bg-[#080808] text-white">

      {/* HEADER */}
      <header className="sticky top-0 z-20 bg-black/90 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-6xl mx-auto min-h-20 px-5 py-3 flex justify-between items-center gap-3">
          <a href="#" className="text-2xl font-black shrink-0">
            NAAM <span className="text-yellow-400">KIYA?</span>
          </a>

          <div className="flex items-center gap-3">
            <nav className="hidden sm:flex gap-4 text-xs sm:text-sm text-gray-300">
              <a href="#typer">TYPE</a>
              <a href="#leaderboard">LEADERBOARD</a>
              <a href="#names">NAMES</a>
            </nav>

            <button
              type="button"
              onClick={shareApp}
              className="flex items-center gap-2 rounded-xl bg-yellow-400 px-4 py-3 text-xs font-black text-black hover:bg-yellow-300 transition"
            >
              <span className="text-base">↗</span>
              SHARE
            </button>
          </div>
        </div>
      </header>

      {/* NAME TYPER */}
      <section
        id="typer"
        className="max-w-3xl mx-auto px-5 py-24 text-center"
      >
        <p className="text-yellow-400 text-xs tracking-[0.4em] mb-6">
          THE GLOBAL NAME COMMUNITY
        </p>

        <h1 className="text-5xl sm:text-7xl font-black">
          NAAM <span className="text-yellow-400">KIYA?</span>
        </h1>

        <p className="text-gray-400 mt-5">
          Your Name. Your Identity. Your Rank.
        </p>

        <div className="mt-12 bg-[#111] border border-white/10 rounded-3xl p-5 sm:p-9">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submitName()}
            maxLength={24}
            placeholder="Type your name..."
            className="w-full bg-[#080808] border border-white/10 focus:border-yellow-400 rounded-2xl text-center text-2xl sm:text-4xl font-bold p-7 outline-none"
          />

          <button
            disabled={busy}
            onClick={submitName}
            className="w-full mt-6 py-5 bg-yellow-400 text-black font-black rounded-2xl hover:bg-yellow-300 disabled:opacity-50"
          >
            {busy ? "PLEASE WAIT..." : "SUBMIT NAME →"}
          </button>

          {message && (
            <p className="text-yellow-400 text-sm mt-5 break-words">
              {message}
            </p>
          )}

          <button
            type="button"
            onClick={shareApp}
            className="w-full mt-4 py-4 bg-white/5 border border-white/10 text-white font-bold rounded-2xl hover:bg-white/10 transition"
          >
            ↗ SHARE WITH FRIENDS & FAMILY
          </button>
        </div>

        {/* STATISTICS */}
        <div className="grid grid-cols-2 gap-4 mt-6">
          <div className="bg-[#111] p-6 rounded-2xl border border-white/10">
            <div className="text-3xl font-black">
              {names.length.toLocaleString()}
            </div>
            <div className="text-xs text-gray-500 mt-2">
              UNIQUE NAMES
            </div>
          </div>

          <div className="bg-[#111] p-6 rounded-2xl border border-white/10">
            <div className="text-3xl font-black">
              {totalSubmissions.toLocaleString()}
            </div>
            <div className="text-xs text-gray-500 mt-2">
              TOTAL ENTRIES
            </div>
          </div>
        </div>
      </section>

      {/* LEADERBOARD */}
      <section
        id="leaderboard"
        className="bg-[#101010] border-y border-white/10 py-20"
      >
        <div className="max-w-4xl mx-auto px-5">
          <div className="text-center mb-12">
            <p className="text-yellow-400 text-xs tracking-widest mb-4">
              COMMUNITY RANKINGS
            </p>

            <h2 className="text-4xl sm:text-5xl font-black">
              GLOBAL <span className="text-yellow-400">LEADERBOARD</span>
            </h2>

            <p className="text-gray-500 mt-4">
              The most submitted name takes the top position.
            </p>
          </div>

          {/* TABS */}
          <div className="flex justify-center gap-2 mb-10">
            {[
              ["top", "TOP 10 BY ENTRIES"],
              ["allnames", "ALL NAMES"],
            ].map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`px-4 py-3 rounded-xl text-xs font-bold ${
                  tab === id
                    ? "bg-yellow-400 text-black"
                    : "bg-[#202020] text-gray-400"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* TOP THREE */}
          {tab === "top" && topThree.length > 0 && (
            <div className="grid grid-cols-3 gap-3 mb-8">
              {[1, 0, 2].map((position) => {
                const item = topThree[position];

                if (!item) return <div key={position} />;

                return (
                  <div
                    key={`podium-${item.id}`}
                    className={`text-center rounded-2xl bg-[#1a1a1a] p-4 sm:p-7 border ${
                      position === 0
                        ? "border-yellow-400 -translate-y-3"
                        : "border-white/10"
                    }`}
                  >
                    <div className="text-3xl sm:text-5xl">
                      {["🥇", "🥈", "🥉"][position]}
                    </div>

                    <div className="font-black mt-4 break-all">
                      {item.name}
                    </div>

                    <div className="text-yellow-400 text-sm font-black mt-3">
                      {item.peopleCount.toLocaleString()} ENTRIES
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* RANKED LIST */}
          <div className="space-y-3">
            {displayed.map((item, index) => {
              const rated = item.hasRated === 1;

              return (
                <div
                  key={`leaderboard-${item.id}`}
                  className="flex items-center gap-4 bg-[#191919] border border-white/10 rounded-2xl p-4 sm:p-5"
                >
                  <div className="w-9 text-center font-black text-gray-400">
                    {index === 0 && tab === "top"
                      ? "🥇"
                      : index === 1 && tab === "top"
                      ? "🥈"
                      : index === 2 && tab === "top"
                      ? "🥉"
                      : `#${index + 1}`}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-lg truncate">
                      {item.name}
                    </div>

                    <div className="text-yellow-400 text-sm font-black mt-1">
                      {item.peopleCount.toLocaleString()} ENTRIES
                    </div>

                    <div className="text-xs text-gray-500 mt-1">
                      {item.stars.toLocaleString()} lifetime stars
                    </div>
                  </div>

                  <button
                    disabled={rated || busy}
                    onClick={() => rateName(item.id)}
                    className={`px-4 py-3 rounded-xl font-bold ${
                      rated
                        ? "bg-white/5 text-gray-500"
                        : "bg-yellow-400/10 text-yellow-400"
                    }`}
                  >
                    {rated ? "★" : "☆"} {item.stars}
                  </button>
                </div>
              );
            })}

            {displayed.length === 0 && (
              <div className="text-center py-16 text-gray-500">
                No names submitted yet. Be the first!
              </div>
            )}
          </div>

          <p className="text-center text-xs text-gray-600 mt-6">
            Rankings automatically refresh every 15 seconds.
          </p>

          <button
            type="button"
            onClick={shareApp}
            className="block mx-auto mt-8 px-8 py-4 rounded-xl bg-yellow-400 text-black font-black hover:bg-yellow-300 transition"
          >
            ↗ INVITE MORE PEOPLE
          </button>
        </div>
      </section>

      {/* ALL NAMES */}
      <section
        id="names"
        className="max-w-5xl mx-auto px-5 py-20"
      >
        <p className="text-yellow-400 text-xs tracking-widest mb-3">
          PERMANENT COLLECTION
        </p>

        <h2 className="text-4xl font-black">
          ALL <span className="text-yellow-400">NAMES.</span>
        </h2>

        <p className="text-gray-500 mt-3 mb-8">
          Every name is ranked by its total number of entries.
        </p>

        <div className="grid sm:grid-cols-2 gap-3">
          {rankedNames.map((item, index) => (
            <div
              key={`allnames-${item.id}`}
              className="flex items-center justify-between gap-3 bg-[#151515] border border-white/10 rounded-2xl p-5"
            >
              <div className="min-w-0 flex items-center gap-3">
                <div className="text-gray-500 font-black text-sm">
                  #{index + 1}
                </div>

                <div className="min-w-0">
                  <div className="font-bold truncate">
                    {item.name}
                  </div>

                  <div className="text-xs text-yellow-400 font-bold mt-1">
                    {item.peopleCount.toLocaleString()} ENTRIES
                  </div>
                </div>
              </div>

              <button
                disabled={item.hasRated === 1 || busy}
                onClick={() => rateName(item.id)}
                className="shrink-0 bg-yellow-400/10 text-yellow-400 px-4 py-3 rounded-xl"
              >
                {item.hasRated ? "★" : "☆"} {item.stars}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-white/10 py-10 text-center">
        <div className="text-2xl font-black">
          NAAM <span className="text-yellow-400">KIYA?</span>
        </div>

        <p className="text-gray-600 text-xs mt-3">
          YOUR NAME. YOUR IDENTITY. YOUR RANK.
        </p>

        <button
          type="button"
          onClick={shareApp}
          className="mt-6 px-8 py-3 rounded-xl border border-yellow-400/40 text-yellow-400 font-bold hover:bg-yellow-400 hover:text-black transition"
        >
          ↗ SHARE NAAM KIYA?
        </button>

        <p className="text-gray-700 text-xs mt-5">
          © 2026 NAAM KIYA?
        </p>
      </footer>

      {/* CUSTOM SHARE POPUP */}
      {shareOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-5"
          onClick={() => setShareOpen(false)}
        >
          <div
            className="relative w-full max-w-md rounded-t-[30px] sm:rounded-3xl bg-[#171717] border border-white/10 p-6 sm:p-8 shadow-2xl animate-in slide-in-from-bottom duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* TOP HANDLE */}
            <div className="w-12 h-1.5 rounded-full bg-white/20 mx-auto mb-6 sm:hidden" />

            <div className="flex items-center justify-between mb-2">
              <h3 className="text-2xl font-black">
                Share <span className="text-yellow-400">NAAM KIYA?</span>
              </h3>

              <button
                type="button"
                onClick={() => setShareOpen(false)}
                className="w-10 h-10 rounded-full bg-white/10 text-gray-300 hover:bg-white/20"
              >
                ✕
              </button>
            </div>

            <p className="text-sm text-gray-400 mb-7">
              Invite your friends and family!
            </p>

            {/* SHARE APPS GRID */}
            <div className="grid grid-cols-4 gap-x-3 gap-y-7">
              {sharePlatforms.map((platform) => (
                <button
                  key={platform.id}
                  type="button"
                  onClick={async () => {
                    if (platform.id === "copy") {
                      await copyShare();
                    } else {
                      await shareTo(platform.id);
                    }
                  }}
                  className="flex flex-col items-center gap-2 group"
                >
                  <span
                    className={`w-14 h-14 rounded-2xl flex items-center justify-center text-3xl font-black shadow-lg transition group-hover:scale-110 ${platform.color} ${platform.textColor}`}
                  >
                    {platform.icon}
                  </span>

                  <span className="text-[11px] font-semibold text-gray-300">
                    {platform.name}
                  </span>
                </button>
              ))}
            </div>

            {/* NATIVE MORE OPTIONS */}
            <button
              type="button"
              onClick={shareMore}
              className="w-full mt-8 py-4 rounded-xl bg-yellow-400 text-black font-black hover:bg-yellow-300 transition"
            >
              MORE SHARING OPTIONS ↗
            </button>

            {copyMessage && (
              <p className="text-center text-sm text-green-400 mt-4">
                ✓ {copyMessage}
              </p>
            )}

            <p className="text-center text-[11px] text-gray-600 mt-5">
              YOUR NAME. YOUR IDENTITY. YOUR RANK.
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
