import { NextRequest, NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { getPortalSession } from "@/lib/portal/auth";
import { getClientById } from "@/lib/portal/db";
import { ALLOWED_IMAGE_TYPES, MAX_UPLOAD_BYTES } from "@/lib/portal/types";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as HandleUploadBody;

    const jsonResponse = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const session = await getPortalSession();
        if (!session) {
          throw new Error("Unauthorized");
        }

        let targetClientId: string;
        if (session.role === "client") {
          if (!session.clientId) throw new Error("Unauthorized");
          const client = await getClientById(session.clientId);
          if (!client || !client.isActive) {
            throw new Error("Account is inactive");
          }
          targetClientId = client.id;
        } else {
          // Admin uploading on behalf of a specific client
          let parsedClientId = "";
          if (clientPayload) {
            try {
              const parsed = JSON.parse(clientPayload) as { clientId?: string };
              parsedClientId = parsed.clientId ?? "";
            } catch {
              parsedClientId = "";
            }
          }
          if (!parsedClientId) {
            throw new Error("Missing clientId for admin upload");
          }
          const client = await getClientById(parsedClientId);
          if (!client) {
            throw new Error("Client not found");
          }
          targetClientId = client.id;
        }

        const expectedPrefix = `portal/${targetClientId}/`;
        if (
          !pathname.startsWith(expectedPrefix) ||
          pathname.includes("..") ||
          pathname.includes("\\")
        ) {
          throw new Error("Invalid upload destination path");
        }

        return {
          allowedContentTypes: [...ALLOWED_IMAGE_TYPES],
          maximumSizeInBytes: MAX_UPLOAD_BYTES,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ clientId: targetClientId }),
        };
      },
    });

    return NextResponse.json(jsonResponse);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Upload initialization failed";
    const status = message === "Unauthorized" ? 401 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export const runtime = "nodejs";
