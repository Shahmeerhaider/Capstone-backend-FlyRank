// Tries each provider in order. The first one that answers wins; a
// provider that throws or times out is skipped, not fatal. If every
// provider fails, enrichment is simply absent -- the submission must
// still succeed. Providers are injected so tests can supply a
// deterministic "always answers" one and an "always down" one, per the
// capstone's explicit testing constraint.

const TIMEOUT_MS = 4000;

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("provider timeout")), ms)),
  ]);
}

async function providerA(ip) {
  const url = `${process.env.GEO_PROVIDER_A_URL || "http://ip-api.com/json"}/${ip}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`provider A HTTP ${res.status}`);
  const data = await res.json();
  if (data.status !== "success") throw new Error(data.message || "provider A failed");
  return { country: data.country, city: data.city, provider: "ip-api.com" };
}

async function providerB(ip) {
  const url = `${process.env.GEO_PROVIDER_B_URL || "https://ipapi.co"}/${ip}/json/`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`provider B HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(data.reason || "provider B failed");
  return { country: data.country_name, city: data.city, provider: "ipapi.co" };
}

function createGeoEnrichment(providers = [providerA, providerB]) {
  return {
    async enrich(ip) {
      if (!ip) return null;
      for (const provider of providers) {
        try {
          return await withTimeout(provider(ip), TIMEOUT_MS);
        } catch (err) {
          continue;
        }
      }
      return null;
    },
  };
}

module.exports = { createGeoEnrichment, providerA, providerB };
