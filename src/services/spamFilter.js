// A hidden field named honeypot that real visitors never see or fill.
// A form-filling bot fills every field it finds, including this one.

const HONEYPOT_FIELD = "hp_field";

function isSpam(body) {
  const value = body?.[HONEYPOT_FIELD];
  return typeof value === "string" && value.trim() !== "";
}

module.exports = { isSpam, HONEYPOT_FIELD };
