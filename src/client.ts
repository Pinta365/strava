/**
 * Main Strava API client
 */

import { request } from "./http/request.ts";
import { RateLimiter } from "./http/rate-limiter.ts";
import { RequestDeduplicator } from "./http/deduplication.ts";
import { DEFAULT_OAUTH_BASE_URL, OAuthManager } from "./auth/oauth.ts";
import { getDefaultTokenStore, type TokenStore } from "./auth/token-store.ts";
import type { StravaScope } from "./auth/scopes.ts";
import type { RateLimitStrategy, RequestConfig, RetryConfig } from "./types/common.ts";
import { DEFAULT_BASE_URL } from "./constants.ts";

/**
 * Strip trailing slashes from a base URL so paths can be appended without producing a double slash.
 */
function stripTrailingSlash(url: string): string {
    return url.replace(/\/+$/, "");
}

/**
 * Client configuration options
 */
export interface ClientOptions {
    /** Strava client ID */
    clientId: string;
    /** Strava client secret */
    clientSecret: string;
    /** OAuth redirect URI */
    redirectUri?: string;
    /** Token storage implementation (default: auto-detected based on runtime) */
    tokenStore?: TokenStore;
    /**
     * Base URL for API requests (default: "https://www.strava.com/api/v3").
     *
     * Strava has announced a future base URL `https://v3.api.strava.com`. It is not live yet; availability is expected to be
     * announced in early 2027. You can opt in via this option once Strava confirms. The previously announced
     * `https://api-v3.strava.com` was withdrawn and must not be used.
     */
    baseUrl?: string;
    /**
     * OAuth base URL for the authorize/token endpoints (default: "https://www.strava.com/api/v3/oauth").
     *
     * OAuth URLs are not changing, but this can be overridden (e.g. for testing against a mock server). The revoke endpoint is
     * derived from this value.
     */
    oauthBaseUrl?: string;
    /** Request timeout in milliseconds (default: 30000) */
    timeout?: number;
    /** Retry configuration */
    retries?: RetryConfig;
    /** Rate limit handling strategy (default: "queue") */
    rateLimitStrategy?: RateLimitStrategy;
    /** Request deduplication window in milliseconds (default: 5000) */
    deduplicationWindow?: number;
    /** Normalize snake_case keys to camelCase (default: true) */
    normalizeKeys?: boolean;
    /** Transform ISO date strings to Date objects (default: true) */
    transformDates?: boolean;
    /** Flatten nested response structures (default: true) */
    flattenResponses?: boolean;
    /** Add computed fields (pace, duration, etc.) (default: true) */
    addComputedFields?: boolean;
}

/**
 * Authentication credentials
 */
export interface AuthCredentials {
    /** Authorization code from OAuth callback */
    code: string;
    /** Redirect URI used in authorization (optional, uses client default if not provided) */
    redirectUri?: string;
}

/**
 * Main Strava API client class
 */
export class StravaClient {
    private readonly options: Required<Omit<ClientOptions, "tokenStore" | "redirectUri">> & {
        tokenStore: TokenStore;
        redirectUri?: string;
    };
    private readonly oauthManager: OAuthManager;
    private readonly rateLimiter: RateLimiter;
    private readonly deduplicator: RequestDeduplicator;

    private _athletes?: AthletesResource;
    private _activities?: ActivitiesResource;
    private _segments?: SegmentsResource;
    private _segmentEfforts?: SegmentEffortsResource;
    private _clubs?: ClubsResource;
    private _gears?: GearsResource;
    private _routes?: RoutesResource;
    private _uploads?: UploadsResource;
    private _streams?: StreamsResource;

    /**
     * Create a new Strava API client
     * @param options - Client configuration options
     */
    constructor(options: ClientOptions) {
        this.options = {
            baseUrl: stripTrailingSlash(options.baseUrl || DEFAULT_BASE_URL),
            oauthBaseUrl: stripTrailingSlash(options.oauthBaseUrl || DEFAULT_OAUTH_BASE_URL),
            timeout: options.timeout || 30000,
            retries: options.retries || {},
            rateLimitStrategy: options.rateLimitStrategy || "queue",
            deduplicationWindow: options.deduplicationWindow || 5000,
            normalizeKeys: options.normalizeKeys ?? true,
            transformDates: options.transformDates ?? true,
            flattenResponses: options.flattenResponses ?? true,
            addComputedFields: options.addComputedFields ?? true,
            tokenStore: options.tokenStore || getDefaultTokenStore(),
            redirectUri: options.redirectUri,
            clientId: options.clientId,
            clientSecret: options.clientSecret,
        };

        this.oauthManager = new OAuthManager(
            this.options.clientId,
            this.options.clientSecret,
            this.options.tokenStore,
            this.options.oauthBaseUrl,
        );

        this.rateLimiter = new RateLimiter(this.options.rateLimitStrategy);
        this.deduplicator = new RequestDeduplicator(this.options.deduplicationWindow);
    }

    /**
     * The configured API base URL (without a trailing slash), used for all API requests.
     */
    get baseUrl(): string {
        return this.options.baseUrl;
    }

