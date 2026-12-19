"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/client-api";
import type { Profile } from "@/lib/types";
import { cn } from "@/lib/utils";
import { HubProvider, useHub } from "./HubContext";
import { Logo } from "./Logo";
import { Avatar, Modal, RoleBadge, Spinner } from "./ui";

async function logout() {
  await api("/api/auth/logout", { method: "POST" }).catch(() => {});
  window.location.href = "/login";
}

/** Loads the current user, shows the "waiting for approval" screen, then the workspace. */
export function HubShell({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Profile | null>(null);

  useEffect(() => {
    api<{ user: Profile }>("/api/me")
      .then(({ user }) => setMe(user))
      .catch(() => (window.location.href = "/login"));
  }, []);

  if (!me) {
    return (
      <div className="h-full">
        <Spinner label="Opening your workspace…" />
      </div>
    );
  }
  if (me.status !== "approved") return <PendingScreen me={me} />;

  return (
    <HubProvider me={me}>
      <Workspace>{children}</Workspace>
    </HubProvider>
  );
}

function PendingScreen({ me }: { me: Profile }) {
  const rejected = me.status === "rejected";
  return (
    <main className="grid min-h-full place-items-center bg-gradient-to-b from-brand-50 to-white px-4">
      <div className="card w-full max-w-md p-8 text-center">
        <div className="mb-6 flex justify-center">
          <Logo />
        </div>
        <div className="text-4xl">{rejected ? "🚫" : "⏳"}</div>
        <h1 className="mt-3 text-xl font-bold">
          {rejected ? "Your account was not approved" : `Thanks for joining, ${me.full_name.split(" ")[0]}!`}
        </h1>
        <p className="mt-2 text-sm text-zinc-600">
          {rejected
            ? "Please contact the CodeSprintLabs team if you think this is a mistake."
            : "A mentor or admin needs to approve your account before you can access the workspace. Check back soon."}
        </p>
        <div className="mt-6 flex justify-center gap-2">
          {!rejected && (
            <button className="btn-primary" onClick={() => window.location.reload()}>
              Check again
            </button>
          )}
          <button className="btn-ghost" onClick={logout}>
            Log out
          </button>
        </div>
      </div>
    </main>
  );
}

function Workspace({ children }: { children: React.ReactNode }) {
  const [navOpen, setNavOpen] = useState(false);
  const pathname = usePathname();
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setNavOpen(false); // close the mobile drawer after navigating
  }

  return (
    <div className="flex h-full overflow-hidden">
      {navOpen && <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setNavOpen(false)} />}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 w-64 shrink-0 transition-transform md:static md:translate-x-0",
          navOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <Sidebar />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3 border-b border-zinc-200 px-4 py-2 md:hidden">
          <button onClick={() => setNavOpen(true)} className="rounded p-1.5 hover:bg-zinc-100" aria-label="Open menu">
            ☰
          </button>
          <Logo />
        </div>
        <main className="min-h-0 flex-1 overflow-y-auto scroll-thin">{children}</main>
      </div>
    </div>
  );
}

function NavLink({ href, icon, label, badge }: { href: string; icon: string; label: string; badge?: boolean }) {
  const pathname = usePathname();
  const active = href === "/hub" ? pathname === "/hub" : pathname.startsWith(href);
  return (
    <Link
      href={href}
      className={cn(
        "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition",
        active ? "bg-side-active font-semibold text-white" : "text-side-text hover:bg-side-hover",
        badge && !active && "font-bold text-white",
      )}
    >
      <span className="w-5 text-center">{icon}</span>
      <span className="truncate">{label}</span>
      {badge && !active && <span className="ml-auto h-2 w-2 rounded-full bg-pink-400" />}
    </Link>
  );
}

