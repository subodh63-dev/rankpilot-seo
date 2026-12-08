
import "./globals.css";

export const metadata = {
  title: {
    default: "RankPilot SEO | Google Rank Tracker",
    template: "%s | RankPilot SEO"
  },
  description:
    "Track Google keyword rankings across India with RankPilot SEO. Monitor keyword positions, locations, devices and ranking history.",
  applicationName: "RankPilot SEO",
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico"
  }
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
