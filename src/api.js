const apiBaseUrl = (import.meta.env.VITE_TURNERO_API_URL ?? "").replace(/\/+$/, "");

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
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

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const message =
      body?.error ??
      body?.detail ??
      (response.status === 429
        ? "Se realizaron demasiados intentos. Espera un minuto antes de volver a intentar."
        : response.status === 409
          ? "Ese horario acaba de ser reservado. Selecciona otro."
          : "No se pudo completar la solicitud.");
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  if (response.status === 204) return null;
  if (!/^application\/(?:[\w.-]+\+)?json\b/i.test(response.headers.get("content-type") ?? "")) {
    throw new Error("El servidor devolvió una respuesta inesperada. Verifica la configuración de la API.");
  }
  return response.json();
}

export function getMedics(signal) {
  return request("/api/public/turns/medics", { signal }).then(ensureList);
}

export function getAvailableTimes(medicId, date, signal) {
  const query = new URLSearchParams({ medicId, date });
  return request(`/api/public/turns/availability?${query}`, { signal }).then(ensureList);
}

export function createTurn(turn) {
  return request("/api/public/turns", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(turn),
  });
}

function ensureList(value) {
  if (!Array.isArray(value)) {
    throw new Error("El servidor devolvió una lista inválida.");
  }
  return value;
}
