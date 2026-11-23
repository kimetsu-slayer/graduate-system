import { NextRequest } from "next/server";
import { getServerBackendBaseUrl } from "@/lib/backend-origin.server";

/**
 * Public image proxy for approved landing-page announcement poster images.
 * Backend enforces `memo.isPublic && !memo.isArchived && attachment.kind === "IMAGE"`.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!id || !/^[a-zA-Z0-9-]+$/.test(id)) {
    return Response.json({ error: "Invalid attachment id" }, { status: 400 });
  }

  const backendUrl = getServerBackendBaseUrl();
  const targetUrl = `${backendUrl}/api/memos/public/attachments/${encodeURIComponent(id)}`;

  try {
    const response = await fetch(targetUrl, { cache: "no-store" });
    if (!response.ok) {
      return new Response(response.body, {
        status: response.status,
        headers: { "Content-Type": "application/json" },
      });
    }

    const contentType =
      response.headers.get("Content-Type") || "application/octet-stream";

    return new Response(response.body, {
      status: response.status,
      headers: {
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return Response.json(
      { error: "Failed to load announcement image" },
      { status: 502 },
    );
  }
}
