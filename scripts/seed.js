// Seeds one demo tenant and one demo widget directly through the
// repository layer. Meaningful only against Postgres (DATABASE_URL
// set) -- the in-memory repository does not persist between process
// runs, so seeding it and then separately running `npm start` would
// seed an empty, different instance.

require("dotenv").config();
const bcrypt = require("bcryptjs");
const { getRepository } = require("../src/repositories");

async function seed() {
  if (!process.env.DATABASE_URL) {
    console.log("DATABASE_URL is not set -- seeding only makes sense against Postgres.");
    console.log("Start the stack with DATABASE_URL set, then re-run: npm run seed");
    process.exit(1);
  }

  const repository = getRepository();
  await repository.init();

  const email = "demo@example.com";
  const password = "demo1234";

  let tenant = await repository.findTenantByEmail(email);
  if (!tenant) {
    const passwordHash = await bcrypt.hash(password, 10);
    tenant = await repository.createTenant({ email, passwordHash });
    console.log(`Created demo tenant: ${email} / ${password}`);
  } else {
    console.log(`Demo tenant already exists: ${email} / ${password}`);
  }

  const existingWidgets = await repository.listWidgets(tenant.id);
  let widget = existingWidgets[0];
  if (!widget) {
    widget = await repository.createWidget({
      tenantId: tenant.id,
      type: "signup_form",
      title: "Join our newsletter",
      description: "Get one email a week, no spam.",
      fields: [
        { name: "name", label: "Your name", type: "text", required: true },
        { name: "email", label: "Your email", type: "email", required: true },
      ],
      buttonText: "Subscribe",
      displayOptions: {},
    });
    console.log(`Created demo widget with id ${widget.id}`);
  } else {
    console.log(`Demo widget already exists with id ${widget.id}`);
  }

  console.log("");
  console.log("Embed snippet:");
  console.log(`<script src="${process.env.BASE_URL || "http://localhost:3000"}/widget/v1/widget.js?id=${widget.id}"></script>`);
  console.log("");
  console.log(`Put that widget id (${widget.id}) into customer-site/index.html in place of WIDGET_ID.`);
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
