import { dataForSeoSearch } from "./providers/dataforseo.js";
import { serpApiSearch } from "./providers/serpapi.js";

export async function searchGoogle({ keyword, location, device, depth }) {
  const provider = (process.env.SERP_PROVIDER || "dataforseo").toLowerCase();
  if (provider === "dataforseo") return dataForSeoSearch({ keyword, location, device, depth });
  if (provider === "serpapi") return serpApiSearch({ keyword, location, device, depth });
  throw new Error(`Unsupported SERP_PROVIDER: ${provider}`);
}
