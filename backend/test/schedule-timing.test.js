import assert from "node:assert/strict";
import { test } from "node:test";

import { getDueOccurrence } from "../src/services/scheduleTiming.js";

test("catches up a cron occurrence missed during a delayed scheduler tick", () => {
  const schedule = {
    cron: "0 6 * * *",
    lastRunAt: new Date(2026, 11, 9, 6, 0)
  };
  const now = new Date(2026, 11, 10, 6, 2);

  assert.equal(
    getDueOccurrence(schedule, now).getTime(),
    new Date(2026, 11, 10, 6, 0).getTime()
  );
});

test("does not run before the next cron occurrence", () => {
  const schedule = {
    cron: "0 6 * * *",
    lastRunAt: new Date(2026, 11, 9, 6, 0)
  };

  assert.equal(
    getDueOccurrence(schedule, new Date(2026, 11, 10, 5, 59)),
    null
  );
});

test("honors all cron fields and catches up only the next occurrence", () => {
  const schedule = {
    cron: "0 6 * * 1",
    lastRunAt: new Date(2026, 11, 6, 5, 0)
  };
  const mondayAtSeven = new Date(2026, 11, 7, 7, 0);

  const occurrence = getDueOccurrence(schedule, mondayAtSeven);

  assert.equal(
    occurrence.getTime(),
    new Date(2026, 11, 7, 6, 0).getTime()
  );
  assert.equal(
    getDueOccurrence({ ...schedule, lastRunAt: mondayAtSeven }, mondayAtSeven),
    null
  );
});
