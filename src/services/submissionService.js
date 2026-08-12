const { isSpam } = require("./spamFilter");

function validateAgainstWidgetFields(data, widgetFields) {
  if (!data || typeof data !== "object") return "data must be an object";
  for (const field of widgetFields || []) {
    if (field.required) {
      const value = data[field.name];
      if (value === undefined || value === null || String(value).trim() === "") {
        return `${field.name} is required`;
      }
    }
  }
  return null;
}

function createSubmissionService(repository, geoEnrichment, emailService) {
  return {
    async submit({ widgetId, body, ip }) {
      const widget = await repository.findWidgetPublic(widgetId);
      if (!widget) {
        return { status: 404, body: { error: "Widget not found" } };
      }

      // Spam is silently dropped: respond as if it succeeded, but never
      // store it and never run enrichment or the email side effect.
      if (isSpam(body)) {
        return { status: 201, body: { ok: true }, spamBlocked: true };
      }

      const data = body?.data;
      const error = validateAgainstWidgetFields(data, widget.fields);
      if (error) {
        return { status: 400, body: { error } };
      }

      const geo = await geoEnrichment.enrich(ip);

      const submission = await repository.createSubmission({
        widgetId: widget.id,
        tenantId: widget.tenant_id,
        data,
        ip,
        country: geo?.country || null,
        city: geo?.city || null,
        geoProvider: geo?.provider || null,
      });

      // Safe side effect: its failure must never change the response
      // the visitor already earned by submitting valid data.
      try {
        await emailService.sendConfirmation(submission);
      } catch (err) {
        console.error(`[email] confirmation failed for submission ${submission.id}: ${err.message}`);
      }

      return { status: 201, body: submission };
    },
  };
}

module.exports = { createSubmissionService };
