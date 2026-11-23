const form = document.querySelector("#turn-form");
const medicSelect = document.querySelector("#medicId");
const dateInput = document.querySelector("#date");
const timeGrid = document.querySelector("#time-grid");
const timeMessage = document.querySelector("#time-message");
const submitButton = document.querySelector("#submit-button");
const pageAlert = document.querySelector("#page-alert");
const formAlert = document.querySelector("#form-alert");
const confirmation = document.querySelector("#confirmation");

const medics = new Map();
const times = new Map();
let timeRequest;

const today = new Date();
const year = today.getFullYear();
const month = String(today.getMonth() + 1).padStart(2, "0");
const day = String(today.getDate()).padStart(2, "0");
dateInput.min = `${year}-${month}-${day}`;

function showError(element, message) {
  element.textContent = message;
  element.hidden = false;
}

function clearError(element) {
  element.textContent = "";
  element.hidden = true;
}

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(path, {
      ...options,
      headers: {
        Accept: "application/json",
        ...options.headers,
      },
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("No se pudo conectar con el servidor. Intenta nuevamente.");
  }

  const contentType = response.headers.get("content-type") || "";
  const body = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : null;

  if (!response.ok) {
    const message =
      body?.error ||
      body?.detail ||
      (response.status === 429
        ? "Se realizaron demasiados intentos. Espera un minuto antes de volver a intentar."
        : response.status === 409
          ? "Ese horario acaba de ser reservado. Selecciona otro."
          : "No se pudo completar la solicitud.");
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return body;
}

async function loadMedics() {
  clearError(pageAlert);
  medicSelect.disabled = true;
  try {
    const items = await request("/api/public/turns/medics");
    if (!Array.isArray(items)) throw new Error("El servidor devolvió una lista inválida.");

    medics.clear();
    medicSelect.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.disabled = true;
    placeholder.selected = true;
    placeholder.textContent = items.length ? "Selecciona un profesional" : "No hay profesionales disponibles";
    medicSelect.append(placeholder);

    items.forEach((medic) => {
      medics.set(medic.id, medic.name);
      const option = document.createElement("option");
      option.value = medic.id;
      option.textContent = medic.name;
      medicSelect.append(option);
    });

    if (!items.length) showError(pageAlert, "No hay profesionales disponibles para solicitar turnos en este momento.");
  } catch (error) {
    showError(pageAlert, error.message);
  } finally {
    medicSelect.disabled = false;
  }
}

async function loadTimes() {
  timeRequest?.abort();
  const controller = new AbortController();
  timeRequest = controller;
  times.clear();
  timeGrid.replaceChildren();
  timeGrid.hidden = true;
  submitButton.disabled = true;

  if (!medicSelect.value || !dateInput.value) {
    timeMessage.hidden = false;
    timeMessage.textContent = "Primero elige profesional y fecha";
    return;
  }

  timeMessage.hidden = false;
  timeMessage.textContent = "Buscando horarios...";
  clearError(formAlert);

  try {
    const query = new URLSearchParams({
      medicId: medicSelect.value,
      date: dateInput.value,
    });
    const items = await request(`/api/public/turns/availability?${query}`, { signal: controller.signal });
    if (!Array.isArray(items)) throw new Error("El servidor devolvió una lista inválida.");

    if (!items.length) {
      timeMessage.textContent = "No hay horarios disponibles";
      return;
    }

    timeMessage.hidden = true;
    timeGrid.hidden = false;
    items.forEach((time) => {
      times.set(time.id, time.time);
      const label = document.createElement("label");
      label.className = "time-option";

      const input = document.createElement("input");
      input.id = `time-${time.id}`;
      input.type = "radio";
      input.name = "timeId";
      input.value = time.id;
      input.required = true;

      const text = document.createElement("span");
      text.textContent = time.time;
      label.append(input, text);
      timeGrid.append(label);
    });
  } catch (error) {
    if (error.name !== "AbortError") showError(formAlert, error.message);
  }
}

function setSubmitting(submitting) {
  form.setAttribute("aria-busy", String(submitting));
  form.querySelectorAll("fieldset").forEach((fieldset) => {
    fieldset.disabled = submitting;
  });
  submitButton.disabled = submitting || !timeGrid.querySelector('input[name="timeId"]:checked');
  submitButton.querySelector("span").textContent = submitting ? "Enviando..." : "Solicitar turno";
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearError(formAlert);

  if (!form.reportValidity()) {
    form.querySelector(":invalid")?.focus();
    return;
  }

  const data = new FormData(form);
  setSubmitting(true);
  const payload = {
    name: String(data.get("name")).trim(),
    dni: Number(data.get("dni")),
    phone: Number(data.get("phone")),
    medicId: String(data.get("medicId")),
    date: String(data.get("date")),
    timeId: String(data.get("timeId")),
    socialWork: String(data.get("socialWork")).trim() || null,
    reason: String(data.get("reason")).trim() || null,
  };

  try {
    await request("/api/public/turns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    document.querySelector("#confirmation-medic").textContent =
      medics.get(payload.medicId) || "Profesional seleccionado";
    document.querySelector("#confirmation-date").textContent = new Intl.DateTimeFormat("es-AR", {
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(new Date(`${payload.date}T12:00:00`));
    document.querySelector("#confirmation-time").textContent = times.get(payload.timeId) || "";

    document.querySelector("#card-eyebrow").textContent = "SOLICITUD RECIBIDA";
    document.querySelector("#request-title").textContent = "Tu turno está listo";
    confirmation.hidden = false;
    form.hidden = true;
    document.querySelector("#privacy-note").hidden = true;
    document.querySelector("#confirmation-heading").focus();
  } catch (error) {
    showError(formAlert, error.message);
    if (error.status === 409) await loadTimes();
  } finally {
    setSubmitting(false);
  }
});

medicSelect.addEventListener("change", () => {
  clearError(formAlert);
  loadTimes();
});
dateInput.addEventListener("change", () => {
  clearError(formAlert);
  loadTimes();
});
timeGrid.addEventListener("change", () => {
  clearError(formAlert);
  submitButton.disabled = false;
});

document.querySelector("#another-request").addEventListener("click", () => {
  confirmation.hidden = true;
  form.hidden = false;
  form.reset();
  timeGrid.replaceChildren();
  timeGrid.hidden = true;
  timeMessage.hidden = false;
  timeMessage.textContent = "Primero elige profesional y fecha";
  document.querySelector("#privacy-note").hidden = false;
  document.querySelector("#card-eyebrow").textContent = "NUEVA SOLICITUD";
  document.querySelector("#request-title").textContent = "Solicitar un turno";
  submitButton.disabled = true;
  document.querySelector("#name").focus();
});

loadMedics();
