<script setup>
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from "vue";
import { createTurn, getAvailableTimes, getMedics } from "./api";

const form = reactive({
  name: "",
  dni: "",
  phone: "",
  medicId: "",
  date: "",
  timeId: "",
  socialWork: "",
  reason: "",
});

const medics = ref([]);
const times = ref([]);
const loadingMedics = ref(true);
const loadingTimes = ref(false);
const submitting = ref(false);
const pageError = ref("");
const formError = ref("");
const success = ref(false);
const confirmation = ref(null);
const confirmationHeading = ref(null);
let medicsRequest;
let timesRequest;

const today = computed(() => {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
});

async function loadMedics() {
  medicsRequest?.abort();
  medicsRequest = new AbortController();
  loadingMedics.value = true;
  pageError.value = "";

  try {
    medics.value = await getMedics(medicsRequest.signal);
  } catch (error) {
    if (error.name !== "AbortError") pageError.value = error.message;
  } finally {
    if (!medicsRequest.signal.aborted) loadingMedics.value = false;
  }
}

watch(
  () => [form.medicId, form.date],
  async ([medicId, date]) => {
    timesRequest?.abort();
    times.value = [];
    form.timeId = "";
    formError.value = "";
    success.value = false;

    if (!medicId || !date) {
      loadingTimes.value = false;
      return;
    }

    timesRequest = new AbortController();
    loadingTimes.value = true;
    try {
      times.value = await getAvailableTimes(medicId, date, timesRequest.signal);
    } catch (error) {
      if (error.name !== "AbortError") formError.value = error.message;
    } finally {
      if (!timesRequest.signal.aborted) loadingTimes.value = false;
    }
  },
);

async function submitTurn() {
  formError.value = "";
  success.value = false;
  submitting.value = true;

  try {
    const medic = medics.value.find((item) => item.id === form.medicId);
    const time = times.value.find((item) => item.id === form.timeId);
    await createTurn({
      name: form.name.trim(),
      dni: Number(form.dni),
      medicId: form.medicId,
      date: form.date,
      timeId: form.timeId,
      socialWork: form.socialWork.trim() || null,
      reason: form.reason.trim() || null,
      phone: Number(form.phone),
    });
    confirmation.value = {
      medic: medic?.name ?? "Profesional seleccionado",
      date: formatDate(form.date),
      time: time?.time ?? "",
    };
    Object.assign(form, {
      name: "",
      dni: "",
      phone: "",
      medicId: "",
      date: "",
      timeId: "",
      socialWork: "",
      reason: "",
    });
    times.value = [];
    success.value = true;
    await nextTick();
    confirmationHeading.value?.focus();
  } catch (error) {
    formError.value = error.message;
    if (error.status === 409) {
      await refreshAvailableTimes();
    }
  } finally {
    submitting.value = false;
  }
}

function formatDate(date) {
  return new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(`${date}T12:00:00`));
}

async function startAnotherRequest() {
  success.value = false;
  confirmation.value = null;
  await nextTick();
  document.querySelector('input[name="name"]')?.focus();
}

async function refreshAvailableTimes() {
  if (!form.medicId || !form.date) return;
  timesRequest?.abort();
  timesRequest = new AbortController();
  form.timeId = "";
  times.value = [];
  loadingTimes.value = true;
  try {
    times.value = await getAvailableTimes(form.medicId, form.date, timesRequest.signal);
  } catch (error) {
    if (error.name !== "AbortError") formError.value = error.message;
  } finally {
    if (!timesRequest.signal.aborted) loadingTimes.value = false;
  }
}

onMounted(loadMedics);
onUnmounted(() => {
  medicsRequest?.abort();
  timesRequest?.abort();
});
</script>

