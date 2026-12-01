import type { NextConfig } from "next";

const isGithubPages = process.env.GITHUB_PAGES === "true";

const nextConfig: NextConfig = isGithubPages
  ? {
      output: "export",
      basePath: "/helameet",
      trailingSlash: true,
      images: {
        unoptimized: true,
      },
      env: {
        NEXT_PUBLIC_GITHUB_PAGES: "true",
        NEXT_PUBLIC_BASE_PATH: "/helameet",
      },
    }
  : {
      allowedDevOrigins: [
        "*.e2b.app",
        "*.e2b.dev",
        "localhost",
        "127.0.0.1",
      ],
      serverExternalPackages: ["@electric-sql/pglite", "pg"],
    };

export default nextConfig;
