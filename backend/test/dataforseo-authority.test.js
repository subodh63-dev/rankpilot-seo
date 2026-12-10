import assert from "node:assert/strict";
import { test } from "node:test";
import axios from "axios";

import {
  dataForSeoAuthorityCheck,
  normalizeAuthorityTarget
} from "../src/services/authority/dataforseo.js";

test("normalizes a public domain and preserves page URLs", () => {
  assert.equal(
    normalizeAuthorityTarget(" WWW.Example.com "),
    "example.com"
  );
  assert.equal(
    normalizeAuthorityTarget("https://www.example.com/blog/page?ref=seo#top"),
    "https://www.example.com/blog/page?ref=seo"
  );
});

test("rejects non-public, unsupported, or credentialed targets", () => {
  for (const target of [
    "",
    "ftp://example.com",
    "http://localhost",
    "http://192.168.1.1",
    "https://user:password@example.com",
    "https://example.com:8443"
  ]) {
    assert.throws(
      () => normalizeAuthorityTarget(target),
      /public|valid|HTTP and HTTPS/i
    );
  }
});

test("requests a global DataForSEO rank summary and maps its metrics", async t => {
  const originalPost = axios.post;
  const originalLogin = process.env.DATAFORSEO_LOGIN;
  const originalPassword = process.env.DATAFORSEO_PASSWORD;
  let request;

  t.after(() => {
    axios.post = originalPost;
    if (originalLogin === undefined) {
      delete process.env.DATAFORSEO_LOGIN;
    } else {
      process.env.DATAFORSEO_LOGIN = originalLogin;
    }
    if (originalPassword === undefined) {
      delete process.env.DATAFORSEO_PASSWORD;
    } else {
      process.env.DATAFORSEO_PASSWORD = originalPassword;
    }
  });

  process.env.DATAFORSEO_LOGIN = "test-login";
  process.env.DATAFORSEO_PASSWORD = "test-password";
  axios.post = async (...args) => {
    request = args;
    return {
      data: {
        tasks: [{
          status_code: 20000,
          result: [{
            rank: 72,
            backlinks_spam_score: 9,
            backlinks: 350,
            referring_domains: 82,
            crawled_pages: 140,
            info: { target_spam_score: 4 }
          }]
        }]
      }
    };
  };

  const result = await dataForSeoAuthorityCheck("https://example.com");

  assert.equal(request[0], "https://api.dataforseo.com/v3/backlinks/summary/live");
  assert.deepEqual(request[1], [{
    target: "example.com",
    rank_scale: "one_hundred"
  }]);
  assert.equal(request[2].auth.username, "test-login");
  assert.equal(result.provider, "DataForSEO");
  assert.equal(result.rank, 72);
  assert.equal(result.targetSpamScore, 4);
  assert.equal(result.backlinksSpamScore, 9);
  assert.equal(result.referringDomains, 82);
});
