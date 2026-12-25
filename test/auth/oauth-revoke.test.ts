/**
 * Tests for token revocation
 */

import { test } from "@cross/test";
import { assertEquals, assertInstanceOf, assertStringIncludes } from "@std/assert";
import { revokeToken } from "../../src/auth/oauth.ts";
import { StravaClient } from "../../src/client.ts";
import { MemoryTokenStore } from "../../src/auth/token-store.ts";
import { StravaAuthError } from "../../src/errors.ts";

interface CapturedRequest {
    url: string;
    init?: RequestInit;
}

test("revokeToken - posts to the revoke URL with Basic auth and form body", async () => {
    const originalFetch = globalThis.fetch;
    const captured: CapturedRequest = { url: "" };
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
        captured.url = String(input);
        captured.init = init;
        return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    try {
        await revokeToken("my-token", "12345", "s3cret");

        assertEquals(captured.url, "https://www.strava.com/oauth/revoke");
        assertEquals(captured.init?.method, "POST");

        const headers = captured.init?.headers as Record<string, string>;
        assertEquals(headers["Authorization"], `Basic ${btoa("12345:s3cret")}`);
        assertEquals(headers["Content-Type"], "application/x-www-form-urlencoded");
        assertEquals(captured.init?.body, "token=my-token");
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test("revokeToken - includes the token_type_hint when provided", async () => {
    const originalFetch = globalThis.fetch;
    const captured: CapturedRequest = { url: "" };
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
        captured.url = String(input);
        captured.init = init;
        return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    try {
        await revokeToken("my-refresh-token", "12345", "s3cret", "refresh_token");

        assertEquals(captured.init?.body, "token=my-refresh-token&token_type_hint=refresh_token");
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test("revokeToken - derives the revoke URL from a custom oauthBaseUrl", async () => {
    const originalFetch = globalThis.fetch;
    const captured: CapturedRequest = { url: "" };
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
        captured.url = String(input);
        captured.init = init;
        return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    try {
        await revokeToken("my-token", "12345", "s3cret", undefined, "http://localhost:9999/api/v3/oauth");
        assertEquals(captured.url, "http://localhost:9999/oauth/revoke");
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test("revokeToken - throws StravaAuthError on a 401 response", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (() =>
        Promise.resolve(
            new Response(JSON.stringify({ message: "Unauthorized" }), {
                status: 401,
                headers: { "Content-Type": "application/json" },
            }),
        )) as typeof fetch;

    let error: unknown;
    try {
        await revokeToken("my-token", "12345", "wrong-secret");
    } catch (caught) {
        error = caught;
    } finally {
        globalThis.fetch = originalFetch;
    }

    assertInstanceOf(error, StravaAuthError);
    assertEquals((error as StravaAuthError).statusCode, 401);
});

test("client.revoke - revokes the stored refresh token and clears the store", async () => {
    const originalFetch = globalThis.fetch;
    const captured: CapturedRequest = { url: "" };
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
        captured.url = String(input);
        captured.init = init;
        return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const store = new MemoryTokenStore();
    await store.set({
        accessToken: "access-token",
        refreshToken: "refresh-token",
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        tokenType: "Bearer",
    });
    const client = new StravaClient({ clientId: "12345", clientSecret: "s3cret", tokenStore: store });

    try {
        await client.revoke();

        assertEquals(captured.url, "https://www.strava.com/oauth/revoke");
        assertEquals(captured.init?.body, "token=refresh-token&token_type_hint=refresh_token");
        assertEquals(await store.get(), null);
    } finally {
        client.destroy();
        globalThis.fetch = originalFetch;
    }
});

test("client.revoke - falls back to the access token when no refresh token is stored", async () => {
    const originalFetch = globalThis.fetch;
    const captured: CapturedRequest = { url: "" };
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
        captured.url = String(input);
        captured.init = init;
        return Promise.resolve(new Response(null, { status: 200 }));
    }) as typeof fetch;

    const store = new MemoryTokenStore();
    await store.set({
        accessToken: "access-token",
        refreshToken: "",
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        tokenType: "Bearer",
    });
    const client = new StravaClient({ clientId: "12345", clientSecret: "s3cret", tokenStore: store });

    try {
        await client.revoke();

        assertStringIncludes(String(captured.init?.body), "token=access-token");
        assertStringIncludes(String(captured.init?.body), "token_type_hint=access_token");
        assertEquals(await store.get(), null);
    } finally {
        client.destroy();
        globalThis.fetch = originalFetch;
    }
});
