/**
 * Tests that the direct-fetch paths (uploads, route downloads) throw the same typed errors as the rest of the library
 */

import { test } from "@cross/test";
import { assertEquals, assertInstanceOf } from "@std/assert";
import { StravaAuthError, StravaNotFoundError, StravaRateLimitError, StravaServerError } from "../src/errors.ts";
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

function errorResponse(status: number, body: unknown = { message: "nope" }): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });
}

async function captureError(fn: () => Promise<unknown>): Promise<unknown> {
    try {
        await fn();
    } catch (error) {
        return error;
    }
    return undefined;
}

test("uploads.create - throws StravaAuthError on 401", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (() => Promise.resolve(errorResponse(401))) as typeof fetch;

    const client = await authenticatedClient();
    try {
        const error = await captureError(() => client.uploads.create({ file: new Uint8Array([1, 2, 3]) }));
        assertInstanceOf(error, StravaAuthError);
        assertEquals((error as StravaAuthError).statusCode, 401);
    } finally {
        client.destroy();
        globalThis.fetch = originalFetch;
    }
});

test("uploads.create - throws StravaRateLimitError on 429", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (() => Promise.resolve(errorResponse(429))) as typeof fetch;

    const client = await authenticatedClient();
    try {
        const error = await captureError(() => client.uploads.create({ file: new Uint8Array([1]) }));
        assertInstanceOf(error, StravaRateLimitError);
        assertEquals((error as StravaRateLimitError).statusCode, 429);
    } finally {
        client.destroy();
        globalThis.fetch = originalFetch;
    }
});

test("uploads.create - throws StravaServerError on 503", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (() => Promise.resolve(errorResponse(503))) as typeof fetch;

    const client = await authenticatedClient();
    try {
        const error = await captureError(() => client.uploads.create({ file: new Uint8Array([1]) }));
        assertInstanceOf(error, StravaServerError);
        assertEquals((error as StravaServerError).statusCode, 503);
    } finally {
        client.destroy();
        globalThis.fetch = originalFetch;
    }
});

test("routes.downloadAsGPX - throws StravaNotFoundError on 404", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (() => Promise.resolve(errorResponse(404))) as typeof fetch;

    const client = await authenticatedClient();
    try {
        const error = await captureError(() => client.routes.downloadAsGPX(42));
        assertInstanceOf(error, StravaNotFoundError);
        assertEquals((error as StravaNotFoundError).statusCode, 404);
    } finally {
        client.destroy();
        globalThis.fetch = originalFetch;
    }
});

test("routes.downloadAsTCX - throws StravaAuthError on 403", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (() => Promise.resolve(errorResponse(403))) as typeof fetch;

    const client = await authenticatedClient();
    try {
        const error = await captureError(() => client.routes.downloadAsTCX(42));
        assertInstanceOf(error, StravaAuthError);
        assertEquals((error as StravaAuthError).statusCode, 403);
    } finally {
        client.destroy();
        globalThis.fetch = originalFetch;
    }
});
