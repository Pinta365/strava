/**
 * Shared setup for the live (real Strava API) development scripts.
 *
 * Reads credentials from environment variables (loaded from `local_test/.env` via `--env-file`, see `.env.example`).
 * These scripts are for local development only and are never run in CI.
 */

import { FileSystemTokenStore, StravaClient } from "../../mod.ts";

function required(name: string): string {
    const value = Deno.env.get(name);
    if (!value || value.startsWith("your_")) {
        console.error(
            `Missing ${name}. Fill in local_test/.env (template: .env.example), then run via the deno task (it passes --env-file=local_test/.env).`,
        );
        Deno.exit(1);
    }
    return value;
}

/** Redirect URI used for the one-time browser login. */
export const redirectUri = Deno.env.get("STRAVA_REDIRECT_URI") || "http://localhost:8787/callback";

/** Token file (git-ignored) shared by the live scripts. */
export const tokenFile = Deno.env.get("STRAVA_TOKEN_FILE") || "./local_test/.strava-tokens.json";

/** Create a client wired to the live credentials and token file. */
export function createLiveClient(): StravaClient {
    return new StravaClient({
        clientId: required("STRAVA_CLIENT_ID"),
        clientSecret: required("STRAVA_CLIENT_SECRET"),
        redirectUri,
        tokenStore: new FileSystemTokenStore(tokenFile),
    });
}