function Section({ title, onAdd, addLabel, children }: { title: string; onAdd?: () => void; addLabel?: string; children: React.ReactNode }) {
  return (
    <div className="mt-5">
      <div className="mb-1 flex items-center justify-between px-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-side-text/70">{title}</span>
        {onAdd && (
          <button onClick={onAdd} className="rounded px-1.5 text-side-text hover:bg-side-hover hover:text-white" aria-label={addLabel} title={addLabel}>
            +
          </button>
        )}
      </div>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

function Sidebar() {
  const { me, isStaff, isAdmin, channels, unread, dmPartner, profiles } = useHub();
  const [modal, setModal] = useState<null | "channel" | "dm" | "profile">(null);
  const publicChannels = channels.filter((c) => !c.is_dm);
  const dms = channels.filter((c) => c.is_dm);
  const pendingCount = isStaff ? profiles.filter((p) => p.status === "pending").length : 0;

  return (
    <div className="flex h-full flex-col bg-side">
      <div className="border-b border-white/10 px-4 py-4">
        <Logo dark />
      </div>

      <nav className="side-scroll flex-1 overflow-y-auto px-2 py-3">
        <div className="space-y-0.5">
          <NavLink href="/hub" icon="🏠" label="Home" />
          <NavLink href="/hub/reports" icon="📋" label="Daily report" />
          <NavLink href="/hub/tasks" icon="🗂️" label="Task board" />
          {isStaff && <NavLink href="/hub/dashboard" icon="📊" label="Mentor dashboard" />}
          {isStaff && (
            <NavLink href="/hub/members" icon="👥" label={pendingCount ? `Members (${pendingCount} pending)` : "Members"} badge={pendingCount > 0} />
          )}
        </div>

        <Section title="Channels" onAdd={isStaff ? () => setModal("channel") : undefined} addLabel="Create channel">
          {publicChannels.map((c) => (
            <NavLink key={c.id} href={`/hub/c/${c.id}`} icon="#" label={c.name ?? ""} badge={unread.has(c.id)} />
          ))}
        </Section>

        <Section title="Direct messages" onAdd={() => setModal("dm")} addLabel="New message">
          {dms.map((c) => {
            const p = dmPartner(c);
            return (
              <Link
                key={c.id}
                href={`/hub/c/${c.id}`}
                className={cn(
                  "flex items-center gap-2 rounded-md px-2 py-1 text-sm text-side-text hover:bg-side-hover",
                  unread.has(c.id) && "font-bold text-white",
                )}
              >
                <Avatar profile={p} size={20} className="rounded" />
                <span className="truncate">{p ? (p.id === me.id ? `${p.full_name} (you)` : p.full_name) : "…"}</span>
                {unread.has(c.id) && <span className="ml-auto h-2 w-2 rounded-full bg-pink-400" />}
              </Link>
            );
          })}
          {dms.length === 0 && <p className="px-2 py-1 text-xs text-side-text/60">No conversations yet</p>}
        </Section>
      </nav>

      <button
        onClick={() => setModal("profile")}
        className="flex items-center gap-3 border-t border-white/10 px-4 py-3 text-left hover:bg-side-hover"
      >
        <Avatar profile={me} size={34} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-white">{me.full_name}</span>
          <span className="block truncate text-xs text-side-text/70">{me.title || me.role}</span>
        </span>
        <span className="text-side-text">⚙</span>
      </button>

      {modal === "channel" && <NewChannelModal onClose={() => setModal(null)} />}
      {modal === "dm" && <NewDmModal onClose={() => setModal(null)} />}
      {modal === "profile" && <ProfileModal onClose={() => setModal(null)} isAdmin={isAdmin} />}
    </div>
  );
}

function NewChannelModal({ onClose }: { onClose: () => void }) {
  const { refreshChannels } = useHub();
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { channel } = await api<{ channel: { id: string } }>("/api/channels", { body: { name, description } });
      await refreshChannels();
      onClose();
      router.push(`/hub/c/${channel.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Create a channel">
      <form onSubmit={create} className="space-y-4">
        <div>
          <label className="label" htmlFor="ch-name">Name</label>
          <div className="flex items-center gap-2">
            <span className="text-zinc-400">#</span>
            <input id="ch-name" className="input" placeholder="batch-3-web" value={name} required
              onChange={(e) => setName(e.target.value.toLowerCase().replace(/\s+/g, "-"))} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="ch-desc">Description</label>
          <input id="ch-desc" className="input" placeholder="What is this channel about?" value={description}
            onChange={(e) => setDescription(e.target.value)} />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy}>Create</button>
        </div>
      </form>
    </Modal>
  );
}

function NewDmModal({ onClose }: { onClose: () => void }) {
  const { profiles, me, refreshChannels } = useHub();
  const router = useRouter();
  const [q, setQ] = useState("");
  const people = profiles
    .filter((p) => p.status === "approved")
    .filter((p) => (p.full_name + " " + p.email + " " + p.title).toLowerCase().includes(q.toLowerCase()));

  async function open(userId: string) {
    const { channelId } = await api<{ channelId: string }>("/api/dm", { body: { userId } });
    await refreshChannels();
    onClose();
    router.push(`/hub/c/${channelId}`);
  }

  return (
    <Modal open onClose={onClose} title="New message">
      <input className="input" placeholder="Search people…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <ul className="mt-3 max-h-80 divide-y divide-zinc-100 overflow-y-auto">
        {people.map((p) => (
          <li key={p.id}>
            <button onClick={() => open(p.id)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-zinc-50">
              <Avatar profile={p} size={32} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">
                  {p.full_name} {p.id === me.id && <span className="font-normal text-zinc-400">(you)</span>}
                </span>
                <span className="block truncate text-xs text-zinc-500">{p.title || p.email}</span>
              </span>
              <RoleBadge role={p.role} />
            </button>
          </li>
        ))}
        {people.length === 0 && <li className="py-6 text-center text-sm text-zinc-400">No one found</li>}
      </ul>
    </Modal>
  );
}

function ProfileModal({ onClose, isAdmin }: { onClose: () => void; isAdmin: boolean }) {
  const { me, setMe, refreshProfiles } = useHub();
  const [fullName, setFullName] = useState(me.full_name);
  const [title, setTitle] = useState(me.title);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { user } = await api<{ user: Profile }>("/api/me", { method: "PATCH", body: { full_name: fullName, title } });
      setMe(user);
      await refreshProfiles();
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Your profile">
      <div className="mb-5 flex items-center gap-3">
        <Avatar profile={me} size={48} />
        <div>
          <div className="font-semibold">{me.full_name}</div>
          <div className="flex items-center gap-2 text-sm text-zinc-500">
            {me.email} <RoleBadge role={me.role} />
          </div>
        </div>
      </div>
      <form onSubmit={save} className="space-y-4">
        <div>
          <label className="label" htmlFor="pf-name">Full name</label>
          <input id="pf-name" className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
        </div>
        <div>
          <label className="label" htmlFor="pf-title">Title</label>
          <input id="pf-title" className="input" placeholder="e.g. Web Development Intern – Batch 3" value={title}
            onChange={(e) => setTitle(e.target.value)} />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex items-center justify-between gap-2">
          <button type="button" className="btn-ghost text-red-600" onClick={logout}>Log out</button>
          <div className="flex gap-2">
            <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
            <button className="btn-primary" disabled={busy}>Save</button>
          </div>
        </div>
      </form>
      {isAdmin && <p className="mt-4 text-xs text-zinc-400">You are an admin: manage roles from Members.</p>}
    </Modal>
  );
}
