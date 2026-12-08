
import { detectIndiaLocation } from "./src/services/location/indiaLocation.js";
const testKeywords = [
  "Powder coated cable tray dealer in Sonipat",
  "Control Panel Manufacturer in Greater Noida",
  "Electrical Panel Supplier in Bengaluru",
  "Solar Panel Manufacturer in Gurgaon",
  "Cable Tray Manufacturer in Jaipur",
  "Control Panel Manufacturer in Uttar Pradesh",
  "Electrical Panel Manufacturer",
];

for (const keyword of testKeywords) {
  console.log("\nKeyword:", keyword);
  console.log(detectIndiaLocation(keyword));
}
