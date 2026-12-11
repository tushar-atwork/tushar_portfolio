import { handleSend } from "@/lib/contact/handlers";

export const dynamic = "force-dynamic";
export const POST = (request: Request) => handleSend(request);
