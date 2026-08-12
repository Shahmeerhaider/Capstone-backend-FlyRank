require("dotenv").config();
const { createApp } = require("./src/app");
const { getRepository } = require("./src/repositories");
const { createGeoEnrichment } = require("./src/services/geoEnrichment");
const emailService = require("./src/services/emailService");

const PORT = process.env.PORT || 3000;

async function start() {
  const repository = getRepository();
  await repository.init();

  const geoEnrichment = createGeoEnrichment();
  const app = createApp({
    repository,
    geoEnrichment,
    emailService,
    rateLimiterOptions: { windowMs: 60000, max: 30 },
  });

  
  app.listen(PORT, () => {
    const backend = process.env.DATABASE_URL ? "Postgres" : "in-memory";
    console.log(`Widget platform listening on port ${PORT} (storage: ${backend})`);
  });
}

start().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
