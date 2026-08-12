// The single switch for the whole app: Postgres if DATABASE_URL is set,
// in-memory otherwise. Every test in this project runs against the
// in-memory implementation, proving the two are interchangeable behind
// the same interface -- swap the DB without touching business logic.

const inMemoryRepository = require("./inMemoryRepository");
const postgresRepository = require("./postgresRepository");

function getRepository() {
  return process.env.DATABASE_URL ? postgresRepository : inMemoryRepository;
}

module.exports = { getRepository };
