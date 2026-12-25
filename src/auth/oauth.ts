/**
 * OAuth 2.0 authentication flow for Strava API
 */

import type { TokenData, TokenStore } from "./token-store.ts";
import { StravaAuthError } from "../errors.ts";
import { formatScopes, parseScopes, type StravaScope } from "./scopes.ts";

/** Default OAuth base URL used for the authorize and token endpoints. */
export const DEFAULT_OAUTH_BASE_URL = "https://www.strava.com/api/v3/oauth";

/**
 * Default token revoke (deauthorization) URL.
 *
 * Note: the revoke/deauthorize endpoint lives under `/oauth/...` on www.strava.com, NOT under `/api/v3/oauth/...`.
 */
export const DEFAULT_OAUTH_REVOKE_URL = "https://www.strava.com/oauth/revoke";

const OAUTH_BASE_URL = DEFAULT_OAUTH_BASE_URL;

/**
 * Prompt used to disambiguate which token is being revoked.
 */
export type TokenTypeHint = "access_token" | "refresh_token";

/**
 * Strip trailing slashes from a base URL.
 */
function stripTrailingSlash(url: string): string {
    return url.replace(/\/+$/, "");
}

/**
 * Derive the revoke URL from a configured OAuth base URL.
 *
 * Authorize and token requests live under `/api/v3/oauth`, while revoke lives at `/oauth/revoke`. When a custom
 * `oauthBaseUrl` is supplied (e.g. a mock server) the same host is used with the revoke path.
 */
export function getRevokeUrl(oauthBaseUrl: string = DEFAULT_OAUTH_BASE_URL): string {
    const base = stripTrailingSlash(oauthBaseUrl);
    // If it is the standard OAuth base, replace the "/api/v3/oauth" suffix with "/oauth/revoke".
    if (base.endsWith("/api/v3/oauth")) {
        return `${base.slice(0, -"/api/v3/oauth".length)}/oauth/revoke`;
    }
    return `${base}/oauth/revoke`;
}

interface TokenResponse {
    token_type: string;
    expires_at: number;
    expires_in: number;
    refresh_token: string;
    access_token: string;
    athlete?: {
        id: number;
        [key: string]: unknown;
    };
}

interface AuthorizationUrlOptions {
    clientId: string;
    redirectUri: string;
    scope: StravaScope[];
    state?: string;
    approvalPrompt?: "force" | "auto";
    /** OAuth base URL for authorize/token endpoints (default: "https://www.strava.com/api/v3/oauth") */
    oauthBaseUrl?: string;
}

/**
 * Generate authorization URL
 */
export function getAuthorizationUrl(options: AuthorizationUrlOptions): string {
    const { clientId, redirectUri, scope, state, approvalPrompt = "auto", oauthBaseUrl = OAUTH_BASE_URL } = options;

    const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: formatScopes(scope),
        approval_prompt: approvalPrompt,
    });

    if (state) {
        params.append("state", state);
    }

    return `${stripTrailingSlash(oauthBaseUrl)}/authorize?${params.toString()}`;
}

/**
 * Exchange authorization code for tokens
 * @param code - Authorization code from OAuth callback
 * @param clientId - Strava client ID
 * @param clientSecret - Strava client secret
 * @param redirectUri - Redirect URI used in authorization (optional)
 * @param oauthBaseUrl - OAuth base URL for the token endpoint (optional)
 * @returns Token data
 */
export async function exchangeCode(
    code: string,
    clientId: string,
    clientSecret: string,
    redirectUri?: string,
    oauthBaseUrl: string = OAUTH_BASE_URL,
): Promise<TokenData> {
    const params = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: "authorization_code",
    });

    if (redirectUri) {
        params.append("redirect_uri", redirectUri);
    }

    const response = await fetch(`${stripTrailingSlash(oauthBaseUrl)}/token`, {
        method: "POST",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
    });

    if (!response.ok) {
        const error = await response.json().catch(() => ({ message: response.statusText }));
        throw new StravaAuthError(
            `Failed to exchange code: ${error.message || response.statusText}`,
            response.status,
            error,
        );
    }

    const data = await response.json() as TokenResponse;

    return {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiresAt: data.expires_at,
        tokenType: data.token_type,
        athleteId: data.athlete?.id,
    };
}

/**
 * Refresh access token using refresh token
 */
export async function refreshAccessToken(
    refreshToken: string,
    clientId: string,
    clientSecret: string,
    oauthBaseUrl: string = OAUTH_BASE_URL,
): Promise<TokenData> {
    const params = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
    });

    const response = await fetch(`${stripTrailingSlash(oauthBaseUrl)}/token`, {
        method: "POST",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
    });

    if (!response.ok) {
        const error = await response.json().catch(() => ({ message: response.statusText }));
        throw new StravaAuthError(
            `Failed to refresh token: ${error.message || response.statusText}`,
            response.status,
            error,
        );
    }

    const data = await response.json() as TokenResponse;

    return {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiresAt: data.expires_at,
        tokenType: data.token_type,
        athleteId: data.athlete?.id,
    };
}

/**
 * Revoke (deauthorize) an access or refresh token.
 *
 * Strava's revoke endpoint is `POST https://www.strava.com/oauth/revoke`, authenticated with HTTP Basic auth using the client
 * credentials. Revoking either the access or the refresh token revokes the associated tokens as well. This endpoint will become
 * the ONLY deauthorization endpoint from 2027-06-01.
 *
 * @param token - Access or refresh token to revoke
 * @param clientId - Strava client ID
 * @param clientSecret - Strava client secret
 * @param tokenTypeHint - Optional hint indicating the type of the supplied token
 * @param oauthBaseUrl - OAuth base URL used to derive the revoke endpoint (optional)
 * @throws {StravaAuthError} If Strava responds with a non-2xx status
 */
