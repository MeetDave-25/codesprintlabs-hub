"use client";

import { Bell, ChevronRight, LogOut, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Avatar, RoleBadge, Sheet } from "@/components/ui";
import { api } from "@/lib/api-client";
import { mobileTabs, navFor } from "@/lib/nav";
import type { Profile } from "@/lib/types";
import { logout } from "./actions";
import { InstallMenuRow } from "./InstallApp";
import { useHub } from "./HubContext";
import type { SheetName } from "./HubShell";

export function NewChannelSheet({ onClose }: { onClose: () => void }) {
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
    <Sheet open onClose={onClose} title="Create a channel">
      <form onSubmit={create} className="space-y-4">
        <div>
          <label className="label" htmlFor="ch-name">Name</label>
          <div className="relative">
            <span className="absolute top-1/2 left-4 -translate-y-1/2 text-muted">#</span>
            <input id="ch-name" className="input pl-8" placeholder="batch-3-web" value={name} required autoFocus
              onChange={(e) => setName(e.target.value.toLowerCase().replace(/\s+/g, "-"))} />
          </div>
          <p className="hint">Lowercase letters, numbers, - and _</p>
        </div>
        <div>
          <label className="label" htmlFor="ch-desc">Description</label>
          <input id="ch-desc" className="input" placeholder="What is this channel about?" value={description}
            onChange={(e) => setDescription(e.target.value)} />
        </div>
        {error && <Alert tone="error">{error}</Alert>}
        <button className="btn-primary w-full" disabled={busy}>Create channel</button>
      </form>
    </Sheet>
  );
}

export function NewDmSheet({ onClose }: { onClose: () => void }) {
  const { profiles, me, refreshChannels, online } = useHub();
  const router = useRouter();
  const [q, setQ] = useState("");
  const people = profiles
    .filter((p) => p.status === "approved")
    .filter((p) => `${p.full_name} ${p.email} ${p.title}`.toLowerCase().includes(q.toLowerCase()));

  async function open(userId: string) {
    const { channelId } = await api<{ channelId: string }>("/api/dm", { body: { userId } });
    await refreshChannels();
    onClose();
    router.push(`/hub/c/${channelId}`);
  }

  return (
    <Sheet open onClose={onClose} title="New message">
      <div className="relative">
        <Search size={18} className="absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
        <input className="input pl-11" placeholder="Search people" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      </div>
      <ul className="mt-3 -mx-2">
        {people.map((p) => (
          <li key={p.id}>
            <button onClick={() => open(p.id)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-2 text-left hover:bg-cream-2">
              <Avatar profile={p} size={40} online={p.id !== me.id ? online.has(p.id) : undefined} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">
                  {p.full_name} {p.id === me.id && <span className="font-normal text-muted">(you)</span>}
                </span>
                <span className="block truncate text-sm text-muted">{p.title || p.email}</span>
              </span>
              <RoleBadge role={p.role} />
            </button>
          </li>
        ))}
        {people.length === 0 && <li className="py-8 text-center text-sm text-muted">No one found</li>}
      </ul>
    </Sheet>
  );
}

export function ProfileSheet({ onClose }: { onClose: () => void }) {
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
    <Sheet open onClose={onClose} title="Your profile">
      <div className="mb-5 flex items-center gap-3 rounded-3xl bg-ink p-4 text-cream">
        <Avatar profile={me} size={52} />
        <div className="min-w-0">
          <div className="truncate text-lg font-semibold">{me.full_name}</div>
          <div className="flex items-center gap-2 text-sm text-cream/60">
            <span className="truncate">{me.email}</span>
            <RoleBadge role={me.role} className="bg-lime text-ink" />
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
        {error && <Alert tone="error">{error}</Alert>}
        <button className="btn-primary w-full" disabled={busy}>Save changes</button>
        <button type="button" className="btn-danger w-full" onClick={logout}>
          <LogOut size={17} /> Log out
        </button>
      </form>
    </Sheet>
  );
}

/** Mobile "More" menu: Team, staff pages, profile, log out. */
export function MenuSheet({ onClose, openSheet }: { onClose: () => void; openSheet: (s: SheetName) => void }) {
  const { me, isStaff } = useHub();
  const tabs = new Set(mobileTabs(isStaff).map((t) => t.href));
  const items = navFor(isStaff).filter((n) => !tabs.has(n.href));

  return (
    <Sheet open onClose={onClose} title="Menu">
      <button onClick={() => openSheet("profile")} className="flex w-full items-center gap-3 rounded-3xl bg-ink p-4 text-left text-cream">
        <Avatar profile={me} size={44} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{me.full_name}</span>
          <span className="block text-sm text-cream/60">Edit profile</span>
        </span>
        <ChevronRight size={18} className="text-cream/50" />
      </button>

      <InstallMenuRow className="mt-4" onShowSteps={() => openSheet("install")} />

      <button onClick={() => openSheet("notifications")} className="mt-4 flex min-h-14 w-full items-center gap-3 rounded-3xl border border-line px-4 text-left hover:bg-cream-2">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-lime"><Bell size={18} /></span>
        <span className="flex-1 font-medium">Notifications</span>
        <ChevronRight size={18} className="text-faint" />
      </button>

      {items.length > 0 && (
        <div className="mt-4 overflow-hidden rounded-3xl border border-line">
          {items.map((n) => {
            const Icon = n.icon;
            return (
              <Link key={n.href} href={n.href} onClick={onClose} className="flex min-h-14 items-center gap-3 border-b border-line px-4 last:border-0 hover:bg-cream-2">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-lime"><Icon size={18} /></span>
                <span className="flex-1 font-medium">{n.label}</span>
                <ChevronRight size={18} className="text-faint" />
              </Link>
            );
          })}
        </div>
      )}

      <button className="btn-danger mt-4 w-full" onClick={logout}>
        <LogOut size={17} /> Log out
      </button>
    </Sheet>
  );
}
