export { POST, dynamic } from "../../telegram/webhook/route";

export async function GET() {
  return new Response("Not found", { status: 404 });
}