export async function revokeToken(
    token: string,
    clientId: string,
    clientSecret: string,
    tokenTypeHint?: TokenTypeHint,
    oauthBaseUrl: string = OAUTH_BASE_URL,
): Promise<void> {
    const params = new URLSearchParams({ token });
    if (tokenTypeHint) {
        params.append("token_type_hint", tokenTypeHint);
    }

    const response = await fetch(getRevokeUrl(oauthBaseUrl), {
        method: "POST",
        headers: {
            "Authorization": `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
            "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
    });

    if (!response.ok) {
        const error = await response.json().catch(() => ({ message: response.statusText }));
        throw new StravaAuthError(
            `Failed to revoke token: ${error.message || response.statusText}`,
            response.status,
            error,
        );
    }
}

/**
 * Check if token is expired or about to expire
 */
export function isTokenExpired(token: TokenData, bufferSeconds: number = 300): boolean {
    const now = Math.floor(Date.now() / 1000);
    return token.expiresAt <= (now + bufferSeconds);
}

/**
 * OAuth manager for handling authentication and token refresh
 */
export class OAuthManager {
    private tokenStore: TokenStore;
    private clientId: string;
    private clientSecret: string;
    private oauthBaseUrl: string;

    /**
     * Create a new OAuth manager
     * @param clientId - Strava client ID
     * @param clientSecret - Strava client secret
     * @param tokenStore - Token storage implementation
     * @param oauthBaseUrl - OAuth base URL for authorize/token/revoke endpoints (optional)
     */
    constructor(clientId: string, clientSecret: string, tokenStore: TokenStore, oauthBaseUrl: string = OAUTH_BASE_URL) {
        this.clientId = clientId;
        this.clientSecret = clientSecret;
        this.tokenStore = tokenStore;
        this.oauthBaseUrl = oauthBaseUrl;
    }

    /**
     * Get authorization URL
     * @param options - Authorization URL options
     * @returns Authorization URL to redirect user to
     */
    getAuthorizationUrl(options: Omit<AuthorizationUrlOptions, "clientId">): string {
        return getAuthorizationUrl({
            ...options,
            oauthBaseUrl: this.oauthBaseUrl,
            clientId: this.clientId,
        });
    }

    /**
     * Exchange code and store tokens
     * @param code - Authorization code from OAuth callback
     * @param redirectUri - Redirect URI used in authorization (optional)
     * @returns Token data
     */
    async authenticate(code: string, redirectUri?: string): Promise<TokenData> {
        const token = await exchangeCode(code, this.clientId, this.clientSecret, redirectUri, this.oauthBaseUrl);
        await this.tokenStore.set(token);
        return token;
    }

    /**
     * Get current token, refreshing if needed
     * @returns Token data or null if not authenticated
     */
    async getToken(): Promise<TokenData | null> {
        const token = await this.tokenStore.get();
        if (!token) {
            return null;
        }

        // Refresh if expired or about to expire
        if (isTokenExpired(token)) {
            try {
                const newToken = await refreshAccessToken(
                    token.refreshToken,
                    this.clientId,
                    this.clientSecret,
                    this.oauthBaseUrl,
                );
                const refreshedToken: TokenData = {
                    ...newToken,
                    scope: token.scope,
                    athleteId: token.athleteId || newToken.athleteId,
                };
                await this.tokenStore.set(refreshedToken);
                return refreshedToken;
            } catch (error) {
                await this.tokenStore.clear();
                throw error;
            }
        }

        return token;
    }

    /**
     * Manually refresh token
     * @returns New token data
     */
    async refreshToken(): Promise<TokenData> {
        const token = await this.tokenStore.get();
        if (!token) {
            throw new StravaAuthError("No token available to refresh");
        }

        const newToken = await refreshAccessToken(
            token.refreshToken,
            this.clientId,
            this.clientSecret,
            this.oauthBaseUrl,
        );

        const refreshedToken: TokenData = {
            ...newToken,
            scope: token.scope,
            athleteId: token.athleteId || newToken.athleteId,
        };

        await this.tokenStore.set(refreshedToken);
        return refreshedToken;
    }

    /**
     * Get current scopes
     * @returns Array of current OAuth scopes
     */
    async getScopes(): Promise<StravaScope[]> {
        const token = await this.tokenStore.get();
        if (!token || !token.scope) {
            return [];
        }
        return parseScopes(token.scope);
    }

    /**
     * Revoke the stored token and clear the token store.
     *
     * Revokes the stored refresh token, falling back to the access token when no refresh token is present. The token store is
     * cleared only after a successful revoke; on failure the error is thrown and the stored token is kept so the call can be retried.
     *
     * @param tokenTypeHint - Optional hint indicating which token to revoke (defaults to the refresh token when available)
     */
    async revoke(tokenTypeHint?: TokenTypeHint): Promise<void> {
        const token = await this.tokenStore.get();

        if (token) {
            let hint: TokenTypeHint;
            let value: string;

            if (tokenTypeHint === "access_token") {
                hint = "access_token";
                value = token.accessToken || token.refreshToken;
            } else if (tokenTypeHint === "refresh_token") {
                hint = "refresh_token";
                value = token.refreshToken || token.accessToken;
            } else if (token.refreshToken) {
                hint = "refresh_token";
                value = token.refreshToken;
            } else {
                hint = "access_token";
                value = token.accessToken;
            }

            await revokeToken(value, this.clientId, this.clientSecret, hint, this.oauthBaseUrl);
        }

        await this.tokenStore.clear();
    }

    /**
     * Clear stored tokens
     */
    async clearTokens(): Promise<void> {
        await this.tokenStore.clear();
    }
}
