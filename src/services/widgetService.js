const WIDGET_TYPES = ["signup_form", "cta", "popover"];

function validateWidgetInput(body) {
  if (!body || typeof body !== "object") return "Request body is required";
  if (!WIDGET_TYPES.includes(body.type)) return `type must be one of ${WIDGET_TYPES.join(", ")}`;
  if (!body.title || typeof body.title !== "string" || body.title.trim() === "") return "title is required";
  if (body.fields !== undefined && !Array.isArray(body.fields)) return "fields must be an array";
  return null;
}

function createWidgetService(repository) {
  return {
    async create(tenantId, body) {
      const error = validateWidgetInput(body);
      if (error) return { error };

      const widget = await repository.createWidget({
        tenantId,
        type: body.type,
        title: body.title.trim(),
        description: body.description || null,
        fields: body.fields || [],
        buttonText: body.button_text || "Submit",
        displayOptions: body.display_options || {},
      });
      return { widget };
    },

    async list(tenantId) {
      return repository.listWidgets(tenantId);
    },

    async get(tenantId, id) {
      return repository.findWidgetForTenant(id, tenantId);
    },

    async update(tenantId, id, body) {
      const error = validateWidgetInput({ ...(await repository.findWidgetForTenant(id, tenantId)), ...body });
      if (error) return { error };

      const widget = await repository.updateWidget(id, tenantId, {
        type: body.type,
        title: body.title,
        description: body.description,
        fields: body.fields,
        button_text: body.button_text,
        display_options: body.display_options,
      });
      if (!widget) return { error: "Widget not found", notFound: true };
      return { widget };
    },

    async remove(tenantId, id) {
      return repository.deleteWidget(id, tenantId);
    },

    async getPublicConfig(id) {
      const widget = await repository.findWidgetPublic(id);
      if (!widget) return null;
      return {
        id: widget.id,
        type: widget.type,
        title: widget.title,
        description: widget.description,
        fields: widget.fields,
        buttonText: widget.button_text,
        displayOptions: widget.display_options,
      };
    },

    embedSnippet(widgetId, baseUrl) {
      return `<script src="${baseUrl}/widget/v1/widget.js?id=${widgetId}"></script>`;
    },
  };
}

module.exports = { createWidgetService, WIDGET_TYPES };
