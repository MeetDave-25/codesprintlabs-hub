"use client";

import { useState } from "react";
import { ChannelList } from "@/components/hub/ChannelList";
import { NewChannelSheet, NewDmSheet } from "@/components/hub/sheets";
import { PageHeader } from "@/components/ui";

/** Channel + DM list (the Chat tab on mobile; an overview on desktop). */
export default function ChatIndexPage() {
  const [sheet, setSheet] = useState<"channel" | "dm" | null>(null);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader eyebrow="Team" title={<>Team <em>chat.</em></>} subtitle="Channels for everyone, plus private messages." />
      <div className="px-2 sm:px-6">
        <div className="card px-2 pb-3">
          <ChannelList variant="light" onNewChannel={() => setSheet("channel")} onNewDm={() => setSheet("dm")} />
        </div>
      </div>
      {sheet === "channel" && <NewChannelSheet onClose={() => setSheet(null)} />}
      {sheet === "dm" && <NewDmSheet onClose={() => setSheet(null)} />}
    </div>
  );
}
