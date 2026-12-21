import { handle, requireApproved } from "@/lib/server/auth";
import { listUsers } from "@/lib/server/lists";

export const GET = handle(async () => ({ users: await listUsers(await requireApproved()) }));
