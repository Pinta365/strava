/**
 * One-time browser login against the real Strava API.
 *
 * Starts a local callback server, prints the authorization URL, exchanges the returned code and stores the tokens in the
 * (git-ignored) token file. After this, `deno task live:smoke` refreshes tokens automatically.
 *
 * Usage: deno task live:auth
 */

import { createLiveClient, redirectUri, tokenFile } from "./env.ts";

const client = createLiveClient();
const callback = new URL(redirectUri);
const state = crypto.randomUUID();

const authUrl = client.getAuthorizationUrl({
    scope: ["read", "read_all", "profile:read_all", "activity:read_all"],
    state,
    approvalPrompt: "force",
});

const controller = new AbortController();

const server = Deno.serve(
    { hostname: callback.hostname, port: Number(callback.port) || 80, signal: controller.signal, onListen() {} },
    async (req) => {
        const url = new URL(req.url);
        if (url.pathname !== callback.pathname) {
            return new Response("Not found", { status: 404 });
        }

        const error = url.searchParams.get("error");
        const code = url.searchParams.get("code");
        let message: string;

        if (error) {
            message = `Authorization denied: ${error}`;
        } else if (url.searchParams.get("state") !== state) {
            message = "State mismatch, ignoring callback.";
        } else if (!code) {
            message = "No code in callback.";
        } else {
            try {
                await client.authenticate({ code });
                message = `Authenticated. Granted scopes: ${url.searchParams.get("scope") ?? "(unknown)"}. Tokens saved to ${tokenFile}.`;
            } catch (e) {
                message = `Token exchange failed: ${e instanceof Error ? e.message : String(e)}`;
            }
        }

        console.log(message);
        setTimeout(() => controller.abort(), 100);
        return new Response(`${message}\n\nYou can close this tab.`, { headers: { "content-type": "text/plain; charset=utf-8" } });
    },
);

console.log(`Listening on ${redirectUri}`);
console.log(`Open this URL in your browser and approve access:\n\n  ${authUrl}\n`);

await server.finished;
client.destroy();
