
import "dotenv/config";
import { Worker } from "bullmq";
import mongoose from "mongoose";

import { connectDB } from "./config/db.js";
import { connection } from "./config/queue.js";
import { Keyword, RankingResult } from "./models.js";
import { searchGoogle } from "./services/serp/index.js";

await connectDB();

function normalizeDomain(value) {
  if (!value) return "";

  try {
    const input = String(value).trim();
    const url = input.includes("://") ? input : `https://${input}`;

    return new URL(url).hostname
      .toLowerCase()
      .replace(/^www\./, "")
      .replace(/\.$/, "");
  } catch {
    return String(value)
      .trim()
      .toLowerCase()
      .replace(/^www\./, "")
      .split("/")[0]
      .split(":")[0];
  }
}

function domainMatches(resultDomain, targetDomain) {
  const result = normalizeDomain(resultDomain);
  const target = normalizeDomain(targetDomain);

  if (!result || !target) return false;

  return result === target || result.endsWith(`.${target}`);
}

function findDomainResult(items, domain) {
  return items
    .filter(item => domainMatches(item.domain || item.url, domain))
    .sort((a, b) => a.position - b.position)[0] || null;
}

const worker = new Worker(
  "rank-checks",
  async job => {
    const {
      projectId,
      keywordId,
      domain,
      competitors = [],
      location,
      device,
      depth
    } = job.data;

    // Validate MongoDB keyword ID before querying.
    if (!mongoose.Types.ObjectId.isValid(keywordId)) {
      throw new Error(
        `Invalid keywordId in queue job: ${keywordId}`
      );
    }

    const requestedDepth = Math.min(
      100,
      Math.max(10, Number(depth) || 10)
    );

    const targetDomain = normalizeDomain(domain);

    if (!targetDomain) {
      throw new Error("Project target domain is missing or invalid");
    }

    // Fetch the actual keyword document from MongoDB.
    const keywordDoc = await Keyword.findOne({
      _id: keywordId,
      project: projectId
    });

    if (!keywordDoc) {
      throw new Error("Keyword not found in project");
    }

    // Always use the database document values.
    const actualKeywordId = keywordDoc._id;
    const actualKeywordText = keywordDoc.keyword;

    const effectiveLocation =
      String(keywordDoc.location || location || "India").trim();

    const effectiveDevice =
      String(keywordDoc.device || device || "desktop")
        .trim()
        .toLowerCase();

    await job.updateProgress({
      percent: 10,
      stage: "Searching Google",
      keyword: actualKeywordText
    });

    const items = await searchGoogle({
      keyword: actualKeywordText,
      location: effectiveLocation,
      device: effectiveDevice,
      depth: requestedDepth
    });

    if (!Array.isArray(items)) {
      throw new Error("SERP provider returned an invalid result");
    }

    const serpResults = items
      .filter(item => Number.isFinite(Number(item.position)))
      .map(item => ({
        position: Number(item.position),
        title: String(item.title || ""),
        domain: normalizeDomain(item.domain || item.url),
        url: String(item.url || "")
      }))
      .filter(item => item.position <= requestedDepth)
      .sort((a, b) => a.position - b.position);

    await job.updateProgress({
      percent: 60,
      stage: "Matching domains",
      keyword: actualKeywordText
    });

    const target = findDomainResult(serpResults, targetDomain);

    const competitorRows = competitors.map(comp => {
      const found = findDomainResult(serpResults, comp);

      return {
        domain: comp,
        position: found?.position ?? null,
        url: found?.url ?? null
      };
    });

    const checkedAt = new Date();

    // IMPORTANT:
    // keyword must contain the MongoDB ObjectId.
    // keywordText must contain the actual keyword phrase.
    const result = await RankingResult.create({
      project: projectId,
      keyword: actualKeywordId,
      keywordText: actualKeywordText,
      targetDomain,
      position: target?.position ?? null,
      rankingUrl: target?.url ?? null,
      found: Boolean(target),
      depth: requestedDepth,
      location: effectiveLocation,
      device: effectiveDevice,
      serpResults,
      competitors: competitorRows,
      checkedAt
    });

    await Keyword.updateOne(
      {
        _id: actualKeywordId,
        project: projectId
      },
      {
        $set: {
          lastCheckedAt: checkedAt
        }
      }
    );

    console.log("------------------------------------");
    console.log("Keyword:", actualKeywordText);
    console.log("Keyword MongoDB ID:", actualKeywordId);
    console.log("Target domain:", targetDomain);
    console.log("Saved keyword location:", keywordDoc.location);
    console.log("Location sent to SerpApi:", effectiveLocation);
    console.log("Device sent to SerpApi:", effectiveDevice);
    console.log("Requested depth:", requestedDepth);
    console.log("Organic results received:", serpResults.length);
    console.log("Target ranking:", target ? target.position : "Not found");

    if (target) {
      console.log("Matched URL:", target.url);
    }

    console.log(
      "First 10 result domains:",
      items.slice(0, 10).map(item => ({
        position: item.position,
        domain: normalizeDomain(item.domain || item.url)
      }))
    );

    console.log("------------------------------------");

    await job.updateProgress({
      percent: 100,
      stage: "Complete",
      keyword: actualKeywordText,
      resultId: String(result._id)
    });

    return {
      resultId: String(result._id),
      keywordId: String(actualKeywordId),
      keyword: actualKeywordText,
      targetDomain,
      position: result.position,
      rankingUrl: result.rankingUrl,
      location: effectiveLocation,
      device: effectiveDevice,
      checkedAt
    };
  },
  {
    connection,
    concurrency: 1,
    limiter: {
      max: 10,
      duration: 1000
    }
  }
);

worker.on("completed", job => {
  console.log(`Completed ${job.id}`);
});

worker.on("failed", (job, error) => {
  console.error(`Failed ${job?.id}:`, error.message);
});

worker.on("error", error => {
  console.error("Rank worker error:", error);
});

console.log("RankPilot worker running");
