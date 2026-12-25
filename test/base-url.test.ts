/**
 * Tests that every API request honours the configured baseUrl
 */

import { test } from "@cross/test";
import { assertEquals } from "@std/assert";
import { StravaClient } from "../src/client.ts";
import { DEFAULT_BASE_URL } from "../src/constants.ts";
import { MemoryTokenStore } from "../src/auth/token-store.ts";

/**
 * Create a client pre-loaded with a valid (non-expired) token and a custom token store.
 */
async function createAuthenticatedClient(baseUrl?: string): Promise<{ client: StravaClient; store: MemoryTokenStore }> {
    const store = new MemoryTokenStore();
    await store.set({
        accessToken: "test-access-token",
        refreshToken: "test-refresh-token",
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        tokenType: "Bearer",
    });

    const client = new StravaClient({
        clientId: "12345",
        clientSecret: "secret",
        baseUrl,
        tokenStore: store,
    });

    return { client, store };
}

function jsonResponse(body: unknown, init?: ResponseInit): Response {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "Content-Type": "application/json" },
        ...init,
    });
}

test("baseUrl - normal request uses the custom baseUrl", async () => {
    const originalFetch = globalThis.fetch;
    let requestedUrl = "";
    globalThis.fetch = ((input: RequestInfo | URL) => {
        requestedUrl = String(input);
        return Promise.resolve(jsonResponse({ id: 1 }));
    }) as typeof fetch;

    const { client } = await createAuthenticatedClient("https://api.example.test/v3");
    try {
        await client.request({ method: "GET", path: "/athlete" });
        assertEquals(requestedUrl, "https://api.example.test/v3/athlete");
        assertEquals(client.baseUrl, "https://api.example.test/v3");
    } finally {
        client.destroy();
        globalThis.fetch = originalFetch;
    }
});

test("baseUrl - default URL is used when baseUrl is not given", async () => {
    const originalFetch = globalThis.fetch;
    let requestedUrl = "";
    globalThis.fetch = ((input: RequestInfo | URL) => {
        requestedUrl = String(input);
        return Promise.resolve(jsonResponse({ id: 1 }));
    }) as typeof fetch;

    const { client } = await createAuthenticatedClient();
    try {
        await client.request({ method: "GET", path: "/athlete" });
        assertEquals(requestedUrl, `${DEFAULT_BASE_URL}/athlete`);
        assertEquals(client.baseUrl, DEFAULT_BASE_URL);
    } finally {
        client.destroy();
        globalThis.fetch = originalFetch;
    }
});

test("baseUrl - a trailing slash is handled", async () => {
    const originalFetch = globalThis.fetch;
    let requestedUrl = "";
    globalThis.fetch = ((input: RequestInfo | URL) => {
        requestedUrl = String(input);
        return Promise.resolve(jsonResponse({ id: 1 }));
    }) as typeof fetch;

    const { client } = await createAuthenticatedClient("https://api.example.test/v3/");
    try {
        assertEquals(client.baseUrl, "https://api.example.test/v3");
        await client.request({ method: "GET", path: "/athlete" });
        assertEquals(requestedUrl, "https://api.example.test/v3/athlete");
    } finally {
        client.destroy();
        globalThis.fetch = originalFetch;
    }
});

test("baseUrl - uploads.create uses the custom baseUrl", async () => {
    const originalFetch = globalThis.fetch;
    let requestedUrl = "";
    globalThis.fetch = ((input: RequestInfo | URL) => {
        requestedUrl = String(input);
        return Promise.resolve(jsonResponse({ id: 1, id_str: "1" }));
    }) as typeof fetch;

    const { client } = await createAuthenticatedClient("https://api.example.test/v3");
    try {
        await client.uploads.create({ file: new Uint8Array([0, 1, 2]) });
        assertEquals(requestedUrl, "https://api.example.test/v3/uploads");
    } finally {
        client.destroy();
        globalThis.fetch = originalFetch;
    }
});

test("baseUrl - routes.downloadAsGPX uses the custom baseUrl", async () => {
    const originalFetch = globalThis.fetch;
    let requestedUrl = "";
    globalThis.fetch = ((input: RequestInfo | URL) => {
        requestedUrl = String(input);
        return Promise.resolve(new Response("<gpx></gpx>", { status: 200 }));
    }) as typeof fetch;

    const { client } = await createAuthenticatedClient("https://api.example.test/v3");
    try {
        const gpx = await client.routes.downloadAsGPX(42);
        assertEquals(requestedUrl, "https://api.example.test/v3/routes/42/export_gpx");
        assertEquals(gpx, "<gpx></gpx>");
    } finally {
        client.destroy();
        globalThis.fetch = originalFetch;
    }
});

test("baseUrl - routes.downloadAsTCX uses the custom baseUrl", async () => {
    const originalFetch = globalThis.fetch;
    let requestedUrl = "";
    globalThis.fetch = ((input: RequestInfo | URL) => {
        requestedUrl = String(input);
        return Promise.resolve(new Response("<tcx></tcx>", { status: 200 }));
    }) as typeof fetch;

    const { client } = await createAuthenticatedClient("https://api.example.test/v3");
    try {
        const tcx = await client.routes.downloadAsTCX(42);
        assertEquals(requestedUrl, "https://api.example.test/v3/routes/42/export_tcx");
        assertEquals(tcx, "<tcx></tcx>");
    } finally {
        client.destroy();
        globalThis.fetch = originalFetch;
    }
});