<template>
  <main class="page-shell">
    <header class="brand">
      <a class="brand-mark" href="/" aria-label="Turnero, inicio">
        <span class="brand-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6V4Z" fill="currentColor" />
          </svg>
        </span>
        <span>turnero</span>
      </a>
      <span class="secure-note"><span aria-hidden="true"></span> Turnos online</span>
    </header>

    <section class="booking-layout" aria-labelledby="page-title">
      <div class="intro">
        <p class="eyebrow">ATENCIÓN MÉDICA</p>
        <h1 id="page-title">Tu próximo turno,<br /><span>más cerca.</span></h1>
        <p class="intro-copy">
          Completa tus datos y elegí el profesional, el día y el horario que mejor te quede.
        </p>
        <div class="help-card">
          <span class="help-icon" aria-hidden="true">
            <svg viewBox="0 0 20 20" fill="none">
              <path d="m5 10 3.2 3.2L15.5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </span>
          <p>Tu solicitud se confirma al finalizar. Si un horario deja de estar disponible, podrás elegir otro.</p>
        </div>
        <div class="appointment-visual" aria-hidden="true">
          <svg viewBox="0 0 280 172" fill="none">
            <path d="M35 26.5h169a13 13 0 0 1 13 13v106a13 13 0 0 1-13 13H35a13 13 0 0 1-13-13v-106a13 13 0 0 1 13-13Z" stroke="currentColor" stroke-width="2" />
            <path d="M22 58h195M68 18v17M171 18v17" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
            <path d="M51 83h16m22 0h16m22 0h16m22 0h16M51 108h16m22 0h16m22 0h16m22 0h16M51 133h16m22 0h16" stroke="currentColor" stroke-width="5" stroke-linecap="round" />
            <circle cx="158" cy="108" r="13" fill="currentColor" />
            <path d="M155 108h6m-3-3v6" stroke="#16433E" stroke-width="2" stroke-linecap="round" />
            <path d="M228 107h27a8 8 0 0 1 8 8v22a8 8 0 0 1-8 8h-27a8 8 0 0 1-8-8v-22a8 8 0 0 1 8-8Z" fill="#D6E8A8" />
            <path d="M232 126h19m-9.5-9.5v19" stroke="#16433E" stroke-width="3" stroke-linecap="round" />
          </svg>
        </div>
      </div>

      <section class="form-card" aria-labelledby="request-title">
        <div class="card-heading">
          <div>
            <p class="eyebrow">{{ success ? "SOLICITUD RECIBIDA" : "NUEVA SOLICITUD" }}</p>
            <h2 id="request-title">{{ success ? "Tu turno está listo" : "Solicitar un turno" }}</h2>
          </div>
        </div>

        <div v-if="pageError" class="alert alert-error" role="alert">
          <span>{{ pageError }}</span>
          <button type="button" class="text-button" @click="loadMedics">Reintentar</button>
        </div>
        <div v-else-if="!loadingMedics && !medics.length" class="alert alert-error" role="alert">
          No hay profesionales disponibles para solicitar turnos en este momento.
        </div>
        <div v-if="formError" class="alert alert-error" role="alert">{{ formError }}</div>

        <section v-if="success && confirmation" class="confirmation" role="status" aria-live="polite">
          <span class="confirmation-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path d="m6 12 4 4 8-9" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </span>
          <h3 ref="confirmationHeading" tabindex="-1">Tu turno fue solicitado</h3>
          <p class="confirmation-copy">Guardamos tu solicitud. Conserva estos datos para tu visita.</p>
          <dl class="confirmation-details">
            <div>
              <dt>Profesional</dt>
              <dd>{{ confirmation.medic }}</dd>
            </div>
            <div>
              <dt>Fecha</dt>
              <dd>{{ confirmation.date }}</dd>
            </div>
            <div>
              <dt>Horario</dt>
              <dd>{{ confirmation.time }}</dd>
            </div>
          </dl>
          <button class="secondary-button" type="button" @click="startAnotherRequest">
            Solicitar otro turno
          </button>
        </section>

        <form v-else :aria-busy="submitting" @submit.prevent="submitTurn">
          <fieldset class="form-section" :disabled="submitting">
            <legend>Datos personales</legend>
            <div class="field-grid">
              <label class="field field-wide">
                <span>Nombre y apellido <b aria-hidden="true">*</b></span>
                <input
                  v-model="form.name"
                  name="name"
                  autocomplete="name"
                  maxlength="150"
                  placeholder="Como figura en tu documento"
                  required
                />
              </label>
              <label class="field">
                <span>DNI <b aria-hidden="true">*</b></span>
                <input
                  v-model="form.dni"
                  name="dni"
                  inputmode="numeric"
                  autocomplete="off"
                  pattern="[0-9]{6,10}"
                  title="Ingresá entre 6 y 10 números"
                  placeholder="Ej. 30123456"
                  required
                />
              </label>
              <label class="field">
                <span>Teléfono <b aria-hidden="true">*</b></span>
                <input
                  v-model="form.phone"
                  name="phone"
                  inputmode="numeric"
                  autocomplete="tel"
                  pattern="[0-9]{8,15}"
                  title="Ingresá entre 8 y 15 números"
                  placeholder="Ej. 3412345678"
                  required
                />
              </label>
              <label class="field">
                <span>Obra social <small>Opcional</small></span>
                <input
                  v-model="form.socialWork"
                  name="socialWork"
                  maxlength="100"
                  placeholder="Nombre de la obra social"
                />
              </label>
            </div>
          </fieldset>
          <fieldset class="form-section appointment-section" :disabled="submitting">
            <legend>Elegí tu turno</legend>
            <div class="field-grid">
              <label class="field field-wide">
                <span>Profesional <b aria-hidden="true">*</b></span>
                <select v-model="form.medicId" name="medicId" required>
                  <option value="" disabled>
                    {{
                      loadingMedics
                        ? "Cargando profesionales..."
                        : medics.length
                          ? "Selecciona un profesional"
                          : "No hay profesionales disponibles"
                    }}
                  </option>
                  <option v-for="medic in medics" :key="medic.id" :value="medic.id">
                    {{ medic.name }}
                  </option>
                </select>
              </label>
              <label class="field">
                <span>Fecha <b aria-hidden="true">*</b></span>
                <input v-model="form.date" name="date" type="date" :min="today" required />
              </label>
              <fieldset class="time-field field-wide">
                <legend>Horario <b aria-hidden="true">*</b></legend>
                <p v-if="loadingTimes" class="time-message">Buscando horarios...</p>
                <p v-else-if="!form.medicId || !form.date" class="time-message">
                  Primero elige profesional y fecha
                </p>
                <p v-else-if="!times.length" class="time-message">No hay horarios disponibles</p>
                <div v-else class="time-grid">
                  <label v-for="time in times" :key="time.id" :for="`time-${time.id}`" class="time-option">
                    <input
                      :id="`time-${time.id}`"
                      v-model="form.timeId"
                      type="radio"
                      name="timeId"
                      :value="time.id"
                      required
                    />
                    <span>{{ time.time }}</span>
                  </label>
                </div>
              </fieldset>
              <label class="field field-wide">
                <span>Motivo de consulta <small>Opcional</small></span>
                <textarea
                  v-model="form.reason"
                  name="reason"
                  maxlength="500"
                  rows="3"
                  placeholder="Contanos brevemente el motivo"
                ></textarea>
              </label>
            </div>
          </fieldset>

          <div class="form-footer">
            <p><b aria-hidden="true">*</b> Campos obligatorios</p>
            <button
              class="submit-button"
              type="submit"
              :disabled="submitting || loadingMedics || !medics.length || !times.length"
            >
              <span>{{ submitting ? "Enviando..." : "Solicitar turno" }}</span>
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
                <path d="M3.5 10h12m-5-5 5 5-5 5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          </div>
        </form>

        <p v-if="!success" class="privacy-note">
          Al enviar, autorizas el uso de estos datos para gestionar tu solicitud de turno.
        </p>
      </section>
    </section>

    <footer class="page-footer">
      <span>Turnero</span>
      <span>¿Necesitas ayuda? Contacta al centro médico.</span>
    </footer>
  </main>
</template>
