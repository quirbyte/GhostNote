import { useState } from "react";
import axios from "axios";
import { decryptMsg, encryptMsg, formatTtl } from "./utils";

interface ReadyViewInterface {
  link: string,
  ttl: number,
  onReset: () => void
}

type CreateViewType = {
  link: string,
  ttl: number
} | null

interface CreateViewProps {
  onCreated: (link: string, ttl: number) => void;
}

interface RevealViewProps {
  id: string;
  secretKey: string;
  onOpened: (message: string) => void;
  onDestroyed: () => void;
}

interface OpenedViewProps {
  message: string;
  onNew: () => void;
}

type SecretState =
  | { status: "idle" }
  | { status: "opened"; message: string }
  | { status: "destroyed" };

export default function App() {
  const [created, setCreated] = useState<CreateViewType>(null);
  const [secretState, setSecretState] = useState<SecretState>({ status: "idle" });
  const path = window.location.pathname;
  const isSecretRoute = path.startsWith("/s/");
  const secretId = isSecretRoute ? path.slice(3).split("/")[0] : "";
  const secretKey = isSecretRoute ? window.location.hash.slice(1) : "";

  const goHome = () => {
    window.location.href = "/";
  }

  let view;

  if (isSecretRoute) {
    if (!secretId || !secretKey || secretState.status === "destroyed") {
      view = <DestroyedView onNew={goHome} />
    } else if (secretState.status === "opened") {
      view = <OpenedView onNew={goHome} message={secretState.message} />
    } else {
      view = <RevealView id={secretId} secretKey={secretKey} onOpened={(message) => setSecretState({ status: "opened", message })} onDestroyed={() => setSecretState({ status: "destroyed" })} />
    }
  } else {
    view = created ? <ReadyView link={created.link} ttl={created.ttl} onReset={() => setCreated(null)} /> :
      <CreateView onCreated={(link, ttl) => setCreated({ link, ttl })} />
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 antialiased flex flex-col selection:bg-emerald-500/30 selection:text-emerald-200">

      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.08),transparent_55%)]" />

      <header className="relative z-10 border-b border-zinc-800/70 bg-zinc-950/70 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-6 py-2">
          <div className="flex items-center justify-center gap-2 w-full">
            <img src="/image.png" alt="" className="w-8 h-8" />
            <span className="text-base font-semibold tracking-tight text-zinc-100">
              GhostNote
            </span>
            <img src="/image.png" alt="" className="w-8 h-8" />
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-6 py-12">
        {view}
      </main>

      <footer className="relative z-10 border-t border-zinc-900 px-6 py-5">
        <p className="text-center text-xs text-zinc-500">
          Encrypted in your browser · Key stays in the URL{" "}
          <span className="font-mono text-zinc-400">#fragment</span> · Deleted
          after first read
        </p>
      </footer>
    </div>
  );
}

