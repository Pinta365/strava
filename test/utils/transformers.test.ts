/**
 * Tests for request body key conversion (snakeCaseKeys)
 */

import { test } from "@cross/test";
import { assertEquals } from "@std/assert";
import { snakeCaseKeys } from "../../src/utils/transformers.ts";

test("snakeCaseKeys - converts top-level camelCase keys to snake_case", () => {
    assertEquals<Record<string, unknown>>(
        snakeCaseKeys({ startDateLocal: "x", elapsedTime: 10, sportType: "Run", gearId: "g1", externalId: "e1" }),
        { start_date_local: "x", elapsed_time: 10, sport_type: "Run", gear_id: "g1", external_id: "e1" },
    );
});

test("snakeCaseKeys - is idempotent for keys that are already snake_case", () => {
    assertEquals<Record<string, unknown>>(
        snakeCaseKeys({ start_date_local: "x", elapsed_time: 10, sport_type: "Run" }),
        { start_date_local: "x", elapsed_time: 10, sport_type: "Run" },
    );
});

test("snakeCaseKeys - leaves the nested tags map and array values untouched", () => {
    const result = snakeCaseKeys({ name: "n", tags: { WithPet: true, Recovery: false, Commute: true }, items: [1, 2], count: 3 }) as Record<
        string,
        unknown
    >;

    assertEquals(result.name, "n");
    assertEquals(result.count, 3);
    assertEquals(result.items, [1, 2]);
    // The nested tags map keys must stay exactly as provided (not converted to snake_case).
    assertEquals(result.tags, { WithPet: true, Recovery: false, Commute: true });
});

test("snakeCaseKeys - returns non-objects as-is", () => {
    const arr = [1, 2, 3];
    assertEquals(snakeCaseKeys(arr), arr);
    assertEquals(snakeCaseKeys("plain"), "plain");
    assertEquals(snakeCaseKeys(42), 42);
    assertEquals(snakeCaseKeys(null), null);
    assertEquals(snakeCaseKeys(undefined), undefined);
});
