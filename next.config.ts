import type { NextConfig } from "next";

// An internal tool: every page is rendered per request for the signed-in user,
// so Cache Components stay off and nothing user-specific is ever cached.
const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["jspdf", "jspdf-autotable"],
  // The PDF route reads the brand logos from disk; ship them with that function.
  outputFileTracingIncludes: { "/api/report": ["./public/img/*.png"] },
};

export default nextConfig;
