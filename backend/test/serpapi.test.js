import assert from "node:assert/strict";
import { test } from "node:test";
import axios from "axios";

import { serpApiSearch } from "../src/services/serp/providers/serpapi.js";

test("fetches and orders organic listings across all requested pages", async t => {
  const originalGet = axios.get;
  const originalApiKey = process.env.SERPAPI_KEY;
  const starts = [];

  t.after(() => {
    axios.get = originalGet;
    if (originalApiKey === undefined) {
      delete process.env.SERPAPI_KEY;
    } else {
      process.env.SERPAPI_KEY = originalApiKey;
    }
  });

  process.env.SERPAPI_KEY = "test-key";
  axios.get = async (_url, { params }) => {
    starts.push(params.start);

    return {
      data: {
        organic_results: Array.from({ length: 10 }, (_, index) => ({
          position: index + 1,
          title: `Listing ${params.start + index + 1}`,
          link: `https://example${params.start + index + 1}.com/page`,
          domain: `example${params.start + index + 1}.com`
        }))
      }
    };
  };

  const results = await serpApiSearch({
    keyword: "example",
    location: "India",
    device: "desktop",
    depth: 100
  });

  assert.equal(results.length, 100);
  assert.deepEqual(starts, [0, 10, 20, 30, 40, 50, 60, 70, 80, 90]);
  assert.deepEqual(
    results.map(item => item.position),
    Array.from({ length: 100 }, (_, index) => index + 1)
  );
});