    /**
     * Authenticate with authorization code
     * @param credentials - Authentication credentials
     */
    async authenticate(credentials: AuthCredentials): Promise<void> {
        await this.oauthManager.authenticate(
            credentials.code,
            credentials.redirectUri || this.options.redirectUri,
        );
    }

    /**
     * Refresh access token
     */
    async refreshToken(): Promise<void> {
        await this.oauthManager.refreshToken();
    }

    /**
     * Revoke the stored token (deauthorize the app) and clear the token store.
     *
     * Revokes the stored refresh token, falling back to the access token, via Strava's revoke endpoint, then clears the token
     * store. This endpoint will become the ONLY deauthorization endpoint from 2027-06-01.
     */
    async revoke(): Promise<void> {
        await this.oauthManager.revoke();
    }

    /**
     * Get authorization URL for OAuth flow
     * @param options - Authorization URL options
     * @param options.redirectUri - Redirect URI (optional, uses client default if not provided)
     * @param options.scope - OAuth scopes to request
     * @param options.state - Optional state parameter for CSRF protection
     * @param options.approvalPrompt - Approval prompt behavior (default: "auto")
     * @returns Authorization URL to redirect user to
     */
    getAuthorizationUrl(options: {
        redirectUri?: string;
        scope: string[];
        state?: string;
        approvalPrompt?: "force" | "auto";
    }): string {
        return this.oauthManager.getAuthorizationUrl({
            redirectUri: options.redirectUri || this.options.redirectUri || "",
            scope: options.scope as unknown as StravaScope[],
            state: options.state,
            approvalPrompt: options.approvalPrompt,
        });
    }

    /**
     * Get current access token (for direct fetch calls)
     * @returns Current access token
     * @throws Error if not authenticated
     */
    async getAccessToken(): Promise<string> {
        const token = await this.oauthManager.getToken();
        if (!token) {
            throw new Error("Not authenticated. Call authenticate() first.");
        }
        return token.accessToken;
    }

    /**
     * Low-level request method
     * @param config - Request configuration
     * @returns Response data
     */
    async request<T>(config: RequestConfig): Promise<T> {
        const token = await this.oauthManager.getToken();
        if (!token) {
            throw new Error("Not authenticated. Call authenticate() first.");
        }

        return request<T>(config, {
            baseUrl: this.options.baseUrl,
            timeout: this.options.timeout,
            accessToken: token.accessToken,
            rateLimiter: this.rateLimiter,
            deduplicator: this.deduplicator,
            retryConfig: this.options.retries,
            normalizeKeys: this.options.normalizeKeys,
            transformDates: this.options.transformDates,
            flattenResponses: this.options.flattenResponses,
            addComputedFields: this.options.addComputedFields,
        });
    }

    /**
     * Athletes resource
     */
    get athletes(): AthletesResource {
        if (!this._athletes) {
            this._athletes = new AthletesResource(this);
        }
        return this._athletes;
    }

    /**
     * Activities resource
     */
    get activities(): ActivitiesResource {
        if (!this._activities) {
            this._activities = new ActivitiesResource(this);
        }
        return this._activities;
    }

    /**
     * Segments resource
     */
    get segments(): SegmentsResource {
        if (!this._segments) {
            this._segments = new SegmentsResource(this);
        }
        return this._segments;
    }

    /**
     * Segment efforts resource
     */
    get segmentEfforts(): SegmentEffortsResource {
        if (!this._segmentEfforts) {
            this._segmentEfforts = new SegmentEffortsResource(this);
        }
        return this._segmentEfforts;
    }

    /**
     * Clubs resource
     */
    get clubs(): ClubsResource {
        if (!this._clubs) {
            this._clubs = new ClubsResource(this);
        }
        return this._clubs;
    }

    /**
     * Gears resource
     */
    get gears(): GearsResource {
        if (!this._gears) {
            this._gears = new GearsResource(this);
        }
        return this._gears;
    }

    /**
     * Routes resource
     */
    get routes(): RoutesResource {
        if (!this._routes) {
            this._routes = new RoutesResource(this);
        }
        return this._routes;
    }

    /**
     * Uploads resource
     */
    get uploads(): UploadsResource {
        if (!this._uploads) {
            this._uploads = new UploadsResource(this);
        }
        return this._uploads;
    }

    /**
     * Streams resource
     */
    get streams(): StreamsResource {
        if (!this._streams) {
            this._streams = new StreamsResource(this);
        }
        return this._streams;
    }

    /**
     * Clean up resources (stop timers, clear caches)
     * Call this when you're done with the client to allow the process to exit
     */
    destroy(): void {
        this.deduplicator.destroy();
    }
}

import { AthletesResource } from "./resources/athletes.ts";
import { ActivitiesResource } from "./resources/activities.ts";
import { SegmentsResource } from "./resources/segments.ts";
import { SegmentEffortsResource } from "./resources/segment-efforts.ts";
import { ClubsResource } from "./resources/clubs.ts";
import { GearsResource } from "./resources/gears.ts";
import { RoutesResource } from "./resources/routes.ts";
import { UploadsResource } from "./resources/uploads.ts";
import { StreamsResource } from "./resources/streams.ts";
