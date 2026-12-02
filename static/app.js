const form = document.querySelector("#turn-form");
const medicSelect = document.querySelector("#medicId");
const dateInput = document.querySelector("#date");
const timeGrid = document.querySelector("#time-grid");
const timeMessage = document.querySelector("#time-message");
const submitButton = document.querySelector("#submit-button");
const pageAlert = document.querySelector("#page-alert");
const formAlert = document.querySelector("#form-alert");
const confirmation = document.querySelector("#confirmation");
const dateHelp = document.querySelector("#date-help");

const nameInput = document.querySelector("#name");
const dniInput = document.querySelector("#dni");
const phoneInput = document.querySelector("#phone");

const summaryMedic = document.querySelector("#summary-medic");
const summaryDate = document.querySelector("#summary-date");
const summaryTime = document.querySelector("#summary-time");

const medics = new Map();
const times = new Map();
let timeRequest;
let submitting = false;

const today = new Date();
const year = today.getFullYear();
const month = String(today.getMonth() + 1).padStart(2, "0");
const day = String(today.getDate()).padStart(2, "0");
dateInput.min = `${year}-${month}-${day}`;

function showError(element, message, variant = "danger") {
  element.className = `alert alert-${variant}`;
  element.querySelector(".alert-text").textContent = message;
  element.hidden = false;
}

function clearError(element) {
  element.querySelector(".alert-text").textContent = "";
  element.hidden = true;
}

function setFieldError(input, message) {
  const error = document.querySelector(`#${input.id}-error`);
  if (message) {
    input.setAttribute("aria-invalid", "true");
    error.textContent = message;
    error.hidden = false;
  } else {
    input.removeAttribute("aria-invalid");
    error.textContent = "";
    error.hidden = true;
  }
}

function formatDate(value) {
  return new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(`${value}T12:00:00`));
}

function updateSummary() {
  summaryMedic.textContent = medics.get(medicSelect.value) || "Sin elegir";
  summaryDate.textContent = dateInput.value ? formatDate(dateInput.value) : "Sin elegir";
  const selected = timeGrid.querySelector('input[name="timeId"]:checked');
  summaryTime.textContent = selected ? times.get(selected.value) || "Sin elegir" : "Sin elegir";
}

function updateDateHelp() {
  dateHelp.textContent = dateInput.value
    ? `Elegiste el ${formatDate(dateInput.value)}.`
    : "Elegí el día de tu consulta.";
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
    throw new Error("No pudimos conectar con el servidor. Revisá tu conexión e intentá nuevamente.");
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
        ? "Recibimos demasiadas solicitudes. Esperá un minuto y volvé a intentar."
        : response.status === 409
          ? "Ese horario acaba de ocuparse. Elegí otro horario disponible."
          : "No pudimos completar la solicitud. Intentá nuevamente en unos minutos.");
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return body;
}

