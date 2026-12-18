interface Env {
  LIVEKIT_URL: string;
  LIVEKIT_API_KEY: string;
  LIVEKIT_API_SECRET: string;
  ASSETS: Fetcher;
}

function base64url(data: Uint8Array): string {
  let binary = "";
  for (const byte of data) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function createJWT(
  env: Env,
  video: Record<string, unknown>,
  identity?: string
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);

  const header = { alg: "HS256", typ: "JWT" };
  const payload: Record<string, unknown> = {
    iss: env.LIVEKIT_API_KEY,
    nbf: now - 5,
    exp: now + 600,
    video
  };

  if (identity) payload.sub = identity;

  const encoder = new TextEncoder();
  const unsigned =
    base64url(encoder.encode(JSON.stringify(header))) +
    "." +
    base64url(encoder.encode(JSON.stringify(payload)));

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(env.LIVEKIT_API_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(unsigned)
  );

  return unsigned + "." + base64url(new Uint8Array(signature));
}

async function livekitRequest(
  env: Env,
  method: string,
  body: Record<string, unknown>,
  grant: Record<string, unknown>
): Promise<any> {
  const host = env.LIVEKIT_URL
    .replace(/^wss:/, "https:")
    .replace(/^ws:/, "http:")
    .replace(/\/+$/, "");

  const jwt = await createJWT(env, grant);

  const response = await fetch(
    `${host}/twirp/livekit.RoomService/${method}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jwt}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    }
  );

  const result = await response.json() as any;

  if (!response.ok) {
    throw new Error(result.msg || result.message || "LiveKit request failed");
  }

  return result;
}

function jsonError(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/health" && request.method === "GET") {
      return Response.json({
        app: "SASINDU VOICE",
        status: "online"
      });
    }

    if (
      url.pathname.startsWith("/api/") &&
      (!env.LIVEKIT_URL || !env.LIVEKIT_API_KEY || !env.LIVEKIT_API_SECRET)
    ) {
      return jsonError("LiveKit configuration is missing", 500);
    }

    if (url.pathname === "/api/rooms" && request.method === "POST") {
      try {
        const bytes = crypto.getRandomValues(new Uint8Array(4));
        const roomName = "SG-" +
          Array.from(bytes, b => b.toString(16).padStart(2, "0"))
            .join("").toUpperCase();

        await livekitRequest(
          env,
          "CreateRoom",
          {
            name: roomName,
            maxParticipants: 4,
            emptyTimeout: 300,
            departureTimeout: 20
          },
          { roomCreate: true }
        );

        return Response.json({
          success: true,
          roomName,
          maxParticipants: 4
        });
      } catch (error) {
        console.error("Room creation error:", error);
        return jsonError("Could not create room", 500);
      }
    }

    if (url.pathname === "/api/token" && request.method === "POST") {
      try {
        const body = await request.json() as {
          roomName?: unknown;
          identity?: unknown;
        };

        const { roomName, identity } = body;

        if (
          typeof roomName !== "string" ||
          !/^SG-[A-F0-9]{8}$/.test(roomName) ||
          typeof identity !== "string" ||
          !/^[a-zA-Z0-9_-]{1,30}$/.test(identity)
        ) {
          return jsonError("Invalid room or identity", 400);
        }

        const rooms = await livekitRequest(
          env,
          "ListRooms",
          { names: [roomName] },
          { roomList: true }
        );

        if (!rooms.rooms?.length) {
          return jsonError("Room not found", 404);
        }

        const participantToken = await createJWT(
          env,
          {
            roomJoin: true,
            room: roomName,
            canPublish: true,
            canSubscribe: true
          },
          identity
        );

        return Response.json({
          serverUrl: env.LIVEKIT_URL,
          participantToken
        });
      } catch (error) {
        console.error("Token error:", error);
        return jsonError("Could not generate token", 500);
      }
    }

    if (url.pathname.startsWith("/api/")) {
      return jsonError("API endpoint not found", 404);
    }

    return env.ASSETS.fetch(request);
  }
};
