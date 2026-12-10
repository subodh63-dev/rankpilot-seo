
import axios from "axios";

export async function dataForSeoSearch({
  keyword,
  location,
  device,
  depth
}) {
  const login = process.env.DATAFORSEO_LOGIN?.trim();
  const password = process.env.DATAFORSEO_PASSWORD?.trim();

  if (!login || !password) {
    throw new Error("DataForSEO API credentials are missing in backend/.env");
  }

  const requestedDepth = Math.min(
    100,
    Math.max(10, Number(depth) || 100)
  );

  const payload = [
    {
      keyword,
      location_name: location || "India",
      language_code: "en",
      device: device === "mobile" ? "mobile" : "desktop",
      os: device === "mobile" ? "android" : "windows",
      depth: requestedDepth
    }
  ];

  try {
    const response = await axios.post(
      "https://api.dataforseo.com/v3/serp/google/organic/live/advanced",
      payload,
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

    const data = response.data;
    const task = data?.tasks?.[0];

    if (!task) {
      throw new Error(
        `DataForSEO returned no task: ${JSON.stringify(data).slice(0, 1500)}`
      );
    }

    if (task.status_code !== 20000) {
      throw new Error(
        `DataForSEO error ${task.status_code}: ${task.status_message}`
      );
    }

    const items = task.result?.[0]?.items || [];

    return items
      .filter(item => item.type === "organic" && item.rank_group)
      .map(item => ({
        position: Number(item.rank_group),
        title: item.title || "",
        url: item.url,
        domain: item.domain || safeHost(item.url)
      }))
      .filter(item => item.position <= requestedDepth);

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

    throw new Error(`DataForSEO request failed: ${error.message}`);
  }
}

function safeHost(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}
