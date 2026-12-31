const fs = require("fs");
const path = require("path");

// Generate redirects for verses that are part of ranges
function generateVerseRedirects() {
  const redirects = [];
  const dataPath = path.join(__dirname, "data", "common");

  try {
    // Read English common data to find all verse ranges
    const commonEnPath = path.join(dataPath, "common_en.json");
    if (!fs.existsSync(commonEnPath)) return redirects;

    const commonData = JSON.parse(fs.readFileSync(commonEnPath, "utf8"));

    // For each chapter, find verse ranges and create redirects
    commonData.chapters.forEach((chapter) => {
      const chapterNum = chapter.chapter_number;

      chapter.verses.forEach((verse) => {
        if (!verse || !verse.verse_number) return;

        // Check if this is a range (e.g., "4-6")
        const rangeMatch = verse.verse_number.match(/^(\d+)-(\d+)$/);
        if (rangeMatch) {
          const rangeStart = parseInt(rangeMatch[1], 10);
          const rangeEnd = parseInt(rangeMatch[2], 10);

          // Create redirects for each individual verse in the range
          for (let v = rangeStart; v <= rangeEnd; v++) {
            // English version
            redirects.push({
              source: `/chapter/${chapterNum}/verse/${v}`,
              destination: `/chapter/${chapterNum}/verse/${verse.verse_number}`,
              permanent: true,
            });

            // Hindi version
            redirects.push({
              source: `/chapter/${chapterNum}/verse/${v}/hi`,
              destination: `/chapter/${chapterNum}/verse/${verse.verse_number}/hi`,
              permanent: true,
            });
          }
        }
      });
    });

    console.log(`✅ Generated ${redirects.length} verse range redirects`);
  } catch (error) {
    console.error("Error generating verse redirects:", error);
  }

  return redirects;
}

module.exports = {
  webpack(config) {
    config.module.rules.push({
      test: /\.svg$/,
      use: ["@svgr/webpack"],
    });
    return config;
  },
  // Enable React Compiler for automatic memoization (stable in Next.js 16)
  reactCompiler: true,

  turbopack: {
    root: __dirname,
    rules: {
      "*.svg": {
        loaders: ["@svgr/webpack"],
        as: "*.js",
      },
    },
  },
  experimental: {
    largePageDataBytes: 128 * 100000,
    // Enable Turbopack filesystem caching for faster dev builds (beta)
    turbopackFileSystemCacheForDev: true,
    // Enable optimized package imports (Next.js 14+)
    optimizePackageImports: ["@headlessui/react", "lodash", "react-player"],
  },
  // Apple reads this file to let verse links open the app. It has no
  // extension, so its type has to be said here.
  async headers() {
    return [
      {
        source: "/.well-known/apple-app-site-association",
        headers: [{ key: "Content-Type", value: "application/json" }],
      },
    ];
  },
  // Redirect individual verses to their ranges, and point the retired static
  // /app landing page at its Next.js replacement.
  async redirects() {
    return [
      {
        source: "/app",
        destination: "/bhagavad-gita-app",
        permanent: true,
      },
      {
        source: "/hi/app",
        destination: "/hi/bhagavad-gita-app",
        permanent: true,
      },
      {
        source: "/app/:path*",
        destination: "/bhagavad-gita-app",
        permanent: true,
      },
      // The app comparison page exists in English only. The header language
      // dropdown rewrites the current path to append /hi, so without this the
      // reader who switches to Hindi lands on a 404. Redirecting rather than
      // rendering keeps the page at exactly one URL: a /hi copy carrying
      // English app descriptions would be a thin duplicate of this one.
      {
        source: "/best-bhagavad-gita-apps/hi",
        destination: "/best-bhagavad-gita-apps",
        permanent: false,
      },
      // Branded install links, so store clicks are measurable in one place and
      // the destination can change without a deploy. bible.com does the same
      // via app.bible.com/app-ios. Not permanent: store URLs do change.
      // /go/app picks the store from the User-Agent. This is server-side routing,
      // not UI branching: nothing is hidden, and a wrong guess still lands the
      // visitor on a real store page. It buys the single-button layout, which is
      // what lets the title and subtitle breathe on a 393px screen.
      {
        source: "/go/app",
        has: [
          {
            type: "header",
            key: "user-agent",
            value: ".*(iPhone|iPad|iPod|Macintosh).*",
          },
        ],
        destination:
          "https://apps.apple.com/app/bhagavad-gita-hindi-english/id1602895635",
        permanent: false,
      },
      {
        source: "/go/app",
        destination:
          "https://play.google.com/store/apps/details?id=com.gitainitiative.bhagavadgita",
        permanent: false,
      },
      {
        source: "/go/ios",
        destination:
          "https://apps.apple.com/app/bhagavad-gita-hindi-english/id1602895635",
        permanent: false,
      },
      {
        source: "/go/android",
        destination:
          "https://play.google.com/store/apps/details?id=com.gitainitiative.bhagavadgita",
        permanent: false,
      },
      ...generateVerseRedirects(),
    ];
  },
};

// Injected content via Sentry wizard below

const { withSentryConfig } = require("@sentry/nextjs");

module.exports = withSentryConfig(
  module.exports,
  {
    // For all available options, see:
    // https://github.com/getsentry/sentry-webpack-plugin#options

    // Suppresses source map uploading logs during build
    silent: true,

    org: "writesonic",
    project: "bhagavadgitaio-frontend",
  },
  {
    // For all available options, see:
    // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

    // Upload a larger set of source maps for prettier stack traces (increases build time)
    widenClientFileUpload: true,

    // Transpiles SDK to be compatible with IE11 (increases bundle size)
    transpileClientSDK: true,

    // Routes browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers (increases server load)
    tunnelRoute: "/monitoring",

    // Hides source maps from generated client bundles
    hideSourceMaps: true,

    // Automatically tree-shake Sentry logger statements to reduce bundle size
    disableLogger: true,
  },
);
