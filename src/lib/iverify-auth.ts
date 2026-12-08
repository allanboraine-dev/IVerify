import { NextResponse } from "next/server";

const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

/**
 * Basic sliding-window rate limiter and same-origin / API-key guard
 * for sensitive endpoints (/api/enroll, /api/verify).
 */
export function guardApiRequest(
  request: Request,
  bucketKey: string,
  maxRequests = 30,
  windowMs = 60_000
): NextResponse | null {
  // 1. Optional API key enforcement when configured in environment
  const configuredKey = process.env.IVERIFY_API_KEY;
  if (configuredKey) {
    const provided = request.headers.get("x-iverify-api-key");
    if (provided !== configuredKey) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  } else {
    // 2. Same-origin check for browser POST/PUT requests
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host) {
          return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
        }
      } catch {
        return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
      }
    }
  }

  // 3. In-memory rate limiting per IP + bucket
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local";
  const key = `${bucketKey}:${ip}`;
  const now = Date.now();
  const entry = rateLimitBuckets.get(key);

  if (!entry || now > entry.resetAt) {
    rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }

  if (entry.count >= maxRequests) {
    return NextResponse.json(
      { error: "Too many requests. Please try again shortly." },
      { status: 429 }
    );
  }

  entry.count += 1;
  return null;
}
