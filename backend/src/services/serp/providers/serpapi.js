
import axios from "axios";

export async function serpApiSearch({
  keyword,
  location,
  device,
  depth
}) {
  const key = process.env.SERPAPI_KEY;

  if (!key) {
    throw new Error("SerpApi key is not configured");
  }

  const requestedLocation = String(location || "India").trim();
  const requestedDevice = String(device || "desktop").toLowerCase();
  const requestedDepth = Math.min(100, Math.max(10, Number(depth) || 10));
  const pageSize = 10;

  const all = [];

  for (let start = 0; start < requestedDepth; start += pageSize) {
    const params = {
      engine: "google",
      q: keyword,
      location: requestedLocation,
      google_domain: "google.co.in",
      gl: "in",
      hl: "en",
      device: requestedDevice,
      api_key: key,
      start,
      num: pageSize
    };

    const { data } = await axios.get(
      "https://serpapi.com/search.json",
      {
        params,
        timeout: 90000
      }
    );

    if (start === 0) {
      console.log("========== SERPAPI LOCATION DEBUG ==========");
      console.log("Keyword:", keyword);
      console.log("Location requested:", requestedLocation);
      console.log(
        "SerpApi location requested:",
        data.search_parameters?.location_requested || "Not returned"
      );
      console.log(
        "SerpApi location used:",
        data.search_parameters?.location_used || "Not returned"
      );
      console.log("Google domain:", data.search_parameters?.google_domain);
      console.log("Google country:", data.search_parameters?.gl);
      console.log("============================================");
    }

    if (data.error) {
      throw new Error(`SerpApi error: ${data.error}`);
    }

    const organic = data.organic_results || [];

    for (let index = 0; index < organic.length; index += 1) {
      const item = organic[index];
      const providerPosition = Number(item.position);
      all.push({
        position:
          providerPosition > start
            ? providerPosition
            : start + index + 1,
        title: item.title || "",
        url: item.link,
        domain: item.domain || host(item.link)
      });
    }

    if (!organic.length) {
      break;
    }
  }

  return all.filter(item => item.position <= requestedDepth);
}

function host(url) {
  try {
    return new URL(url).hostname
      .toLowerCase()
      .replace(/^www\./, "");
  } catch {
    return "";
  }
}
