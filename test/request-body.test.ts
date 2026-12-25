/**
 * Tests that JSON request bodies are sent with snake_case keys
 */

import { test } from "@cross/test";
import { assertEquals } from "@std/assert";
import { StravaClient } from "../src/client.ts";
import { MemoryTokenStore } from "../src/auth/token-store.ts";

async function authenticatedClient(): Promise<StravaClient> {
    const store = new MemoryTokenStore();
    await store.set({
        accessToken: "test-access-token",
        refreshToken: "test-refresh-token",
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        tokenType: "Bearer",
    });
    return new StravaClient({ clientId: "12345", clientSecret: "secret", tokenStore: store });
}

function jsonResponse(body: unknown): Response {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "Content-Type": "application/json" },
    });
}

test("request body - activities.create sends snake_case keys and leaves the tags map untouched", async () => {
    const originalFetch = globalThis.fetch;
    let body: Record<string, unknown> = {};
    globalThis.fetch = ((_input: RequestInfo | URL, init?: RequestInit) => {
        body = JSON.parse(String(init?.body));
        return Promise.resolve(jsonResponse({ id: 1 }));
    }) as typeof fetch;

    const client = await authenticatedClient();
    try {
        await client.activities.create({
            name: "Morning Run",
            type: "Run",
            sportType: "Run",
            startDateLocal: "2026-11-01T08:00:00Z",
            elapsedTime: 1800,
            tags: { WithPet: true, Recovery: false },
            visibility: "followers_only",
        });

        assertEquals(body.start_date_local, "2026-11-01T08:00:00Z");
        assertEquals(body.elapsed_time, 1800);
        assertEquals(body.sport_type, "Run");
        assertEquals(body.visibility, "followers_only");
        assertEquals(body.tags, { WithPet: true, Recovery: false });
        assertEquals("startDateLocal" in body, false);
        assertEquals("elapsedTime" in body, false);
        assertEquals("sportType" in body, false);
    } finally {
        client.destroy();
        globalThis.fetch = originalFetch;
    }
});

test("request body - activities.update sends snake_case keys", async () => {
    const originalFetch = globalThis.fetch;
    let body: Record<string, unknown> = {};
    globalThis.fetch = ((_input: RequestInfo | URL, init?: RequestInit) => {
        body = JSON.parse(String(init?.body));
        return Promise.resolve(jsonResponse({ id: 1 }));
    }) as typeof fetch;

    const client = await authenticatedClient();
    try {
        await client.activities.update(1, { sportType: "Ride", gearId: "g123", visibility: "only_me" });

        assertEquals(body.sport_type, "Ride");
        assertEquals(body.gear_id, "g123");
        assertEquals(body.visibility, "only_me");
    } finally {
        client.destroy();
        globalThis.fetch = originalFetch;
    }
});
