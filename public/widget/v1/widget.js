(function () {
  "use strict";

  var currentScript = document.currentScript;
  if (!currentScript) return;

  var scriptUrl = new URL(currentScript.src);
  var apiBase = scriptUrl.origin;
  var widgetId = scriptUrl.searchParams.get("id");
  if (!widgetId) {
    console.error("[widget] missing ?id= on the embed script tag");
    return;
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    for (var key in attrs || {}) node.setAttribute(key, attrs[key]);
    (children || []).forEach(function (child) {
      node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    });
    return node;
  }

  function renderWidget(config) {
    var container = el("div", { class: "flyrank-widget", "data-widget-id": widgetId });
    var title = el("h3", {}, [config.title]);
    container.appendChild(title);

    if (config.description) {
      container.appendChild(el("p", {}, [config.description]));
    }

    var form = el("form", {});
    var fields = config.fields || [];

    fields.forEach(function (field) {
      var label = el("label", {}, [field.label || field.name]);
      var input = el("input", {
        type: field.type || "text",
        name: field.name,
        required: field.required ? "required" : null,
      });
      label.appendChild(input);
      form.appendChild(label);
    });

    // Honeypot: hidden from real visitors via CSS, left unlabeled and
    // off-screen, but present in the DOM for form-filling bots to find.
    var honeypot = el("input", {
      type: "text",
      name: "hp_field",
      autocomplete: "off",
      tabindex: "-1",
      style: "position:absolute; left:-9999px; opacity:0; height:0; width:0;",
    });
    form.appendChild(honeypot);

    var submitButton = el("button", { type: "submit" }, [config.buttonText || "Submit"]);
    form.appendChild(submitButton);

    var statusEl = el("div", { class: "flyrank-widget-status" }, []);
    container.appendChild(form);
    container.appendChild(statusEl);

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var formData = new FormData(form);
      var data = {};
      fields.forEach(function (field) {
        data[field.name] = formData.get(field.name);
      });

      fetch(apiBase + "/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          widget_id: Number(widgetId),
          data: data,
          hp_field: formData.get("hp_field") || "",
        }),
      })
        .then(function (res) {
          if (res.status === 429) {
            statusEl.textContent = "Too many submissions, please try again shortly.";
            return;
          }
          if (!res.ok) {
            return res.json().then(function (body) {
              statusEl.textContent = body.error || "Something went wrong.";
            });
          }
          statusEl.textContent = "Thanks! Your submission was received.";
          form.reset();
        })
        .catch(function () {
          statusEl.textContent = "Network error, please try again.";
        });
    });

    currentScript.parentNode.insertBefore(container, currentScript);
  }

  fetch(apiBase + "/widgets/" + widgetId + "/config")
    .then(function (res) {
      if (!res.ok) throw new Error("widget config not found");
      return res.json();
    })
    .then(renderWidget)
    .catch(function (err) {
      console.error("[widget] failed to load:", err.message);
    });
})();
