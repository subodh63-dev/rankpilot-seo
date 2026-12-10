import { isIP } from "node:net";
import axios from "axios";

const API_URL =
  "https://api.dataforseo.com/v3/backlinks/summary/live";

export class InvalidAuthorityTargetError extends Error {
  constructor(message) {
    super(message);
    this.name = "InvalidAuthorityTargetError";
  }
}

export function normalizeAuthorityTarget(value) {
  if (typeof value !== "string" || !value.trim() || value.length > 2048) {
    throw new InvalidAuthorityTargetError(
      "Enter a website domain or a full webpage URL."
    );
  }

  const input = value.trim();
  const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(input)
    ? input
    : `https://${input}`;

  let url;
  try {
    url = new URL(candidate);
  } catch {
    throw new InvalidAuthorityTargetError(
      "Enter a valid website domain or webpage URL."
    );
  }

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new InvalidAuthorityTargetError(
      "Only public HTTP and HTTPS websites can be checked."
    );
  }

  const hostname = url.hostname
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "")
    .toLowerCase();

  if (
    url.username ||
    url.password ||
    url.port ||
    !hostname.includes(".") ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    isIP(hostname)
  ) {
    throw new InvalidAuthorityTargetError(
      "Enter a public website domain or webpage URL without credentials or a port."
    );
  }

  const labels = hostname.split(".");
  if (
    hostname.length > 253 ||
    labels.some(
      label =>
        !label ||
        label.length > 63 ||
        label.startsWith("-") ||
        label.endsWith("-") ||
        !/^[a-z\d-]+$/i.test(label)
    )
  ) {
    throw new InvalidAuthorityTargetError(
      "Enter a valid public website domain or webpage URL."
    );
  }

  if (url.pathname === "/" && !url.search) {
    return hostname.replace(/^www\./, "");
  }

  return `${url.protocol}//${url.host}${url.pathname}${url.search}`;
}

export function mapBacklinkSummary(response, target) {
  const task = response?.data?.tasks?.[0];
  if (!task) {
    throw new Error("DataForSEO returned no backlink summary task.");
  }

  if (task.status_code !== 20000) {
    throw new Error(
      `DataForSEO error ${task.status_code}: ${task.status_message}`
    );
  }

  const result = task.result?.[0];
  if (!result) {
    throw new Error("DataForSEO returned no backlink summary for this target.");
  }

  const toNumberOrNull = value => {
    if (value === null || value === undefined || value === "") return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  };

  return {
    provider: "DataForSEO",
    target,
    rank: toNumberOrNull(result.rank),
    targetSpamScore: toNumberOrNull(result.info?.target_spam_score),
    backlinksSpamScore: toNumberOrNull(result.backlinks_spam_score),
    backlinks: toNumberOrNull(result.backlinks),
    referringDomains: toNumberOrNull(result.referring_domains),
    crawledPages: toNumberOrNull(result.crawled_pages),
    checkedAt: new Date().toISOString()
  };
}

export async function dataForSeoAuthorityCheck(input) {
  const target = normalizeAuthorityTarget(input);
  const login = process.env.DATAFORSEO_LOGIN?.trim();
  const password = process.env.DATAFORSEO_PASSWORD?.trim();

  if (!login || !password) {
    throw new Error(
      "DataForSEO API credentials are missing in backend/.env"
    );
  }

  try {
    const response = await axios.post(
      API_URL,
      [
        {
          target,
          rank_scale: "one_hundred"
        }
      ],
      {
        auth: {
          username: login,
          password
        },
        headers: {
          "Content-Type": "application/json"
        },
        timeout: 90000
      }
    );

    return mapBacklinkSummary(response, target);
  } catch (error) {
    if (error.response) {
      const status = error.response.status;
      const body =
        typeof error.response.data === "string"
          ? error.response.data.slice(0, 1500)
          : JSON.stringify(error.response.data).slice(0, 1500);

      throw new Error(
        `DataForSEO HTTP ${status}: ${body || error.message}`
      );
    }

    throw error;
  }
}
