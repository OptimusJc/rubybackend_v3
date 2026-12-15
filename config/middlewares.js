module.exports = ({ env }) => [
  "strapi::errors",
  {
    name: "strapi::security",
    config: {
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          "connect-src": ["'self'", "https:"],
          "img-src": [
            "'self'",
            "data:",
            "blob:",
            "market-assets.strapi.io",
            "dl.airtable.com",
            "res.cloudinary.com",
            "https://cloudinary.com"
          ],
          "media-src": [
            "'self'",
            "data:",
            "blob:",
            "market-assets.strapi.io",
            "dl.airtable.com",
            "res.cloudinary.com",
            "https://cloudinary.com"
          ],
          upgradeInsecureRequests: null,
        },
      },
    },
  },
  {
    // Comma separated list of storefront origins allowed to call the API,
    // e.g. CORS_ORIGINS=https://www.example.com,https://example.vercel.app
    name: "strapi::cors",
    config: {
      origin: env.array("CORS_ORIGINS", [
        "http://localhost:3000",
        "http://localhost:5173",
      ]),
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"],
      headers: ["Content-Type", "Authorization", "Origin", "Accept"],
      keepHeaderOnError: true,
    },
  },
  "strapi::poweredBy",
  "strapi::logger",
  "strapi::query",
  {
    // Product photos (wallpapers, murals, carpets) are large, so allow up to 20MB uploads.
    name: "strapi::body",
    config: {
      formLimit: "20mb",
      jsonLimit: "5mb",
      textLimit: "5mb",
      formidable: { maxFileSize: 20 * 1024 * 1024 },
    },
  },
  // Narrows admin dropdowns (Product type = main categories, Category = sub-categories)
  "global::admin-pickers",
  "strapi::session",
  "strapi::favicon",
  "strapi::public",
];
