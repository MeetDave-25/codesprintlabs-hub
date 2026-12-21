"use client";

import { useState } from "react";
import { ChatInbox } from "@/components/hub/ChatInbox";
import { NewChannelSheet, NewDmSheet } from "@/components/hub/sheets";

/** Chat inbox: the Chat tab on phones, an overview on desktop. */
export default function ChatIndexPage() {
  const [sheet, setSheet] = useState<"channel" | "dm" | null>(null);
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="px-4 pt-5 text-[28px] leading-none font-bold tracking-[-0.035em] sm:px-6 sm:pt-8 sm:text-4xl">Chats</h1>
      <ChatInbox onNewDm={() => setSheet("dm")} onNewChannel={() => setSheet("channel")} />
      {sheet === "channel" && <NewChannelSheet onClose={() => setSheet(null)} />}
      {sheet === "dm" && <NewDmSheet onClose={() => setSheet(null)} />}
    </div>
  );
}