export function CreateView({ onCreated }: CreateViewProps) {
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [ttl, setTtl] = useState(60);
  const [ttlUnit, setTtlUnit] = useState("minutes");

  const handleCreateEncryption = async () => {
    if (!msg.trim()) return;

    const multiplier = ttlUnit === "seconds" ? 1 : ttlUnit === "minutes" ? 60 : 3600;
    const ttlInSeconds = Number(ttl) * multiplier;

    if (!Number.isInteger(ttlInSeconds) || ttlInSeconds < 60 || ttlInSeconds > 86400) {
      console.error("TTL must be a whole number between 60s and 24h (86400s)");
      return;
    }

    try {
      setLoading(true);
      const { ciphertext, iv, key } = await encryptMsg(msg);
      const res = await axios.post("https://ghostnote-api.soumyadipar12.workers.dev/api/secrets", {
        ciphertext,
        iv,
        ttl: ttlInSeconds
      });

      const shareLink = `${window.location.origin}/s/${res.data.id}#${key}`;

      onCreated(shareLink, ttlInSeconds);
    } catch (err) {
      console.error("Request failed:", err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="mb-7 text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-50 sm:text-4xl">
          Send a secret that vanishes.
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">
          Write a password, API key, or private note. It encrypts locally and
          self-destructs the moment it&apos;s opened.
        </p>
      </div>

      <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-5 shadow-2xl shadow-black/40 backdrop-blur sm:p-6">
        <div className="mb-2 flex items-center justify-between">
          <label
            htmlFor="secret"
            className="text-xs font-medium uppercase tracking-wider text-zinc-400"
          >
            Secret Message
          </label>
          <span className="font-mono text-[11px] text-zinc-500">
            {msg.length.toLocaleString()} / 20,000
          </span>
        </div>

        <textarea
          id="secret"
          rows={6}
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
          placeholder="Paste a password, private link, or sensitive note..."
          className="w-full resize-none rounded-xl border border-zinc-800 bg-zinc-950/80 p-3.5 font-mono text-sm leading-relaxed text-zinc-100 placeholder:font-sans placeholder:text-zinc-600 focus:border-emerald-500/60 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
        />

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="sm:w-52">
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="ttl-value"
                className="text-xs font-medium text-zinc-400"
              >
                Auto-expire after
              </label>
              <span className="font-mono text-[10px] text-zinc-500">
                60s - 24h
              </span>
            </div>

            <div className="flex overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/80 focus-within:border-emerald-500/60 focus-within:ring-2 focus-within:ring-emerald-500/20">
              <input
                id="ttl-value"
                type="number"
                min={1}
                value={ttl}
                onChange={(e) => setTtl(Number(e.target.value))}
                className="w-full min-w-0 bg-transparent px-3 py-2.5 font-mono text-sm text-zinc-100 focus:outline-none"
              />
              <select
                aria-label="Expiration time unit"
                value={ttlUnit}
                onChange={(e) => setTtlUnit(e.target.value)}
                className="border-l border-zinc-800 bg-zinc-900/90 px-3 py-2.5 text-sm text-zinc-200 focus:outline-none"
              >
                <option value="seconds">sec</option>
                <option value="minutes">min</option>
                <option value="hours">hrs</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCreateEncryption}
            disabled={loading}
            className="flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-transparent bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400 active:scale-[0.99] disabled:opacity-60"
          >
            <svg
              className="h-4 w-4 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            {loading ? "Encrypting..." : "Encrypt & Create Link"}
          </button>
        </div>

        <p className="mt-4 text-center text-[11px] text-zinc-500">
          Burn-after-reading · Server never sees your plaintext or decryption key
        </p>
      </div>
    </div>
  );
}

export function ReadyView(props: ReadyViewInterface) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(props.link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };
  return (
    <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 shadow-2xl shadow-black/40 backdrop-blur sm:p-7">
      <div className="mb-5 flex flex-col items-center text-center">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/15 ring-1 ring-emerald-500/30">
          <svg
            className="h-5 w-5 text-emerald-400"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </div>
        <h2 className="text-xl font-semibold tracking-tight text-zinc-50">
          Your GhostNote is ready
        </h2>
        <p className="mt-1 text-sm text-zinc-400">
          Share this one-time link with the recipient.
        </p>
      </div>

      <label
        htmlFor="share-link"
        className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400"
      >
        One-time link
      </label>
      <div className="flex gap-2">
        <input
          id="share-link"
          type="text"
          readOnly
          value={props.link}
          className="min-w-0 flex-1 rounded-xl border border-zinc-800 bg-zinc-950/90 px-3.5 py-2.5 font-mono text-xs text-emerald-300 focus:outline-none"
        />
        <button
          type="button"
          onClick={handleCopy}
          className="shrink-0 rounded-xl bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-white active:scale-[0.99]"
        >
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>

      <div className="mt-4 flex gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3.5 text-xs leading-relaxed text-amber-200/90">
        <svg
          className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
          <path d="M12 9v4" />
          <path d="M12 17h.01" />
        </svg>
        <p>
          Copy this link now. The decryption key lives after the{" "}
          <span className="font-mono text-amber-300">#</span> and is never saved
          on our servers, so we can&apos;t recover it if you leave this page.
        </p>
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-zinc-800/80 pt-4 text-xs text-zinc-500">
        <span>Expires in {formatTtl(props.ttl)} · Burns after 1 read</span>
        <button
          type="button"
          onClick={props.onReset}
          className="font-medium text-zinc-300 transition hover:text-white"
        >
          + New secret
        </button>
      </div>
    </div>
  );
}

