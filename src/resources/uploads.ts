/**
 * Uploads resource
 */

import type { StravaClient } from "../client.ts";
import type { Upload } from "../types/api.ts";
import { createErrorFromResponse } from "../http/request.ts";
import { validatePositiveInteger } from "../utils/validators.ts";

/**
 * Options for creating an upload
 */
export interface CreateUploadOptions {
    /** Activity file (FIT, TCX, or GPX format) */
    file: File | Blob | Uint8Array;
    /** Activity name */
    name?: string;
    /** Activity description */
    description?: string;
    /** Whether activity was done on trainer */
    trainer?: boolean;
    /** Whether activity is a commute */
    commute?: boolean;
    /** File data type */
    dataType?: "fit" | "fit.gz" | "tcx" | "tcx.gz" | "gpx" | "gpx.gz";
    /** External ID for the activity */
    externalId?: string;
    /** Set the activity's visibility. Can only be a more restrictive visibility setting than the current one */
    visibility?: "followers_only" | "only_me";
}

/**
 * Resource for uploading activities to Strava
 */
export class UploadsResource {
    constructor(private client: StravaClient) {}

    /**
     * Create upload
     */
    async create(options: CreateUploadOptions): Promise<Upload> {
        const formData = new FormData();

        if (options.file instanceof File) {
            formData.append("file", options.file);
        } else if (options.file instanceof Blob) {
            formData.append("file", options.file, "activity.fit");
        } else {
            // Uint8Array
            const blob = new Blob([options.file as BlobPart], { type: "application/octet-stream" });
            formData.append("file", blob, "activity.fit");
        }

        if (options.name) {
            formData.append("name", options.name);
        }
        if (options.description) {
            formData.append("description", options.description);
        }
        if (options.trainer !== undefined) {
            formData.append("trainer", options.trainer ? "1" : "0");
        }
        if (options.commute !== undefined) {
            formData.append("commute", options.commute ? "1" : "0");
        }
        if (options.dataType) {
            formData.append("data_type", options.dataType);
        }
        if (options.externalId) {
            formData.append("external_id", options.externalId);
        }
        if (options.visibility) {
            formData.append("visibility", options.visibility);
        }

        // Use direct fetch for multipart/form-data
        const token = await this.getAccessToken();
        const response = await fetch(`${this.client.baseUrl}/uploads`, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${token}`,
            },
            body: formData,
        });

        if (!response.ok) {
            throw await createErrorFromResponse(response);
        }

        return await response.json() as Upload;
    }

    /**
     * Get upload by ID
     */
    async getById(id: number): Promise<Upload> {
        validatePositiveInteger(id, "id");
        return await this.client.request<Upload>({
            method: "GET",
            path: `/uploads/${id}`,
        });
    }

    private async getAccessToken(): Promise<string> {
        return await this.client.getAccessToken();
    }
}