async function loadMedics() {
  clearError(pageAlert);
  medicSelect.disabled = true;
  medicSelect.setAttribute("aria-busy", "true");
  try {
    const items = await request("/api/public/turns/medics");
    if (!Array.isArray(items)) throw new Error("El servidor devolvió una lista inválida.");

    medics.clear();
    medicSelect.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.disabled = true;
    placeholder.selected = true;
    placeholder.textContent = items.length ? "Seleccioná un profesional" : "No hay profesionales disponibles";
    medicSelect.append(placeholder);

    items.forEach((medic) => {
      medics.set(medic.id, medic.name);
      const option = document.createElement("option");
      option.value = medic.id;
      option.textContent = medic.name;
      medicSelect.append(option);
    });

    updateSummary();
    if (!items.length) {
      showError(pageAlert, "No hay profesionales disponibles para solicitar turnos en este momento. Intentá más tarde.");
    }
  } catch (error) {
    showError(pageAlert, error.message);
  } finally {
    medicSelect.disabled = false;
    medicSelect.removeAttribute("aria-busy");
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
  timeMessage.classList.remove("is-empty");
  updateSummary();

  if (!medicSelect.value || !dateInput.value) {
    timeMessage.hidden = false;
    timeMessage.textContent = "Primero elegí profesional y fecha.";
    return;
  }

  timeMessage.hidden = false;
  timeMessage.textContent = "Buscando horarios disponibles…";

  try {
    const query = new URLSearchParams({
      medicId: medicSelect.value,
      date: dateInput.value,
    });
    const items = await request(`/api/public/turns/availability?${query}`, { signal: controller.signal });
    if (!Array.isArray(items)) throw new Error("El servidor devolvió una lista inválida.");

    if (!items.length) {
      timeMessage.textContent = "No hay horarios disponibles para ese día. Probá con otra fecha.";
      timeMessage.classList.add("is-empty");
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
    updateSummary();
  } catch (error) {
    if (error.name !== "AbortError") showError(formAlert, error.message);
  }
}

function validateForm() {
  const checks = [
    {
      input: nameInput,
      valid: nameInput.value.trim().length > 0,
      message: "Ingresá tu nombre y apellido.",
    },
    {
      input: dniInput,
      valid: /^[0-9]{6,10}$/.test(dniInput.value.trim()),
      message: dniInput.value.trim()
        ? "El DNI debe tener entre 6 y 10 números."
        : "Ingresá tu número de DNI.",
    },
    {
      input: phoneInput,
      valid: /^[0-9]{8,15}$/.test(phoneInput.value.trim()),
      message: phoneInput.value.trim()
        ? "El teléfono debe tener entre 8 y 15 números."
        : "Ingresá tu teléfono.",
    },
  ];

  let firstInvalid = null;
  checks.forEach(({ input, valid, message }) => {
    setFieldError(input, valid ? "" : message);
    if (!valid && !firstInvalid) firstInvalid = input;
  });

  if (firstInvalid) {
    firstInvalid.focus();
    return false;
  }
  if (!medicSelect.value) {
    showError(formAlert, "Elegí un profesional para continuar.", "warning");
    medicSelect.focus();
    return false;
  }
  if (!dateInput.value) {
    showError(formAlert, "Elegí la fecha de tu consulta.", "warning");
    dateInput.focus();
    return false;
  }
  if (!timeGrid.querySelector('input[name="timeId"]:checked')) {
    showError(formAlert, "Elegí un horario disponible para continuar.", "warning");
    timeGrid.querySelector('input[name="timeId"]')?.focus();
    return false;
  }
  return true;
}

function setSubmitting(value) {
  submitting = value;
  form.setAttribute("aria-busy", String(value));
  form.querySelectorAll("fieldset").forEach((fieldset) => {
    fieldset.disabled = value;
  });
  submitButton.classList.toggle("is-loading", value);
  submitButton.disabled = value;
  submitButton.querySelector(".button-label").textContent = value
    ? "Enviando solicitud…"
    : "Solicitar turno";
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (submitting) return;

  clearError(formAlert);
  if (!validateForm()) return;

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
    document.querySelector("#confirmation-date").textContent = formatDate(payload.date);
    document.querySelector("#confirmation-time").textContent = times.get(payload.timeId) || "";

    document.querySelector("#card-eyebrow").textContent = "Solicitud recibida";
    document.querySelector("#request-title").textContent = "Tu turno está solicitado";
    document.querySelector("#card-subtitle").hidden = true;
    confirmation.hidden = false;
    form.hidden = true;
    document.querySelector("#privacy-note").hidden = true;
    document.querySelector("#confirmation-heading").focus();
  } catch (error) {
    showError(formAlert, error.message, error.status === 409 || error.status === 429 ? "warning" : "danger");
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
  updateDateHelp();
  loadTimes();
});

timeGrid.addEventListener("change", () => {
  clearError(formAlert);
  submitButton.disabled = false;
  updateSummary();
});

[nameInput, dniInput, phoneInput].forEach((input) => {
  input.addEventListener("input", () => setFieldError(input, ""));
});

document.querySelector("#another-request").addEventListener("click", () => {
  confirmation.hidden = true;
  form.hidden = false;
  form.reset();
  setSubmitting(false);
  [nameInput, dniInput, phoneInput].forEach((input) => setFieldError(input, ""));
  clearError(formAlert);
  clearError(pageAlert);
  timeGrid.replaceChildren();
  timeGrid.hidden = true;
  times.clear();
  timeMessage.hidden = false;
  timeMessage.classList.remove("is-empty");
  timeMessage.textContent = "Primero elegí profesional y fecha.";
  document.querySelector("#privacy-note").hidden = false;
  document.querySelector("#card-subtitle").hidden = false;
  document.querySelector("#card-eyebrow").textContent = "Nueva solicitud";
  document.querySelector("#request-title").textContent = "Solicitar un turno";
  submitButton.disabled = true;
  updateDateHelp();
  updateSummary();
  nameInput.focus();
});

updateDateHelp();
updateSummary();
loadMedics();
