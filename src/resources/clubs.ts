/**
 * Clubs resource
 */

import type { StravaClient } from "../client.ts";
import type { ClubActivity, DetailedClub, SummaryAthlete, SummaryClub } from "../types/api.ts";
import { validatePositiveInteger } from "../utils/validators.ts";
import { buildPaginationQuery } from "../utils/pagination.ts";

/**
 * Resource for interacting with Strava clubs
 */
export class ClubsResource {
    constructor(private client: StravaClient) {}

    /**
     * Get club by ID
     */
    async getById(id: number): Promise<DetailedClub> {
        validatePositiveInteger(id, "id");
        return await this.client.request<DetailedClub>({
            method: "GET",
            path: `/clubs/${id}`,
        });
    }

    /**
     * List athlete clubs
     */
    async list(options?: { page?: number; perPage?: number }): Promise<SummaryClub[]> {
        return await this.client.request<SummaryClub[]>({
            method: "GET",
            path: "/athlete/clubs",
            query: buildPaginationQuery(options),
        });
    }

    /**
     * Get club members
     *
     * @deprecated Strava removed the club members endpoint (GET /clubs/{id}/members) on 2026-09-01. This method is retained for
     * backward compatibility but the request will now fail (e.g. with a 404). See the Strava API changelog for details.
     */
    async getMembers(id: number, options?: { page?: number; perPage?: number }): Promise<SummaryAthlete[]> {
        validatePositiveInteger(id, "id");
        return await this.client.request<SummaryAthlete[]>({
            method: "GET",
            path: `/clubs/${id}/members`,
            query: buildPaginationQuery(options),
        });
    }

    /**
     * Get club activities
     *
     * @deprecated Strava removed the club activities endpoint (GET /clubs/{id}/activities) on 2026-09-01. This method is retained
     * for backward compatibility but the request will now fail (e.g. with a 404). See the Strava API changelog for details.
     */
    async getActivities(id: number, options?: { page?: number; perPage?: number }): Promise<ClubActivity[]> {
        validatePositiveInteger(id, "id");
        return await this.client.request<ClubActivity[]>({
            method: "GET",
            path: `/clubs/${id}/activities`,
            query: buildPaginationQuery(options),
        });
    }

    /**
     * Get club admins
     *
     * @deprecated Strava removed the club admins endpoint (GET /clubs/{id}/admins) on 2026-09-01. This method is retained for
     * backward compatibility but the request will now fail (e.g. with a 404). See the Strava API changelog for details.
     */
    async getAdmins(id: number, options?: { page?: number; perPage?: number }): Promise<SummaryAthlete[]> {
        validatePositiveInteger(id, "id");
        return await this.client.request<SummaryAthlete[]>({
            method: "GET",
            path: `/clubs/${id}/admins`,
            query: buildPaginationQuery(options),
        });
    }
}