export function RevealView(props: RevealViewProps) {
  const [loading, setLoading] = useState(false);

  const handleRevealSecret = async () => {
    try {
      setLoading(true);
      const res = await axios.get(`https://ghostnote-api.soumyadipar12.workers.dev/api/secrets/${props.id}`);
      const msg = await decryptMsg(res.data.ciphertext, res.data.iv, props.secretKey);
      props.onOpened(msg);
    } catch (err) {
      console.error("Request failed:", err);
      props.onDestroyed();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 text-center shadow-2xl shadow-black/40 backdrop-blur sm:p-8">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 ring-1 ring-rose-500/30">
        <svg
          className="h-6 w-6 text-rose-400"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
        </svg>
      </div>

      <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">
        You received a secret note
      </h2>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-zinc-400">
        Revealing this message will permanently delete it from the server. You
        will only be able to read it once.
      </p>

      <div className="mt-6 rounded-xl border border-zinc-800 bg-zinc-950/70 px-4 py-3 text-xs text-zinc-500">
        Note ID:{" "}
        <span className="font-mono text-zinc-300">{props.id}</span>
      </div>

      <button
        type="button"
        onClick={handleRevealSecret}
        disabled={loading}
        className="mt-5 flex w-full items-center justify-center disabled:opacity-60 gap-2 rounded-xl bg-rose-500 px-5 py-3 text-sm font-semibold text-white transition hover:bg-rose-400 active:scale-[0.99]"
      >
        <svg
          className="h-4 w-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
        {loading ? "Revealing secret..." : "Reveal & Destroy Secret"}
      </button>
    </div>
  );
}

export function OpenedView(props: OpenedViewProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(props.message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

  return (
    <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-6 shadow-2xl shadow-black/40 backdrop-blur sm:p-7">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300">
          <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
          Destroyed on server
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="rounded-lg border border-zinc-800 bg-zinc-950/80 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-900"
        >
          {copied ? "Message Copied!" : "Copy message"}
        </button>
      </div>

      <h2 className="text-lg font-semibold tracking-tight text-zinc-50">
        Your decrypted secret
      </h2>

      <div className="mt-3 rounded-xl border wrap-break-word border-zinc-800 bg-zinc-950/90 p-4 font-mono text-sm leading-relaxed text-zinc-100 whitespace-pre-wrap select-all">
        {props.message}
      </div>

      <p className="mt-4 text-xs leading-relaxed text-zinc-500">
        This copy only exists in your browser right now. Closing or refreshing
        this tab removes it permanently.
      </p>

      <div className="mt-5 border-t border-zinc-800/80 pt-4">
        <button
          type="button"
          onClick={props.onNew}
          className="w-full rounded-xl border border-zinc-700/80 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:bg-zinc-800"
        >
          Create your own GhostNote
        </button>
      </div>
    </div>
  );
}

export function DestroyedView({ onNew }: { onNew: () => void }) {
  return (
    <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-8 text-center shadow-2xl shadow-black/40 backdrop-blur">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-800/80 ring-1 ring-zinc-700">
        <svg
          className="h-6 w-6 text-zinc-400"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
          <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
          <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
          <line x1="2" x2="22" y1="2" y2="22" />
        </svg>
      </div>

      <h2 className="text-xl font-semibold tracking-tight text-zinc-50">
        Secret not found
      </h2>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-zinc-400">
        This note has already been read and destroyed, expired automatically, or
        the link is invalid.
      </p>

      <button
        type="button"
        onClick={onNew}
        className="mt-6 rounded-xl bg-zinc-100 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-white active:scale-[0.99]"
      >
        Create a new GhostNote
      </button>
    </div>
  );
}