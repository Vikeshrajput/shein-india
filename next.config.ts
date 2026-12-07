import type { NextConfig } from "next";

const isGitHubPages = process.env.GITHUB_PAGES === "true";

const nextConfig: NextConfig = {
  ...(isGitHubPages
    ? { output: "export", trailingSlash: true, pageExtensions: ["tsx", "jsx"] }
    : {}),
  basePath: isGitHubPages ? "/shein-india" : "",
  serverExternalPackages: ["better-sqlite3"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
