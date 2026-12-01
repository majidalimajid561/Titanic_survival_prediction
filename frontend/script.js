// ===== Settings: change API_BASE after you deploy the backend =====
const API_BASE = "https://titanic-survival-prediction-sooty.vercel.app";   // no "/" at the end
const PREDICT_URL = `${API_BASE}/predict`;
const HEALTH_URL = `${API_BASE}/health`;
const REQUEST_TIMEOUT_MS = 60000;
// Keep false until your backend returns a REAL probability (predict_proba)
const SHOW_PROBABILITY = false;

const form = document.getElementById("passengerForm");
const button = document.getElementById("predictBtn");
const sea = document.getElementById("sea");
const resultBox = document.getElementById("result");
const resultTitle = document.getElementById("resultTitle");
const resultText = document.getElementById("resultText");
const chance = document.getElementById("chance");
const apiStatus = document.getElementById("apiStatus");

const FIELDS = ["pclass", "sex", "age", "family_size", "fare", "embarked"];
// Every new request or form change gets a new number, so old replies are ignored
let requestId = 0;

// ----- API status -----
async function checkHealth() {
  try {
    const response = await fetch(HEALTH_URL, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`Status ${response.status}`);
    setStatus("online", "API online");
  } catch (error) {
    console.error("Health check failed:", error);
    setStatus("offline", "API unreachable");
  }
}

function setStatus(state, text) {
  apiStatus.dataset.state = state;
  apiStatus.textContent = text;
}

// ----- Validation (same limits as the Pydantic model) -----
function validate(data) {
  const errors = {};
  const wholeBetween = (value, min, max) =>
    Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max;

  if (!data.pclass) errors.pclass = "Choose a class.";
  if (!data.sex) errors.sex = "Choose an option.";
  if (!wholeBetween(data.age, 1, 79)) errors.age = "Enter a whole number from 1 to 79.";
  if (!wholeBetween(data.family_size, 1, 9)) errors.family_size = "Enter a whole number from 1 to 9.";
  if (!(Number(data.fare) > 0 && Number(data.fare) < 500)) errors.fare = "Enter more than 0 and less than 500.";
  if (!data.embarked) errors.embarked = "Choose a port.";
  return errors;
}

function showErrors(errors) {
  FIELDS.forEach((name) => {
    form.querySelector(`[data-for="${name}"]`).textContent = errors[name] || "";
    form.querySelectorAll(`[name="${name}"]`).forEach((input) => {
      input.setAttribute("aria-invalid", Boolean(errors[name]));
    });
  });
}

// ----- Result area -----
function showResult(state, title, text, probability) {
  resultBox.dataset.state = state;
  resultTitle.textContent = title;
  resultText.textContent = text;
  sea.dataset.outcome = state;

  const hasProbability = SHOW_PROBABILITY && typeof probability === "number";
  chance.hidden = !hasProbability;
  if (hasProbability) {
    document.getElementById("meter").value = probability;
    document.getElementById("chanceValue").textContent = `${(probability * 100).toFixed(1)}%`;
  }
}

function resetResult() {
  showResult("empty", "Awaiting passenger", "Complete the ticket, then select Predict survival.");
}

// Turn the API's error reply into a readable message
function errorMessage(status, body) {
  if (status === 422 && Array.isArray(body?.detail)) {
    return body.detail.map((item) => `${item.loc.at(-1)}: ${item.msg}`).join(". ");
  }
  if (status >= 500) return "The server could not make a prediction. Check the backend terminal or logs.";
  return `The request failed with status ${status}. Check the API URL and route.`;
}

// ----- Submit -----
form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const data = Object.fromEntries(new FormData(form));
  const errors = validate(data);
  showErrors(errors);
  if (Object.keys(errors).length) {
    resetResult();
    form.querySelector('[aria-invalid="true"]').focus();
    return;
  }

  // HTML gives text; the API needs numbers for these fields
  const payload = {
    pclass: Number(data.pclass),
    sex: data.sex,
    age: Number(data.age),
    family_size: Number(data.family_size),
    fare: Number(data.fare),
    embarked: data.embarked
  };

  const myId = ++requestId;
  button.disabled = true;
  button.textContent = "Predicting…";
  showResult("empty", "Checking the ticket", "Waiting for the model. A sleeping server can take longer.");

  try {
    const response = await fetch(PREDICT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    const body = await response.json().catch(() => null);
    if (myId !== requestId) return;

    if (!response.ok) {
      showResult("error", "No prediction", errorMessage(response.status, body));
      return;
    }
    if (body?.prediction !== 0 && body?.prediction !== 1) {
      showResult("error", "Unexpected reply", "The API must return prediction as 0 or 1.");
      return;
    }

    setStatus("online", "API online");
    if (body.prediction === 1) {
      showResult("survived", "Predicted to survive", "The model places this profile with survivors.", body.probability);
    } else {
      showResult("lost", "Predicted not to survive", "The model places this profile with those who did not survive.", body.probability);
    }
    if (window.innerWidth <= 760) resultBox.scrollIntoView({ block: "center" });
  } catch (error) {
    if (myId !== requestId) return;
    console.error(error);
    const message = error.name === "TimeoutError"
      ? "The server took too long. Try again."
      : "Could not reach the API. Check that it is running and that CORS allows this page.";
    showResult("error", "No prediction", message);
  } finally {
    if (myId === requestId) restoreButton();
  }
});

function restoreButton() {
  button.disabled = false;
  button.textContent = "Predict survival";
}

// Changing or clearing the form removes the old result
function discardOldResult() {
  requestId++;
  restoreButton();
  resetResult();
}
form.addEventListener("input", discardOldResult);
form.addEventListener("reset", () => {
  showErrors({});
  discardOldResult();
});

document.getElementById("sampleBtn").addEventListener("click", () => {
  const sample = { pclass: "2", sex: "female", age: "28", family_size: "2", fare: "26", embarked: "S" };
  FIELDS.forEach((name) => { form.elements[name].value = sample[name]; });
  showErrors({});
  discardOldResult();
});

checkHealth();
