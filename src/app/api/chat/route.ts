import { handleChat } from "@/lib/chat/handler";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
export const POST = (request: Request) => handleChat(request);
