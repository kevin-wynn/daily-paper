import type { APIRoute } from "astro";
import { getJobState, onJobUpdate, startFetchJob } from "../../lib/fetchJob";

// POST: kick off the background fetch job
export const POST: APIRoute = async () => {
  const existing = getJobState();
  if (existing && existing.phase !== "done" && existing.phase !== "idle") {
    return new Response(
      JSON.stringify({
        ok: true,
        message: "Job already running",
        state: existing,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }

  // Fire and forget — the job runs in the background
  startFetchJob().catch((err) =>
    console.error("[fetch-news] Job failed:", err),
  );

  return new Response(
    JSON.stringify({ ok: true, message: "Fetch job started" }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
};

// GET: SSE stream of job progress
export const GET: APIRoute = async () => {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      // Send current state immediately
      const state = getJobState();
      if (!state) {
        // No job has ever run — tell the client we're idle and close
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ phase: "idle" })}\n\n`),
        );
        controller.close();
        return;
      }
      controller.enqueue(encoder.encode(`data: ${JSON.stringify(state)}\n\n`));
      if (state.phase === "done") {
        controller.close();
        return;
      }

      // Subscribe to updates
      const unsub = onJobUpdate((s) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(s)}\n\n`));
          if (s.phase === "done") {
            controller.close();
            unsub();
          }
        } catch {
          unsub();
        }
      });

      // Safety timeout: close after 5 minutes
      setTimeout(() => {
        try {
          controller.close();
        } catch {}
        unsub();
      }, 300_000);
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
};
