import { redirect } from "next/navigation";
import { getServerCookieSession } from "@/lib/auth/session";
import { listChatSessions } from "@/lib/services/chat-service";
import {
  ChatWorkspace,
  type ChatSessionSummary,
} from "@/components/chat-workspace";

export default async function ChatPage() {
  const session = await getServerCookieSession();
  if (!session) {
    redirect("/login");
  }

  const rows = await listChatSessions(session.user.id);
  const initialSessions: ChatSessionSummary[] = rows.map((row) => ({
    id: row.id,
    title: row.title,
    turnCount: row.turnCount,
    updatedAt: row.updatedAt.toISOString(),
  }));

  return <ChatWorkspace initialSessions={initialSessions} />;
}
