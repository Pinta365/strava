/**
 * Read-only smoke test against the real Strava API.
 *
 * Calls every read endpoint the library wraps for the authenticated athlete and reports pass/fail/skip per method,
 * plus the raw rate-limit headers Strava returns. It never creates, updates or deletes anything.
 *
 * Usage: deno task live:auth   (once)
 *        deno task live:smoke
 */

import { createLiveClient } from "./env.ts";

type Result = { name: string; status: "pass" | "fail" | "skip"; detail: string };

const client = createLiveClient();
const results: Result[] = [];

// deno-lint-ignore no-explicit-any
type Any = any;

async function check<T>(name: string, fn: () => Promise<T>, describe: (value: T) => string = () => ""): Promise<T | undefined> {
    try {
        const value = await fn();
        results.push({ name, status: "pass", detail: describe(value) });
        return value;
    } catch (e) {
        const status = (e as Any)?.statusCode;
        results.push({ name, status: "fail", detail: `${status ? `[${status}] ` : ""}${e instanceof Error ? e.message : String(e)}` });
        return undefined;
    }
}

function skip(name: string, reason: string): void {
    results.push({ name, status: "skip", detail: reason });
}

const count = (v: unknown[]) => `${v.length} item(s)`;

// Raw request to show which rate-limit headers Strava actually sends.
const rateLimitHeaders: Record<string, string> = {};
await check("raw GET /athlete (headers)", async () => {
    const res = await fetch(`${client.baseUrl}/athlete`, { headers: { Authorization: `Bearer ${await client.getAccessToken()}` } });
    await res.body?.cancel();
    res.headers.forEach((value, key) => {
        if (key.toLowerCase().includes("ratelimit")) rateLimitHeaders[key] = value;
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.status;
}, (s) => `HTTP ${s}`);

const athlete = await check("athletes.get", () => client.athletes.get(), (a: Any) => `${a.firstname ?? ""} ${a.lastname ?? ""} (id ${a.id})`);

if (athlete) {
    await check("athletes.getStats", () => client.athletes.getStats((athlete as Any).id));
} else {
    skip("athletes.getStats", "no athlete");
}

const activities = await check("activities.list", () => client.activities.list({ perPage: 5 }), count);
const activityId: number | undefined = (activities as Any)?.[0]?.id;

let activity: Any;
if (activityId) {
    activity = await check("activities.getById", () => client.activities.getById(activityId), (a: Any) => `"${a.name}" (${a.sportType ?? a.type})`);
    await check("activities.getLaps", () => client.activities.getLaps(activityId), count);
    await check("activities.getZones", () => client.activities.getZones(activityId), count);
    await check("activities.getComments", () => client.activities.getComments(activityId), count);
    await check("activities.getKudoers", () => client.activities.getKudoers(activityId), count);
    await check("activities.getWithDetails", () => client.activities.getWithDetails(activityId));
    await check("activities.analyze", () => client.activities.analyze(activityId));
    await check("streams.getForActivity", () => client.streams.getForActivity(activityId, { types: ["time", "distance"] }));
} else {
    skip("activities.*", "athlete has no activities");
}

const effort = activity?.segmentEfforts?.[0];
if (effort) {
    await check("segmentEfforts.getById", () => client.segmentEfforts.getById(effort.id));
    await check("streams.getForSegmentEffort", () => client.streams.getForSegmentEffort(effort.id));
    const segmentId = effort.segment?.id;
    if (segmentId) {
        await check("segments.getById", () => client.segments.getById(segmentId), (s: Any) => s.name);
        await check("segmentEfforts.list", () => client.segmentEfforts.list({ segmentId, perPage: 3 }), count);
    }
} else {
    skip("segments/segmentEfforts.*", "latest activity has no segment efforts");
}

const gearId: string | undefined = activity?.gearId ?? (athlete as Any)?.bikes?.[0]?.id ?? (athlete as Any)?.shoes?.[0]?.id;
if (gearId) {
    await check("gears.getById", () => client.gears.getById(gearId), (g: Any) => g.name);
} else {
    skip("gears.getById", "no gear found");
}

const clubs = await check("clubs.list", () => client.clubs.list(), count);
const clubId: number | undefined = (clubs as Any)?.[0]?.id;
if (clubId) {
    await check("clubs.getById", () => client.clubs.getById(clubId), (c: Any) => c.name);
} else {
    skip("clubs.getById", "athlete is in no clubs");
}

const routes = await check("routes.list", () => client.routes.list(), count);
const routeId: number | undefined = (routes as Any)?.[0]?.id;
if (routeId) {
    await check("routes.getById", () => client.routes.getById(routeId), (r: Any) => r.name);
    await check("routes.downloadAsGPX", () => client.routes.downloadAsGPX(routeId), (t) => `${t.length} chars`);
    await check("routes.downloadAsTCX", () => client.routes.downloadAsTCX(routeId), (t) => `${t.length} chars`);
    await check("streams.getForRoute", () => client.streams.getForRoute(routeId));
} else {
    skip("routes.*", "no routes found (or routes.list failed)");
}

client.destroy();

const icon = { pass: "✅", fail: "❌", skip: "⏭️ " } as const;
const width = Math.max(...results.map((r) => r.name.length));
console.log("\nStrava live smoke test\n");
for (const r of results) {
    console.log(`${icon[r.status]} ${r.name.padEnd(width)}  ${r.detail}`);
}
console.log("\nRate-limit headers returned by Strava:");
for (const [k, v] of Object.entries(rateLimitHeaders)) console.log(`  ${k}: ${v}`);

const failed = results.filter((r) => r.status === "fail").length;
console.log(`\n${results.length - failed} ok/skipped, ${failed} failed`);
Deno.exit(failed ? 1 : 0);
