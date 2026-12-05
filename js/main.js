import {
  ApiError,
  changePin,
  createAccount,
  downloadDatabaseBackup,
  generatePersonnelPins,
  getLoginCandidates,
  getSession,
  loginAccount,
  logoutAccount,
  saveScaleData,
  setPersonnelPin,
} from "./api-client.js";
import {
  getCalendarDayType,
  getHistory,
  canDeletePersonnel,
  displayRank,
  isAdmin,
  isOperator,
  isoToday,
  mergeRemoteData,
  normalizePersonnelRank,
  normalizeWarName,
  SERVICE_TYPES,
  suggestService,
  validateData,
  validateService,
  validateSwap,
} from "./domain.js";
import {
  exportRepository,
  importRepositoryFile,
  loadRepository,
  saveImportedRepository,
  saveRepository,
} from "./repository.js";
import { escapeHtml, renderApp, renderLogin } from "./ui.js";
import { text } from "./strings.js";
import {
  findPersonByUsername,
  isValidCredential,
  loginNameForPersonnel,
  normalizeLoginName,
} from "./auth.js";
import {
  comparePersonnel,
  createRecognitionSalt,
  createRosterSnapshot,
  hashRecognitionName,
  isRosterDuplicate,
  parsePersonnelFile,
  restoreRosterSnapshot as parseRosterSnapshot,
  rosterChangeSummary,
  updatePersonnelStatus,
} from "./personnel.js";

const root = document.querySelector("#app");
const THEME_KEY = "escala_tema";
const BACKUP_PENDING_KEY = "escala_backup_pendente";
const DEVICE_SESSION_KEY = "escala_dispositivo_login_v2";
const today = isoToday();
let activeViewTransition = null;
const state = {
  data: null,
  dataRevision: 0,
  user: null,
  apiUser: null,
  route: "home",
  countType: "guarda",
  exportMonth: today.slice(0, 7),
  launchDraft: { tipo: "guarda", tipo_dia: getCalendarDayType(today) || "normal", data: today, assignments: {} },
  launchError: "",
  swapDraft: { servicoId: "", itemIndex: "", militarEntrou: "", motivo: "" },
  themePreference: "auto",
  resolvedTheme: "light",
  updateAvailable: false,
  remoteData: null,
  readOnly: false,
  recentServiceId: null,
  highlightPersonId: null,
  usernameEntry: "",
  loginCandidates: [],
  loginListStatus: "loading",
  loginPersonId: null,
  loginName: "",
  loginError: "",
  pinEntry: "",
  pinError: "",
  authenticating: false,
  lockoutSeconds: 0,
  personnelFilters: {},
  personnelSort: { key: "guerra", direction: 1 },
  personnelReview: null,
  reviewTab: "revisar",
  pdfProgress: null,
  pdfLoadingTask: null,
  pdfCancelled: false,
  generatedCodes: [],
  personnelUndoSnapshotState: "",
  personnelUndoSnapshotData: "",
  rosterSnapshotTimer: null,
};

function resolvedTheme(preference) {
  if (preference !== "auto") return preference;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme() {
  const theme = resolvedTheme(state.themePreference);
  state.resolvedTheme = theme;
  document.documentElement.dataset.theme = theme;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.content = theme === "light" ? "#303a29" : "#171a14";
}

function updateThemeButton() {
  const button = root.querySelector(".theme-toggle");
  if (!button) return;
  const themes = ["light", "dark"];
  const targetTheme = themes[(themes.indexOf(state.resolvedTheme) + 1) % themes.length];
  const targetLabel = targetTheme[0].toUpperCase() + targetTheme.slice(1);
  button.setAttribute("aria-label", text(`common.themeTo${targetLabel}`));
  button.setAttribute("aria-pressed", String(state.resolvedTheme !== "light"));
  button.title = text(`common.themeTo${targetTheme}`);
  const label = button.querySelector(".theme-toggle__label");
  if (label) label.textContent = text(`common.theme${targetLabel}`);
}

function toggleTheme() {
  const themes = ["light", "dark"];
  state.themePreference = themes[(themes.indexOf(state.resolvedTheme) + 1) % themes.length];
  applyTheme();
  try {
    localStorage.setItem(THEME_KEY, state.themePreference);
  } catch (error) {
    console.error("Não foi possível salvar a preferência de tema.", error);
  }
  updateThemeButton();
}

function applyMetadata() {
  document.title = text("app.title");
  let description = document.querySelector('meta[name="description"]');
  if (!description) {
    description = document.createElement("meta");
    description.name = "description";
    document.head.append(description);
  }
  description.content = text("app.description");
}

function readThemePreference() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "night" ? "auto" : ["auto", "light", "dark"].includes(saved) ? saved : "auto";
  } catch (error) {
    console.error("Não foi possível ler a preferência de tema.", error);
    return "auto";
  }
}

function safeSessionUserId() {
  return state.user?.id ?? null;
}

function clearSession() {
  for (const key of [DEVICE_SESSION_KEY, "escala_dados", "escala_efetivo_snapshot"]) {
    try {
      localStorage.removeItem(key);
    } catch (error) {
      console.error(`Não foi possível limpar o armazenamento local antigo (${key}).`, error);
    }
  }
}

function setRenderedMarkup(container, markup) {
  const parsed = new DOMParser().parseFromString(markup, "text/html");
  container.replaceChildren(...Array.from(parsed.body.childNodes));
}

function applyCascadeIndexes(container) {
  container.querySelectorAll("[data-cascade]").forEach(element => {
    element.style.setProperty("--i", element.dataset.cascade);
  });
}

let loginListRequest = 0;

async function loadLoginCandidates() {
  const request = ++loginListRequest;
  state.loginListStatus = "loading";
  paint();
  try {
    const candidates = await getLoginCandidates();
    if (request !== loginListRequest || !root.querySelector("#login-form")) return;
    state.loginCandidates = candidates;
    state.loginListStatus = candidates.length ? "ready" : "empty";
  } catch {
    if (request !== loginListRequest || !root.querySelector("#login-form")) return;
    console.error("Não foi possível carregar a lista de acesso.");
    state.loginListStatus = "error";
  }
  paint();
}

function showLogin(error = "") {
  state.data = null;
  state.dataRevision = 0;
  state.user = null;
  state.apiUser = null;
  state.readOnly = false;
  state.usernameEntry = "";
  state.loginCandidates = [];
  state.loginListStatus = "loading";
  state.loginPersonId = null;
  state.loginName = "";
  state.loginError = error;
  state.pinEntry = "";
  state.pinError = "";
  setRenderedMarkup(root, renderLogin(state));
  root.setAttribute("aria-busy", "false");
  void loadLoginCandidates();
}

function showInitialDataSetup(apiUser, error = "") {
  state.apiUser = apiUser;
  state.data = null;
  state.dataRevision = 0;
  state.user = null;
  const candidate = state.loginCandidates.find(item => item.username === apiUser.username);
  setRenderedMarkup(root, `<main class="page-shell" id="main-content">
    <section class="panel" role="region" aria-labelledby="initial-data-title">
      <div class="panel__header"><h1 id="initial-data-title">${escapeHtml(text("data.initialTitle"))}</h1></div>
      <div class="panel__body">
        <p>${escapeHtml(text("data.initialDescription"))}</p>
        <form id="initial-create-form">
          <h2>${escapeHtml(text("data.initialCreateTitle"))}</h2>
          <div class="field-grid">
            <label class="field"><span>${escapeHtml(text("personnel.post"))}</span><select name="posto" required>
              ${["3º Sgt", "Cb", "Sd"].map(value => `<option value="${value}">${value}</option>`).join("")}
            </select></label>
            <label class="field"><span>${escapeHtml(text("personnel.affiliation"))}</span><select name="vinculo" required>
              ${["EP", "EV"].map(value => `<option value="${value}">${value}</option>`).join("")}
            </select></label>
            <label class="field"><span>${escapeHtml(text("personnel.warName"))}</span>
              <input name="guerra" maxlength="80" required value="${escapeHtml(candidate?.name || "")}"></label>
          </div>
          <label class="field--check"><input type="checkbox" name="motorista"><span>${escapeHtml(text("personnel.isDriver"))}</span></label>
          <label class="field--check"><input type="checkbox" name="na_escala" checked><span>${escapeHtml(text("personnel.inRoster"))}</span></label>
          <p class="feedback" id="initial-create-error" role="alert" aria-live="polite"></p>
          <button class="button--primary" type="submit">${escapeHtml(text("data.initialCreate"))}</button>
        </form>
        <form id="initial-data-form">
          <label class="field" for="initial-data-file"><span>${escapeHtml(text("data.initialChooseFile"))}</span>
            <input id="initial-data-file" type="file" accept=".json,application/json" required></label>
          <p class="feedback" id="initial-data-error" role="alert" aria-live="polite">${escapeHtml(error)}</p>
          <div class="button-row">
            <button class="button--primary" type="submit">${escapeHtml(text("data.initialImport"))}</button>
            <button class="button--secondary" type="button" data-action="logout">${escapeHtml(text("app.logout"))}</button>
          </div>
        </form>
      </div>
    </section>
  </main>`);
  root.setAttribute("aria-busy", "false");
}

function animateCountValues() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const element of root.querySelectorAll("[data-count-target]")) {
    const target = Number(element.dataset.countTarget);
    if (!Number.isFinite(target) || target <= 0) continue;
    const start = performance.now();
    const duration = 280;
    element.textContent = "0";
    const step = now => {
      const progress = Math.min((now - start) / duration, 1);
      element.textContent = String(Math.round(target * progress));
      if (progress < 1 && element.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

function showLoadFailure(error) {
  const message = text("data.missingData");
  setRenderedMarkup(root, `<main class="page-shell" id="main-content"><section class="panel" role="alert">
    <div class="panel__header"><h1>${text("errors.load")}</h1></div>
    <div class="panel__body"><p>${message}</p><button class="button--secondary" type="button" id="retry-load">${text("common.retry")}</button></div>
  </section></main>`);
  root.setAttribute("aria-busy", "false");
  root.querySelector("#retry-load").addEventListener("click", initialize);
}

function paint({ focusMain = false, afterUpdate = null, transition = true } = {}) {
  applyTheme();
  const update = () => {
    setRenderedMarkup(root, state.user ? renderApp(state) : renderLogin(state));
    applyCascadeIndexes(root);
    root.setAttribute("aria-busy", "false");
    animateCountValues();
    afterUpdate?.();
  };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (activeViewTransition) {
    const previousTransition = activeViewTransition;
    activeViewTransition = null;
    try {
      previousTransition.skipTransition();
    } catch (error) {
      if (error?.name !== "InvalidStateError") throw error;
    }
    update();
  } else if (transition && document.startViewTransition && !reduced) {
    const transition = document.startViewTransition(update);
    activeViewTransition = transition;
    transition.ready.catch(error => {
      if (error?.name !== "AbortError" && error?.name !== "InvalidStateError") {
        console.error("A transição entre telas foi interrompida.", error);
      }
    });
    transition.finished.then(() => {
      if (activeViewTransition === transition) activeViewTransition = null;
    }, error => {
      if (activeViewTransition === transition) activeViewTransition = null;
      if (error?.name !== "AbortError" && error?.name !== "InvalidStateError") {
        console.error("A transição entre telas foi interrompida.", error);
      }
    });
  } else {
    update();
  }
  if (focusMain) requestAnimationFrame(() => root.querySelector("#main-content")?.focus({ preventScroll: true }));
}

function showToast(message, kind = "success", action = null) {
  const region = root.querySelector("#toast-region");
  if (!region) {
    const feedback = root.querySelector('[aria-live="polite"]');
    if (feedback) feedback.textContent = message;
    return;
  }
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.dataset.kind = kind;
  const messageNode = document.createElement("span");
  messageNode.className = "toast__message";
  messageNode.setAttribute("role", kind === "error" ? "alert" : "status");
  messageNode.textContent = message;
  toast.append(messageNode);
  const dismiss = () => {
    if (!toast.isConnected || toast.dataset.closing) return;
    toast.dataset.closing = "true";
    toast.classList.add("toast--leaving");
    window.setTimeout(() => toast.remove(), 180);
  };
  let timeout;
  if (action) {
    const undo = document.createElement("button");
    undo.className = "button--quiet toast__action";
    undo.type = "button";
    undo.textContent = action.label;
    undo.addEventListener("click", () => {
      window.clearTimeout(timeout);
      dismiss();
      action.onActivate();
    }, { once: true });
    toast.append(undo);
  }
  region.append(toast);
  timeout = window.setTimeout(dismiss, action ? 7000 : 5000);
}

function showDialog({ title, message = "", acceptLabel, cancelLabel, inputLabel = "", inputType = "text", inputOptions = [] }) {
  const dialog = root.querySelector("#app-dialog");
  if (!dialog) return Promise.resolve({ accepted: false, value: "" });
  const titleNode = dialog.querySelector("#dialog-title");
  const content = dialog.querySelector("#dialog-content");
  const actions = dialog.querySelector("#dialog-actions");
  const form = dialog.querySelector("#dialog-form");
  titleNode.textContent = title;
  content.replaceChildren();
  actions.replaceChildren();
  form.onsubmit = event => event.preventDefault();

  if (message) {
    const paragraph = document.createElement("p");
    paragraph.textContent = message;
    content.append(paragraph);
  }

  let input = null;
  if (inputLabel) {
    const label = document.createElement("label");
    label.className = "field";
    const labelText = document.createElement("span");
    labelText.textContent = inputLabel;
    if (inputOptions.length) {
      input = document.createElement("select");
      for (const [value, label] of inputOptions) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        input.append(option);
      }
    } else {
      input = document.createElement("input");
      input.type = inputType;
      input.autocomplete = "new-password";
      if (inputType === "password") input.maxLength = 128;
    }
    input.required = true;
    label.append(labelText, input);
    content.append(label);
  }

  return new Promise(resolve => {
    let accepted = false;
    let closeTimer = null;
    const closeDialog = () => {
      if (!dialog.open || dialog.dataset.closing === "true") return;
      dialog.dataset.closing = "true";
      dialog.classList.add("is-closing");
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        dialog.close();
        return;
      }
      closeTimer = window.setTimeout(() => {
        if (dialog.open) dialog.close();
      }, 180);
    };
    const handleCancel = event => {
      event.preventDefault();
      closeDialog();
    };
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "button--secondary";
    cancel.textContent = cancelLabel || text("common.cancel");
    cancel.addEventListener("click", closeDialog, { once: true });

    const confirm = document.createElement("button");
    confirm.type = "button";
    confirm.className = "button--primary";
    confirm.textContent = acceptLabel || text("common.confirm");
    confirm.addEventListener("click", () => {
      if (input && !input.reportValidity()) return;
      accepted = true;
      closeDialog();
    });

    actions.append(cancel, confirm);
    dialog.addEventListener("cancel", handleCancel);
    dialog.addEventListener("close", () => {
      window.clearTimeout(closeTimer);
      dialog.removeEventListener("cancel", handleCancel);
      dialog.classList.remove("is-closing");
      delete dialog.dataset.closing;
      resolve({ accepted, value: input?.value || "" });
    }, { once: true });
    dialog.showModal();
    (input || confirm).focus();
  });
}

function routeTo(route) {
  if (!state.user) return;
  const operatorRoutes = ["launch", "swaps", "counts", "personnel", "more", "data", "export"];
  if (operatorRoutes.includes(route) && !isOperator(state.user)) {
    showToast(text("errors.permission"), "error");
    return;
  }
  if (state.readOnly && ["launch"].includes(route)) {
    showToast(text("errors.readOnly"), "error");
    return;
  }
  if (state.generatedCodes.length && !["counts", "personnel"].includes(route)) {
    state.generatedCodes = [];
    document.body.classList.remove("printing-codes");
  }
  state.route = route === "personnel" ? "counts" : route;
  paint({ focusMain: true, transition: false });
}

async function persist(nextData) {
  if (state.readOnly) {
    showToast(text("errors.readOnly"), "error");
    return false;
  }
  if (!validateData(nextData)) {
    console.error("A alteração não passou pela validação dos dados.");
    showToast(text("errors.save"), "error");
    return false;
  }
  try {
    const saved = await saveRepository(nextData, state.dataRevision);
    state.data = saved.data;
    state.dataRevision = saved.revision;
    const member = state.data.militares.find(person => person.id === state.user?.id);
    state.user = member ? { ...member, papel: state.apiUser?.role || member.papel } : null;
    try {
      localStorage.setItem(BACKUP_PENDING_KEY, "true");
    } catch (error) {
      console.error("Não foi possível guardar o lembrete de backup.", error);
    }
    return true;
  } catch (error) {
    console.error("A alteração não foi salva.", error);
    showToast(error instanceof ApiError && error.status === 409
      ? text("data.concurrentUpdate")
      : error instanceof ApiError && error.status === 403
        ? text("errors.permission")
        : error instanceof ApiError && error.code === "invalid_service_change"
          ? text("swaps.serverRejected")
        : text("errors.save"), "error");
    return false;
  }
}

async function updateData(change) {
  const draft = JSON.parse(JSON.stringify(state.data));
  change(draft);
  return await persist(draft);
}

function nextId(items) {
  let id = Date.now();
  while (items.some(item => String(item.id) === String(id))) id += 1;
  return id;
}

function addPersonnelHistory(data, person, action) {
  data.historico_efetivo.push({
    id: nextId(data.historico_efetivo),
    militar_id: person.id,
    data_hora: new Date().toISOString(),
    acao: action,
    posto: displayRank(person),
    guerra: person.guerra,
    feito_por: state.user.id,
  });
}

function openPersonnelForm(person = null) {
  const dialog = root.querySelector("#app-dialog");
  if (!dialog) return Promise.resolve(null);
  const title = dialog.querySelector("#dialog-title");
  const content = dialog.querySelector("#dialog-content");
  const actions = dialog.querySelector("#dialog-actions");
  const form = dialog.querySelector("#dialog-form");
  title.textContent = text(person ? "personnel.edit" : "personnel.add");
  setRenderedMarkup(content, `<div class="field-grid">
      <label class="field"><span>${text("personnel.post")}</span><select name="posto" required>
        ${["3º Sgt", "Cb", "Sd"].map(value => `<option value="${value}"${person?.posto === value ? " selected" : ""}>${value}</option>`).join("")}
      </select></label>
      <label class="field"><span>${text("personnel.affiliation")}</span><select name="vinculo" required>
        ${["EP", "EV"].map(value => `<option value="${value}"${(person?.vinculo || "EP") === value ? " selected" : ""}>${value}</option>`).join("")}
      </select></label>
      <label class="field"><span>${text("personnel.warName")}</span><input name="guerra" maxlength="80" required value="${person ? escapeHtml(person.guerra) : ""}"></label>
      <label class="field"><span>${text("personnel.fullName")}</span><input name="nome_completo" maxlength="180" autocomplete="off"></label>
    </div>
    <p class="text-small">${text("personnel.fullNameHelp")}</p>
    ${isAdmin(state.user) ? `<label class="field"><span>${text("personnel.profile")}</span><select name="papel">
      ${[["militar", "military"], ["admin", "admin"]].map(([value, key]) => `<option value="${value}"${(person?.papel || "militar") === value ? " selected" : ""}>${text(`roles.${key}`)}</option>`).join("")}
    </select></label>` : ""}
    <label class="field--check"><input type="checkbox" name="motorista"${person?.motorista ? " checked" : ""}><span>${text("personnel.isDriver")}</span></label>
    <label class="field--check"><input type="checkbox" name="na_escala"${person?.na_escala !== false ? " checked" : ""}><span>${text("personnel.inRoster")}</span></label>
    <p class="feedback" data-personnel-form-error role="status"></p>`);
  actions.replaceChildren();
  form.onsubmit = event => event.preventDefault();
  return new Promise(resolve => {
    let resolved = false;
    const finish = value => {
      if (resolved) return;
      resolved = true;
      dialog.close();
      resolve(value);
    };
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "button--secondary";
    cancel.textContent = text("common.cancel");
    cancel.addEventListener("click", () => finish(null));
    const save = document.createElement("button");
    save.type = "button";
    save.className = "button--primary";
    save.textContent = text("personnel.save");
    save.addEventListener("click", () => {
      const formData = new FormData();
      const poste = content.querySelector('[name="posto"]').value;
      const vinculo = content.querySelector('[name="vinculo"]').value;
      const guerra = content.querySelector('[name="guerra"]').value.trim();
      const fullName = content.querySelector('[name="nome_completo"]').value.trim();
      if (!guerra) {
        content.querySelector('[name="guerra"]').focus();
        return;
      }
      if (isRosterDuplicate(state.data.militares, poste, vinculo, guerra, person?.id)) {
        content.querySelector("[data-personnel-form-error]").textContent = text("personnel.duplicateWarName");
        return;
      }
      formData.set("posto", poste);
      formData.set("vinculo", vinculo);
      formData.set("guerra", guerra);
      formData.set("nome_completo", fullName);
      formData.set("motorista", String(content.querySelector('[name="motorista"]').checked));
      formData.set("na_escala", String(content.querySelector('[name="na_escala"]').checked));
      const profile = content.querySelector('[name="papel"]');
      if (profile) formData.set("papel", profile.value);
      finish(Object.fromEntries(formData.entries()));
    });
    dialog.addEventListener("close", () => {
      if (!resolved) {
        resolved = true;
        resolve(null);
      }
    }, { once: true });
    actions.append(cancel, save);
    dialog.showModal();
    content.querySelector('[name="guerra"]')?.focus();
  });
}

async function savePersonnelForm(personId = null) {
  if (!isOperator(state.user) || state.readOnly) return;
  const current = personId ? state.data.militares.find(person => String(person.id) === String(personId)) : null;
  if (personId && !current) return;
  const values = await openPersonnelForm(current);
  if (!values) return;
  if (current && isAdmin(state.user) && String(current.id) === String(state.user.id) &&
      values.papel && values.papel !== state.apiUser.role) {
    showToast(text("errors.permission"), "error");
    return;
  }
  let fullName = values.nome_completo.trim();
  values.nome_completo = "";
  const postoVinculo = normalizePersonnelRank(values.posto, values.vinculo);
  let recognitionSalt = current?.reconhecimento_salt || "";
  let recognitionHash = current?.reconhecimento_hash || "";
  if (fullName) {
    try {
      recognitionSalt = createRecognitionSalt();
      recognitionHash = await hashRecognitionName(fullName, recognitionSalt);
      fullName = "";
    } catch (error) {
      console.error("Não foi possível gerar a chave de reconhecimento do nome.", error);
      showToast(text("login.unsupportedCrypto"), "error");
      return;
    }
  }
  const newPerson = {
    ...(current || {}),
    id: current?.id || nextId(state.data.militares),
    posto: postoVinculo.posto,
    vinculo: postoVinculo.vinculo,
    guerra: values.guerra.trim(),
    motorista: values.motorista === "true",
    na_escala: values.na_escala === "true",
    situacao: current?.situacao || "apto",
    estado: current?.estado || "ativo",
    desligado_em: current?.desligado_em || "",
    motivo_desligamento: current?.motivo_desligamento || "",
    papel: isAdmin(state.user) && values.papel ? values.papel : current?.papel || "militar",
    codigo_salt: current?.codigo_salt || "",
    codigo_hash: current?.codigo_hash || "",
    reconhecimento_salt: recognitionSalt,
    reconhecimento_hash: recognitionHash,
  };
  let accountSyncFailed = false;
  if (await updateData(data => {
    if (current) {
      const index = data.militares.findIndex(person => person.id === current.id);
      data.militares[index] = newPerson;
    } else {
      data.militares.push(newPerson);
    }
    addPersonnelHistory(data, newPerson, text(current ? "personnel.actionEdited" : "personnel.actionAdded"));
  })) {
    if (isAdmin(state.user) && newPerson.estado === "ativo" && String(newPerson.id) !== String(state.user.id)) {
      try {
        await createAccount(loginNameForPersonnel(newPerson), newPerson.papel);
      } catch (error) {
        console.error("Não foi possível sincronizar o papel da conta.", error);
        accountSyncFailed = true;
      }
    }
    showToast(accountSyncFailed
      ? text("personnel.roleSyncError")
      : text(current ? "personnel.actionEdited" : "personnel.actionAdded"), accountSyncFailed ? "error" : "success");
    paint();
  }
  fullName = "";
}

async function askForNewPin(title) {
  const first = await showDialog({ title, inputLabel: text("password.new"), inputType: "password" });
  if (!first.accepted) return null;
  if (!isValidCredential(first.value)) {
    showToast(text("password.invalid"), "error");
    return null;
  }
  const confirmation = await showDialog({ title, inputLabel: text("password.confirm"), inputType: "password" });
  if (!confirmation.accepted) return null;
  if (first.value !== confirmation.value) {
    showToast(text("password.mismatch"), "error");
    return null;
  }
  return first.value;
}

async function changeOwnPin() {
  const current = await showDialog({ title: text("password.change"), inputLabel: text("password.current"), inputType: "password" });
  if (!current.accepted) return;
  const next = await askForNewPin(text("password.change"));
  if (next === null) return;
  try {
    await changePin(current.value, next);
    clearSession();
    showLogin(text("password.changed"));
  } catch (error) {
    showToast(error instanceof ApiError && error.status === 429 ? text("password.blocked") : text("password.error"), "error");
  }
}

async function assignPersonnelPin(personId) {
  if (!isAdmin(state.user) || state.readOnly) return;
  const person = state.data.militares.find(item => String(item.id) === String(personId));
  if (!person || person.estado !== "ativo" || String(person.id) === String(state.user.id)) return;
  const pin = await askForNewPin(text("password.set"));
  if (pin === null) return;
  try {
    await setPersonnelPin(loginNameForPersonnel(person), pin);
    try {
      const current = await loadRepository();
      state.data = current.data;
      state.dataRevision = current.revision;
    } catch (error) {
      console.error("Senha definida, mas não foi possível atualizar o efetivo.", error);
      state.readOnly = true;
      paint({ afterUpdate: () => showToast(text("password.assignedRefreshError"), "error") });
      return;
    }
    paint({ afterUpdate: () => showToast(text("password.assigned")) });
  } catch (error) {
    showToast(text("password.error"), "error");
  }
}

async function generateAccessCodes(personId = null) {
  if (!isAdmin(state.user) || state.readOnly) return;
  if (state.generatedCodes.length) {
    showToast(text("personnel.closeBeforeGenerate"), "error");
    return;
  }
  const people = state.data.militares.filter(person => person.estado === "ativo" &&
    String(person.id) !== String(state.user.id) && (personId === null || String(person.id) === String(personId)));
  if (!people.length || people.length > 250) {
    showToast(text("personnel.noCodeTargets"), "error");
    return;
  }
  const confirmation = await showDialog({
    title: text("personnel.generateCodes"),
    message: text("personnel.confirmGenerateCodes", { count: people.length }),
    acceptLabel: text("personnel.generateCodes"),
  });
  if (!confirmation.accepted) return;
  try {
    const result = await generatePersonnelPins(people.map(person => person.id), state.dataRevision);
    state.data.historico_efetivo.push(...result.activity);
    state.dataRevision = result.revision;
    state.generatedCodes = result.codes.map((entry, index) => ({
      id: entry.id, posto: displayRank(people[index]), guerra: people[index].guerra, code: entry.pin,
    }));
    paint();
  } catch (error) {
    showToast(error instanceof ApiError && error.status === 409
      ? text("data.concurrentUpdate") : text("personnel.generateCodesError"), "error");
  }
}

function saveBackup() {
  try {
    exportRepository(state.data);
    try {
      localStorage.removeItem(BACKUP_PENDING_KEY);
    } catch (error) {
      console.error("Não foi possível limpar o lembrete de backup.", error);
    }
    paint({ afterUpdate: () => showToast(text("data.exportSuccess")) });
  } catch (error) {
    console.error("Não foi possível exportar o backup.", error);
    showToast(text("errors.unsupported"), "error");
  }
}

async function saveDatabaseBackup(button) {
  if (!isAdmin(state.user)) return;
  button.disabled = true;
  try {
    const blob = await downloadDatabaseBackup();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `escala-${isoToday()}.sqlite`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(text("data.databaseExportSuccess"), "success");
  } catch (error) {
    console.error("Não foi possível baixar o banco.", error);
    showToast(text("data.databaseExportError"), "error");
  } finally {
    button.disabled = false;
  }
}

function startLockoutCountdown() {
  if (state.lockoutTimer) window.clearInterval(state.lockoutTimer);
  if (!state.lockoutSeconds) return;
  state.lockoutTimer = window.setInterval(() => {
    state.lockoutSeconds = Math.max(0, state.lockoutSeconds - 1);
    if (!state.lockoutSeconds) {
      window.clearInterval(state.lockoutTimer);
      state.lockoutTimer = null;
      state.pinError = "";
    }
    if (!state.user) paint();
  }, 1000);
}

function handleUsernameSubmit(event) {
  event.preventDefault();
  const name = normalizeWarName(state.usernameEntry);
  const candidate = state.loginCandidates.find(item => name && normalizeWarName(item.name) === name) ||
    (/^grafex(?:\.|\s+)/i.test(state.usernameEntry.trim())
      ? state.loginCandidates.find(item => item.username === normalizeLoginName(state.usernameEntry))
      : null);
  if (!candidate) {
    state.loginError = text("login.usernameNotAuthorized");
    paint();
    return;
  }
  state.loginPersonId = candidate.username;
  state.loginName = candidate.name;
  state.loginError = "";
  state.pinError = "";
  state.pinEntry = "";
  paint({ afterUpdate: () => root.querySelector("#login-password")?.focus({ preventScroll: true }) });
}

async function establishApiSession(apiUser) {
  state.apiUser = apiUser;
  let result;
  try {
    result = await loadRepository();
  } catch (error) {
    if (error instanceof ApiError && error.status === 503 && apiUser.role === "admin") {
      showInitialDataSetup(apiUser);
      return false;
    }
    if (error instanceof ApiError && error.status === 403) {
      await logoutAccount();
      showLogin(text("login.usernameNotAuthorized"));
      return false;
    }
    if (error instanceof ApiError && error.status === 503) {
      await logoutAccount();
      showLogin(text("login.dataNotReady"));
      return false;
    }
    throw error;
  }
  const person = findPersonByUsername(result.data, apiUser.username);
  if (!person) {
    await logoutAccount();
    showLogin(text("login.usernameNotAuthorized"));
    return false;
  }
  state.data = result.data;
  state.dataRevision = result.revision;
  state.readOnly = apiUser.role === "militar";
  state.user = { ...person, papel: apiUser.role };
  state.route = isAdmin(state.user) ? "counts" : "home";
  state.usernameEntry = "";
  state.loginName = "";
  state.loginPersonId = null;
  state.pinEntry = "";
  state.pinError = "";
  state.lockoutSeconds = 0;
  paint({ focusMain: true });
  return true;
}

async function handlePinComplete(code) {
  if (typeof code !== "string" || !code.length || code.length > 128 || state.authenticating) return;
  if (state.lockoutSeconds > 0) {
    state.pinEntry = "";
    state.pinError = text("login.blocked", { seconds: state.lockoutSeconds });
    paint();
    return;
  }
  state.authenticating = true;
  try {
    const result = await loginAccount(state.loginPersonId, code);
    await establishApiSession(result.user);
  } catch (error) {
    state.pinEntry = "";
    if (error instanceof ApiError && error.status === 429) {
      state.lockoutSeconds = 5 * 60;
      state.pinError = text("login.blocked", { seconds: state.lockoutSeconds });
      startLockoutCountdown();
    } else {
      state.pinError = error instanceof ApiError && error.status === 401
        ? text("login.incorrect")
        : text("login.apiUnavailable");
    }
    paint();
  } finally {
    state.authenticating = false;
  }
}

function collectLaunchDraft(form) {
  const assignments = {};
  const functionCounts = new Map();
  for (const select of form.querySelectorAll("[data-function]")) {
    const functionName = select.dataset.function;
    const index = functionCounts.get(functionName) || 0;
    functionCounts.set(functionName, index + 1);
    assignments[`${functionName}-${index}`] = select.value;
  }
  return {
    tipo: form.elements.tipo.value,
    tipo_dia: form.elements.tipo_dia.value,
    data: form.elements.data.value,
    assignments,
  };
}

function validationMessage(reason) {
  const messages = {
    invalid: "launch.requiredDate",
    "duplicate-date": "launch.duplicateDate",
    "duplicate-person": "launch.duplicates",
    incomplete: "launch.missingFields",
    ineligible: "launch.invalidAssignment",
    interval: "launch.intervalViolation",
    "invalid-day-type": "launch.invalidDayType",
  };
  return text(messages[reason] || "launch.invalidAssignment");
}

function handleLaunchChange(target) {
  const form = root.querySelector("#launch-form");
  if (!form) return;
  const draft = collectLaunchDraft(form);
  if (target.id === "launch-type") {
    draft.assignments = {};
    state.launchDraft = draft;
    state.launchError = "";
    paint();
    return;
  }
  if (target.id === "launch-date") {
    draft.tipo_dia = getCalendarDayType(draft.data) || draft.tipo_dia;
    form.elements.tipo_dia.value = draft.tipo_dia;
  }
  state.launchDraft = draft;
  state.launchError = "";
  const feedback = root.querySelector("#launch-error");
  if (feedback) feedback.textContent = "";
}

function handleSuggest() {
  const form = root.querySelector("#launch-form");
  if (!form) return;
  const draft = collectLaunchDraft(form);
  if (!draft.data) {
    state.launchDraft = draft;
    state.launchError = text("launch.requiredDate");
    paint();
    return;
  }
  const suggestion = suggestService(state.data, {
    type: draft.tipo,
    date: draft.data,
    dayType: draft.tipo_dia,
  });
  if (suggestion.reason === "invalid-day-type") {
    state.launchDraft = draft;
    state.launchError = text("launch.invalidDayType");
    paint();
    return;
  }
  const assignments = {};
  for (const [functionName, ids] of Object.entries(suggestion.assignments)) {
    ids.forEach((id, index) => { assignments[`${functionName}-${index}`] = String(id); });
  }
  state.launchDraft = { ...draft, assignments };
  state.launchError = suggestion.complete ? "" : text("launch.insufficient");
  paint({ transition: false });
}

async function submitLaunch(event) {
  event.preventDefault();
  if (!isOperator(state.user)) {
    showToast(text("errors.permission"), "error");
    return;
  }
  const form = event.target;
  const draft = collectLaunchDraft(form);
  state.launchDraft = draft;
  if (!draft.data) {
    state.launchError = text("launch.requiredDate");
    paint();
    return;
  }
  const selects = [...form.querySelectorAll("[data-function]")];
  if (selects.some(select => !select.value)) {
    state.launchError = text("launch.missingFields");
    paint();
    return;
  }
  const items = selects.map(select => ({
    funcao: select.dataset.function,
    militar_id: Number(select.value),
  }));
  const service = { id: nextId(state.data.servicos), tipo: draft.tipo, tipo_dia: draft.tipo_dia, data: draft.data, itens: items };
  const validation = validateService(state.data, service);
  if (!validation.ok) {
    state.launchError = validationMessage(validation.reason);
    paint();
    return;
  }
  if (!await updateData(data => data.servicos.push(service))) return;
  state.recentServiceId = service.id;
  state.route = "saved";
  state.launchError = "";
  const resetDate = isoToday();
  state.launchDraft = { tipo: draft.tipo, tipo_dia: getCalendarDayType(resetDate) || "normal", data: resetDate, assignments: {} };
  paint({ focusMain: true });
}

async function undoService(id) {
  if (!isOperator(state.user)) {
    showToast(text("errors.permission"), "error");
    return;
  }
  return undoServiceConfirmed(id);
}

async function undoServiceConfirmed(id) {
  const service = state.data.servicos.find(item => String(item.id) === String(id));
  if (!service) return;
  if (state.data.trocas.some(swap => String(swap.servico_id) === String(service.id))) {
    showToast(text("scales.hasSwaps"), "error");
    return;
  }
  const response = await showDialog({
    title: text("home.undoSaved"),
    message: text("home.confirmUndo"),
    acceptLabel: text("home.undoSaved"),
  });
  if (!response.accepted) return;
  if (await updateData(data => { data.servicos = data.servicos.filter(item => String(item.id) !== String(service.id)); })) {
    state.recentServiceId = null;
    state.route = "home";
    paint({ afterUpdate: () => showToast(text("home.undoDone")) });
  }
}

async function deleteService(id) {
  const service = state.data.servicos.find(item => String(item.id) === String(id));
  if (!service || !isOperator(state.user)) return;
  if (state.data.trocas.some(swap => String(swap.servico_id) === String(service.id))) {
    showToast(text("scales.hasSwaps"), "error");
    return;
  }
  const response = await showDialog({
    title: text("scales.delete"),
    message: text("scales.confirmDelete"),
    acceptLabel: text("scales.delete"),
  });
  if (!response.accepted) return;
  const deletedService = JSON.parse(JSON.stringify(service));
  if (await updateData(data => { data.servicos = data.servicos.filter(item => String(item.id) !== String(service.id)); })) {
    if (String(state.recentServiceId) === String(service.id)) state.recentServiceId = null;
    paint({
      afterUpdate: () => showToast(text("scales.deleted"), "success", {
        label: text("common.undo"),
        onActivate: () => restoreDeletedService(deletedService),
      }),
    });
  }
}

async function restoreDeletedService(service) {
  if (!isOperator(state.user) || state.readOnly) {
    showToast(text("errors.permission"), "error");
    return;
  }
  const conflict = state.data.servicos.some(item =>
    String(item.id) === String(service.id) || (item.tipo === service.tipo && item.data === service.data));
  if (conflict) {
    showToast(text("errors.noUndo"), "error");
    return;
  }
  if (await updateData(data => data.servicos.push(service))) {
    paint({ afterUpdate: () => showToast(text("scales.undoDeleted")) });
  }
}

function collectSwapForm(form) {
  return {
    servicoId: form.elements.servico_id.value,
    itemIndex: form.elements.item_index.value,
    militarEntrou: form.elements.militar_entrou.value,
    motivo: form.elements.motivo.value.trim(),
  };
}

function updateSwapDraft(form, changed) {
  const draft = collectSwapForm(form);
  if (changed === "service") {
    draft.itemIndex = "";
    draft.militarEntrou = "";
    draft.motivo = "";
  }
  if (changed === "leaving") draft.militarEntrou = "";
  state.swapDraft = draft;
  paint();
}

async function submitSwap(event) {
  event.preventDefault();
  if (!isOperator(state.user)) {
    showToast(text("errors.permission"), "error");
    return;
  }
  const draft = collectSwapForm(event.target);
  const service = state.data.servicos.find(item => String(item.id) === String(draft.servicoId));
  const index = draft.itemIndex === "" ? -1 : Number(draft.itemIndex);
  const validation = validateSwap(state.data, service, index, draft.militarEntrou);
  const feedback = root.querySelector("#swap-error");
  if (!validation.ok) {
    const messages = {
      "service-missing": "swaps.chooseService",
      invalid: "swaps.invalid",
      ineligible: "swaps.ineligible",
      "same-person": "swaps.samePerson",
      "already-on-service": "swaps.alreadyOnService",
      interval: "swaps.interval",
    };
    if (feedback) feedback.textContent = text(messages[validation.reason] || "swaps.invalid");
    return;
  }

  const timestamp = new Date().toISOString();
  const swap = {
    id: nextId(state.data.trocas),
    servico_id: service.id,
    militar_saiu: validation.leavingId,
    militar_entrou: validation.enteringId,
    registrado_por: state.user.id,
    data_hora: timestamp,
  };
  if (draft.motivo) swap.motivo = draft.motivo;
  const saved = await updateData(data => {
    data.servicos.find(item => String(item.id) === String(service.id)).itens[index].militar_id = validation.enteringId;
    data.trocas.push(swap);
  });
  if (saved) {
    state.swapDraft = { servicoId: "", itemIndex: "", militarEntrou: "", motivo: "" };
    state.highlightPersonId = validation.enteringId;
    paint({ afterUpdate: () => showToast(text("swaps.success")) });
  }
}

async function undoLastSwap() {
  if (!isOperator(state.user)) return;
  const last = state.data.trocas.reduce((latest, swap) =>
    !latest || String(swap.data_hora || "") >= String(latest.data_hora || "") ? swap : latest, null);
  if (!last) return;
  const service = state.data.servicos.find(item => String(item.id) === String(last.servico_id));
  if (!service) {
    showToast(text("swaps.serviceMissing"), "error");
    return;
  }
  const matches = service.itens.map((item, index) =>
    String(item.militar_id) === String(last.militar_entrou) ? index : -1).filter(index => index >= 0);
  if (matches.length !== 1) {
    showToast(text("swaps.cannotUndo"), "error");
    return;
  }
  const index = matches[0];
  const validation = validateSwap(state.data, service, index, last.militar_saiu);
  if (!validation.ok) {
    showToast(text("swaps.cannotUndo"), "error");
    return;
  }
  const response = await showDialog({
    title: text("swaps.undo"),
    message: text("swaps.confirmUndo"),
    acceptLabel: text("swaps.undo"),
  });
  if (!response.accepted) return;

  const reversal = {
    id: nextId(state.data.trocas),
    servico_id: service.id,
    militar_saiu: validation.leavingId,
    militar_entrou: validation.enteringId,
    registrado_por: state.user.id,
    data_hora: new Date().toISOString(),
    motivo: `Desfazimento da troca #${last.id}`,
  };
  if (await updateData(data => {
    data.servicos.find(item => String(item.id) === String(service.id)).itens[index].militar_id = validation.enteringId;
    data.trocas.push(reversal);
  })) {
    state.highlightPersonId = validation.enteringId;
    paint({ afterUpdate: () => showToast(text("swaps.undoSuccess")) });
  }
}

async function deactivatePersonnel(id) {
  if (!isOperator(state.user) || state.readOnly) return;
  const person = state.data.militares.find(item => String(item.id) === String(id));
  if (!person || person.estado !== "ativo" || String(person.id) === String(state.user.id)) return;
  const response = await showDialog({
    title: text("personnel.deactivate"),
    message: text("personnel.confirmDeactivate"),
    inputLabel: text("personnel.deactivateReason"),
    inputOptions: [
      ["baixa", text("personnel.reasonDischarge")],
      ["licenciamento", text("personnel.reasonLicense")],
      ["transferencia", text("personnel.reasonTransfer")],
      ["outro", text("personnel.reasonOther")],
    ],
    acceptLabel: text("personnel.deactivate"),
  });
  if (!response.accepted) return;
  const oldStatus = { estado: person.estado, desligado_em: person.desligado_em, motivo_desligamento: person.motivo_desligamento };
  const event = {
    id: nextId(state.data.historico_efetivo),
    militar_id: person.id,
    data_hora: new Date().toISOString(),
    acao: text("personnel.actionDeactivated"),
    posto: displayRank(person),
    guerra: person.guerra,
    feito_por: state.user.id,
  };
  if (await updateData(data => {
    const target = data.militares.find(item => item.id === person.id);
    Object.assign(target, updatePersonnelStatus(target, "desligado", {
      date: event.data_hora,
      reason: response.value,
    }));
    data.historico_efetivo.push(event);
  })) {
    paint({ afterUpdate: () => showToast(text("personnel.deactivated"), "success", {
      label: text("common.undo"),
      onActivate: () => restorePersonnelStatus(person.id, oldStatus, event.id),
    }) });
  }
}

async function restorePersonnelStatus(id, oldStatus, eventId) {
  if (!isOperator(state.user) || state.readOnly) {
    showToast(text("errors.permission"), "error");
    return;
  }
  if (!state.data.militares.some(person => String(person.id) === String(id))) {
    showToast(text("errors.noUndo"), "error");
    return;
  }
  if (await updateData(data => {
    const target = data.militares.find(person => String(person.id) === String(id));
    Object.assign(target, oldStatus);
    data.historico_efetivo = data.historico_efetivo.filter(entry => entry.id !== eventId);
  })) {
    paint({ afterUpdate: () => showToast(text("personnel.reactivated")) });
  }
}

async function reactivatePersonnel(id) {
  if (!isOperator(state.user) || state.readOnly) return;
  const person = state.data.militares.find(item => String(item.id) === String(id));
  if (!person || person.estado !== "desligado") return;
  if (await updateData(data => {
    const target = data.militares.find(item => item.id === person.id);
    Object.assign(target, updatePersonnelStatus(target, "ativo"));
    addPersonnelHistory(data, target, text("personnel.actionReactivated"));
  })) {
    paint({ afterUpdate: () => showToast(text("personnel.reactivated")) });
  }
}

async function deletePersonnel(id) {
  if (!isOperator(state.user) || state.readOnly) return;
  const person = state.data.militares.find(item => String(item.id) === String(id));
  if (!person || String(person.id) === String(state.user.id) || !canDeletePersonnel(state.data, person.id)) {
    showToast(text("personnel.confirmDeactivate"), "error");
    return;
  }
  const response = await showDialog({
    title: text("counts.remove"),
    message: text("personnel.confirmDelete"),
    acceptLabel: text("counts.remove"),
  });
  if (!response.accepted) return;
  if (await updateData(data => {
    addPersonnelHistory(data, person, text("personnel.actionDeleted"));
    data.militares = data.militares.filter(item => item.id !== person.id);
  })) {
    paint({ afterUpdate: () => showToast(text("personnel.deleted")) });
  }
}

function clearImportedNames(review) {
  if (!review) return;
  for (const category of ["novos", "mudancas", "ausentes", "iguais", "revisar"]) {
    for (const entry of review[category] || []) {
      const record = entry.record || entry;
      if (record && typeof record === "object") {
        record.nome_completo = "";
        record.nome = "";
      }
    }
  }
}

function closePersonnelReview() {
  clearImportedNames(state.personnelReview);
  state.personnelReview = null;
  state.reviewTab = "revisar";
  state.pdfProgress = null;
  paint();
}

async function beginPersonnelReview(records) {
  if (!Array.isArray(records) || !records.length) {
    showToast(text("personnelImport.pdfNoText"), "error");
    return;
  }
  try {
    const compared = await comparePersonnel(state.data.militares, records);
    state.personnelReview = { ...compared, fullRoster: false };
    state.reviewTab = compared.revisar.length ? "revisar" : compared.novos.length ? "novos" : "mudancas";
    state.route = "counts";
    paint({ focusMain: true });
  } catch (error) {
    console.error("Não foi possível comparar o efetivo importado.", error);
    showToast(text("personnelImport.compareError"), "error");
  }
}

function includePdfFontNames(page, textContent) {
  const styles = { ...(textContent.styles || {}) };
  for (const item of textContent.items || []) {
    const fontName = item.fontName;
    const available = Boolean(fontName && page.commonObjs?.has?.(fontName));
    if (!available) continue;
    const font = page.commonObjs.get(fontName);
    if (!font || typeof font !== "object") continue;
    const previous = styles[fontName] || {};
    styles[fontName] = {
      ...previous,
      fontFamily: [previous.fontFamily, font.name, font.loadedName, font.fontFamily]
        .filter(value => typeof value === "string")
        .join(" "),
      fontWeight: font.isBold || font.bold ? 700 : previous.fontWeight,
    };
  }
  return { ...textContent, styles };
}

async function handlePersonnelPdf(event) {
  if (!isOperator(state.user) || state.readOnly) {
    event.target.value = "";
    showToast(text("errors.permission"), "error");
    return;
  }
  const file = event.target.files?.[0];
  if (!file) return;
  let bytes = null;
  let pdf = null;
  state.pdfCancelled = false;
  state.pdfProgress = { current: 0, total: 0 };
  paint();
  try {
    const pdfjs = await import("../vendor/pdfjs/pdf.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdfjs/pdf.worker.mjs", import.meta.url).href;
    bytes = new Uint8Array(await file.arrayBuffer());
    state.pdfLoadingTask = pdfjs.getDocument({ data: bytes });
    pdf = await state.pdfLoadingTask.promise;
    state.pdfProgress = { current: 0, total: pdf.numPages };
    const { parsePersonnelPdfText } = await import("./personnel-pdf.js");
    const records = [];
    let textItemCount = 0;
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      if (state.pdfCancelled) return;
      state.pdfProgress = { current: pageNumber - 1, total: pdf.numPages };
      paint();
      const page = await pdf.getPage(pageNumber);
      await page.getOperatorList();
      const content = await page.getTextContent();
      textItemCount += content.items.length;
      records.push(...parsePersonnelPdfText(includePdfFontNames(page, content)));
      page.cleanup();
      state.pdfProgress = { current: pageNumber, total: pdf.numPages };
    }
    if (state.pdfCancelled) return;
    if (!textItemCount) {
      state.pdfProgress = null;
      showToast(text("personnelImport.pdfNoText"), "error");
      paint();
      return;
    }
    if (records.some(record => record.needsReview)) showToast(text("personnelImport.pdfNoBold"), "error");
    await beginPersonnelReview(records);
  } catch (error) {
    if (!state.pdfCancelled) {
      console.error("Não foi possível processar o PDF do boletim interno.", error);
      showToast(text(error?.name === "PasswordException" ? "personnelImport.pdfError" : "personnelImport.pdfError"), "error");
    }
  } finally {
    try { await state.pdfLoadingTask?.destroy(); } catch (error) { console.error("Não foi possível fechar o leitor de PDF.", error); }
    pdf?.cleanup?.();
    if (bytes?.buffer?.byteLength) bytes.fill(0);
    state.pdfLoadingTask = null;
    state.pdfProgress = null;
    event.target.value = "";
    paint();
  }
}

async function handlePersonnelFile(event) {
  const input = event.target;
  const file = input.files?.[0];
  if (!file) return;
  try {
    if (!isOperator(state.user) || state.readOnly) {
      showToast(text("errors.permission"), "error");
      return;
    }
    if (file.size > 5 * 1024 * 1024) throw new RangeError("personnel-file-size");
    const records = parsePersonnelFile(await file.text());
    await beginPersonnelReview(records);
  } catch {
    console.error("Não foi possível ler o arquivo de efetivo.");
    showToast(text("personnelImport.fileError"), "error");
  } finally {
    input.value = "";
  }
}

function cancelPersonnelPdf() {
  state.pdfCancelled = true;
  state.pdfProgress = null;
  try {
    state.pdfLoadingTask?.destroy();
  } catch (error) {
    console.error("Não foi possível cancelar a leitura do PDF.", error);
  }
  paint();
}

function updateReviewEntry(category, index, field, value) {
  const list = state.personnelReview?.[category];
  const entry = list?.[Number(index)];
  if (!entry) return;
  if (field === "selected") {
    if (category === "ausentes" && !state.personnelReview.fullRoster) return;
    entry.selected = value;
    return;
  }
  const record = entry.record || entry;
  record[field] = value;
  if (field === "guerra") record.nome_de_guerra = value;
  if (field === "posto" || field === "vinculo") {
    const normalized = normalizePersonnelRank(
      field === "posto" ? value : record.posto,
      field === "vinculo" ? value : record.vinculo,
    );
    record.posto = normalized.posto;
    record.vinculo = normalized.vinculo;
  }
  if (field === "vinculo" && ["EP", "EV"].includes(value)) {
    entry.reasons = (entry.reasons || []).filter(reason => reason !== "unknownAffiliation");
  }
  if (category === "revisar" && !entry.reasons?.includes("unknownAffiliation") && record.posto && record.guerra &&
    ["3º Sgt", "Cb", "Sd"].includes(record.posto)) {
    record.needsReview = false;
    entry.reasons = [];
    record.reviewReasons = [];
    entry.selected = true;
  }
}

function selectAllReview(category) {
  const review = state.personnelReview;
  if (!review || !Array.isArray(review[category])) return;
  if (category === "ausentes" && !review.fullRoster) return;
  const incomingNames = new Map();
  for (const key of ["revisar", "novos", "mudancas", "iguais"]) {
    for (const entry of review[key]) {
      const name = normalizeWarName(entry.record?.guerra || "");
      if (name) incomingNames.set(name, (incomingNames.get(name) || 0) + 1);
    }
  }
  for (const entry of review[category]) {
    const name = normalizeWarName(entry.record?.guerra || "");
    if (name && incomingNames.get(name) > 1) continue;
    if (category !== "revisar" || (!entry.record.needsReview && !entry.reasons?.length)) entry.selected = true;
  }
  paint({ transition: false });
}

function setReviewTab(tab) {
  if (!state.personnelReview || !["revisar", "novos", "mudancas", "ausentes", "iguais"].includes(tab)) return;
  state.reviewTab = tab;
  paint({ transition: false });
}

async function applyPersonnelReview() {
  if (!isOperator(state.user) || state.readOnly || !state.personnelReview) return;
  const review = state.personnelReview;
  if (review.revisar.some(entry => entry.selected && entry.record.needsReview)) {
    showToast(text("personnelImport.resolveReview"), "error");
    return;
  }
  const resolvedReview = review.revisar
    .filter(entry => entry.selected && !entry.record.needsReview && entry.record.posto && entry.record.guerra)
    .map(entry => entry.record);
  let reclassified = { novos: [], mudancas: [], iguais: [], ausentes: [], revisar: [] };
  if (resolvedReview.length) {
    reclassified = await comparePersonnel(state.data.militares, resolvedReview);
  }
  const selectedNew = [...review.novos.filter(entry => entry.selected), ...reclassified.novos];
  const selectedChanges = [...review.mudancas.filter(entry => entry.selected), ...reclassified.mudancas];
  const selectedMissing = review.fullRoster ? review.ausentes.filter(entry => entry.selected) : [];
  const selectedChangesById = new Map(selectedChanges.map(entry => [String(entry.current.id), entry.record || entry]));
  const disabledIds = new Set(selectedMissing.map(entry => String(entry.current.id)));
  const finalRoster = state.data.militares
    .filter(person => !disabledIds.has(String(person.id)))
    .map(person => {
      const change = selectedChangesById.get(String(person.id));
      return change ? { ...person, ...change } : person;
    });
  finalRoster.push(...selectedNew.map(entry => entry.record || entry));
  const finalIdentities = new Map();
  for (const person of finalRoster) {
    const key = normalizeWarName(String(person.guerra || person.nome_de_guerra || ""));
    if (key) finalIdentities.set(key, (finalIdentities.get(key) || 0) + 1);
  }
  for (const record of [...selectedNew, ...selectedChanges].map(entry => entry.record || entry)) {
    const rank = normalizePersonnelRank(record.posto, record.vinculo);
    const name = String(record.guerra || record.nome_de_guerra || "").trim();
    const key = normalizeWarName(name);
    if (!name || !["3º Sgt", "Cb", "Sd"].includes(rank.posto)) {
      showToast(text("personnelImport.compareError"), "error");
      return;
    }
    if ((finalIdentities.get(key) || 0) > 1) {
      showToast(text("personnelImport.noDuplicateWarName"), "error");
      return;
    }
  }

  let snapshot;
  try {
    snapshot = createRosterSnapshot(state.data);
  } catch (error) {
    console.error("Não foi possível criar o ponto de restauração do efetivo.", error);
    showToast(text("personnelImport.snapshotError"), "error");
    return;
  }

  const draft = JSON.parse(snapshot);
  try {
    const prepared = [];
    for (const entry of selectedNew) {
      const record = entry.record || entry;
      const salt = record.nome_completo ? createRecognitionSalt() : "";
      const hash = record.nome_completo ? await hashRecognitionName(record.nome_completo, salt) : "";
      prepared.push({ kind: "new", record, salt, hash });
    }
    for (const entry of selectedChanges) {
      const record = entry.record || entry;
      const salt = record.nome_completo ? createRecognitionSalt() : "";
      const hash = record.nome_completo ? await hashRecognitionName(record.nome_completo, salt) : "";
      prepared.push({ kind: "change", entry, record, salt, hash });
    }
    for (const { kind, entry, record, salt, hash } of prepared) {
      const rank = normalizePersonnelRank(record.posto, record.vinculo);
      if (kind === "new") {
        const person = {
          id: nextId(draft.militares),
          posto: rank.posto,
          vinculo: rank.vinculo,
          guerra: record.guerra.trim(),
          papel: "militar",
          situacao: "apto",
          estado: "ativo",
          desligado_em: "",
          motivo_desligamento: "",
          motorista: false,
          na_escala: true,
          codigo_salt: "",
          codigo_hash: "",
          reconhecimento_salt: salt,
          reconhecimento_hash: hash,
        };
        draft.militares.push(person);
        addPersonnelHistory(draft, person, text("personnel.actionAdded"));
      } else {
        const person = draft.militares.find(candidate => String(candidate.id) === String(entry.current.id));
        if (!person) throw new Error("O militar correspondente não existe mais.");
        const wasInactive = person.estado === "desligado";
        person.posto = rank.posto;
        person.vinculo = rank.vinculo;
        person.guerra = record.guerra.trim();
        if (wasInactive) {
          Object.assign(person, updatePersonnelStatus(person, "ativo"));
        }
        if (salt) {
          person.reconhecimento_salt = salt;
          person.reconhecimento_hash = hash;
        }
        addPersonnelHistory(draft, person, text(wasInactive ? "personnel.actionReactivated" : "personnel.actionEdited"));
      }
    }
    for (const entry of selectedMissing) {
      const person = draft.militares.find(candidate => candidate.id === entry.current.id);
      if (!person) continue;
      Object.assign(person, updatePersonnelStatus(person, "desligado", {
        date: new Date().toISOString(),
        reason: "outro",
      }));
      addPersonnelHistory(draft, person, text("personnel.actionDeactivated"));
    }
    if (!await persist(draft)) return;
    state.personnelUndoSnapshotData = snapshot;
    state.personnelUndoSnapshotState = JSON.stringify(state.data);
    window.clearTimeout(state.rosterSnapshotTimer);
    state.rosterSnapshotTimer = window.setTimeout(() => {
      if (state.personnelUndoSnapshotState !== JSON.stringify(state.data)) return;
      state.personnelUndoSnapshotState = "";
      state.personnelUndoSnapshotData = "";
      state.rosterSnapshotTimer = null;
    }, 7000);
    const summary = rosterChangeSummary({ novos: selectedNew, mudancas: selectedChanges }, selectedMissing.length);
    const toast = text("personnelImport.summary", summary);
    clearImportedNames(review);
    state.personnelReview = null;
    state.reviewTab = "revisar";
    paint({ afterUpdate: () => showToast(toast, "success", {
      label: text("common.undo"),
      onActivate: restorePersonnelSnapshot,
    }) });
  } catch (error) {
    console.error("Não foi possível aplicar a revisão do efetivo.", error);
    showToast(text(error.message === "crypto-unavailable" ? "login.unsupportedCrypto" : "personnelImport.compareError"), "error");
  } finally {
    clearImportedNames(review);
  }
}

async function restorePersonnelSnapshot() {
  if (!isOperator(state.user) || state.readOnly) return;
  try {
    const snapshot = state.personnelUndoSnapshotData;
    if (!snapshot || !state.personnelUndoSnapshotState ||
      JSON.stringify(state.data) !== state.personnelUndoSnapshotState) {
      state.personnelUndoSnapshotState = "";
      state.personnelUndoSnapshotData = "";
      throw new Error("snapshot-missing");
    }
    const restored = await saveImportedRepository(parseRosterSnapshot(snapshot), state.dataRevision);
    state.data = restored.data;
    state.dataRevision = restored.revision;
    const member = restored.data.militares.find(person => person.id === state.user.id);
    state.user = member ? { ...member, papel: state.apiUser.role } : null;
    window.clearTimeout(state.rosterSnapshotTimer);
    state.rosterSnapshotTimer = null;
    state.personnelUndoSnapshotState = "";
    state.personnelUndoSnapshotData = "";
    paint({ afterUpdate: () => showToast(text("scales.undoDeleted")) });
  } catch (error) {
    console.error("Não foi possível restaurar o ponto de efetivo.", error);
    showToast(text(error instanceof ApiError && error.code === "backup_failed" ? "data.backupFailed" : "errors.noUndo"), "error");
  }
}

function clearGeneratedCodes() {
  state.generatedCodes = [];
  paint();
}

async function copyGeneratedCode(id) {
  const entry = state.generatedCodes.find(code => String(code.id) === String(id));
  if (!entry) return;
  try {
    await navigator.clipboard.writeText(entry.code);
    showToast(text("personnel.copiedCode"));
  } catch (error) {
    console.error("Não foi possível copiar o código gerado.", error);
    showToast(text("personnel.copyCodeError"), "error");
  }
}

function closeServiceMenus() {
  for (const trigger of root.querySelectorAll('[data-action="toggle-service-menu"]')) {
    if (trigger.getAttribute("aria-expanded") !== "true") continue;
    const menu = trigger.nextElementSibling;
    trigger.setAttribute("aria-expanded", "false");
    if (!menu) continue;
    menu.classList.remove("is-open");
    menu.setAttribute("aria-hidden", "true");
    menu.inert = true;
    window.setTimeout(() => {
      if (trigger.getAttribute("aria-expanded") !== "true") {
        menu.hidden = true;
        menu.removeAttribute("aria-hidden");
        menu.inert = false;
      }
    }, 200);
  }
}

function handleKeydown(event) {
  if (event.key !== "Escape") return;
  if (state.personnelReview) {
    closePersonnelReview();
    return;
  }
  const trigger = root.querySelector('[data-action="toggle-service-menu"][aria-expanded="true"]');
  if (!trigger) return;
  closeServiceMenus();
  trigger.focus();
}

function updatePinDots() {
  const input = root.querySelector("#pin-input");
  if (input) input.value = state.pinEntry;
  const dots = root.querySelectorAll(".pin-dot");
  dots.forEach((dot, index) => dot.classList.toggle("is-filled", index < state.pinEntry.length));
  root.querySelector(".pin-dots")?.classList.remove("is-error");
  const feedback = root.querySelector(".pin-panel__feedback");
  if (feedback && state.pinEntry.length) feedback.textContent = "";
}

function enterPinDigit(digit) {
  if (state.lockoutSeconds > 0 || state.pinEntry.length >= 4 || !/^\d$/.test(digit)) return;
  state.pinEntry += digit;
  state.pinError = "";
  updatePinDots();
  if (state.pinEntry.length === 4) {
    const code = state.pinEntry;
    window.setTimeout(() => handlePinComplete(code), 60);
  }
}

function handleInput(event) {
  const target = event.target;
  if (target.id === "login-name") {
    state.usernameEntry = target.value;
    state.loginError = "";
    const feedback = root.querySelector(".login-name-feedback");
    if (feedback) feedback.textContent = "";
    return;
  }
  if (target.id === "pin-input") {
    const digits = target.value.replace(/\D/g, "").slice(0, 4);
    state.pinEntry = digits;
    state.pinError = "";
    updatePinDots();
    if (digits.length === 4) window.setTimeout(() => handlePinComplete(digits), 60);
    return;
  }
  if (target.matches('[data-personnel-filter="query"]')) {
    state.personnelFilters = { ...state.personnelFilters, query: target.value };
    const selection = target.selectionStart;
    paint();
    requestAnimationFrame(() => {
      const search = root.querySelector('[data-personnel-filter="query"]');
      search?.focus();
      search?.setSelectionRange(selection, selection);
    });
  }
}

function handleClick(event) {
  const menuTrigger = event.target.closest('[data-action="toggle-service-menu"]');
  const openMenuTrigger = root.querySelector('[data-action="toggle-service-menu"][aria-expanded="true"]');
  if (menuTrigger) {
    const menu = menuTrigger.nextElementSibling;
    const shouldOpen = Boolean(menu && (menu.hidden || menu.inert || menu.getAttribute("aria-hidden") === "true"));
    closeServiceMenus();
    if (shouldOpen && menu) {
      menu.hidden = false;
      menu.inert = false;
      menu.removeAttribute("aria-hidden");
      menuTrigger.setAttribute("aria-expanded", "true");
      menu.classList.add("is-open");
      menu.querySelector("button")?.focus();
    }
    return;
  }
  if (openMenuTrigger && !openMenuTrigger.parentElement.contains(event.target)) closeServiceMenus();

  const routeButton = event.target.closest("[data-route]");
  if (routeButton) {
    event.preventDefault();
    routeTo(routeButton.dataset.route);
    return;
  }
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { action } = button.dataset;
  const personnelActions = {
    "add-personnel": () => savePersonnelForm(),
    "edit-personnel": () => savePersonnelForm(button.dataset.id),
    "deactivate-personnel": () => deactivatePersonnel(button.dataset.id),
    "reactivate-personnel": () => reactivatePersonnel(button.dataset.id),
    "delete-personnel": () => deletePersonnel(button.dataset.id),
    "set-personnel-pin": () => assignPersonnelPin(button.dataset.id),
    "generate-personnel-code": () => generateAccessCodes(button.dataset.id),
    "generate-personnel-codes": () => generateAccessCodes(),
    "print-personnel-codes": () => {
      document.body.classList.add("printing-codes");
      window.print();
    },
    "copy-personnel-code": () => copyGeneratedCode(button.dataset.id),
    "close-generated-codes": () => clearGeneratedCodes(),
    "choose-personnel-pdf": () => root.querySelector("#personnel-pdf")?.click(),
    "choose-personnel-file": () => root.querySelector("#personnel-file")?.click(),
    "cancel-pdf": () => cancelPersonnelPdf(),
    "cancel-personnel-review": () => closePersonnelReview(),
    "apply-personnel-review": () => applyPersonnelReview(),
    "select-all-review": () => selectAllReview(button.dataset.category),
    "personnel-review-tab": () => setReviewTab(button.dataset.tab),
    "select-guerra-candidate": () => {
      updateReviewEntry(button.dataset.reviewCategory, button.dataset.reviewIndex, "guerra", button.dataset.candidate);
      paint();
    },
  };
  if (personnelActions[action]) {
    personnelActions[action]();
    return;
  }
  if (action === "change-pin") {
    void changeOwnPin();
    return;
  }
  if (action === "sort-personnel") {
    const key = button.dataset.sort;
    state.personnelSort = {
      key,
      direction: state.personnelSort.key === key ? state.personnelSort.direction * -1 : 1,
    };
    paint();
    return;
  }
  if (action === "pin-digit") {
    enterPinDigit(button.dataset.digit);
    return;
  }
  if (action === "change-login") {
    state.usernameEntry = state.loginName;
    state.loginPersonId = null;
    state.loginName = "";
    state.loginError = "";
    state.pinEntry = "";
    state.pinError = "";
    paint({ afterUpdate: () => root.querySelector("#login-name")?.focus({ preventScroll: true }) });
    return;
  }
  if (action === "retry-login-list") {
    void loadLoginCandidates();
    return;
  }
  if (action === "pin-backspace" || action === "pin-clear") {
    state.pinEntry = action === "pin-clear" ? "" : state.pinEntry.slice(0, -1);
    state.pinError = "";
    updatePinDots();
    return;
  }
  if (action === "delete-service") closeServiceMenus();
  if (action === "logout") {
    void logoutAccount().then(() => {
      clearSession();
      state.generatedCodes = [];
      showLogin();
    }).catch(error => {
      console.error("Não foi possível encerrar a sessão no servidor.", error);
      showToast(text("login.apiUnavailable"), "error");
    });
  } else if (action === "suggest") {
    handleSuggest();
  } else if (action === "toggle-theme") {
    toggleTheme();
  } else if (action === "count-type") {
    state.countType = button.dataset.type;
    paint();
  } else if (action === "delete-service") {
    deleteService(button.dataset.id);
  } else if (action === "undo-service") {
    undoService(button.dataset.id);
  } else if (action === "undo-swap") {
    undoLastSwap();
  } else if (action === "export-backup") {
    saveBackup();
  } else if (action === "export-database") {
    void saveDatabaseBackup(button);
  } else if (action === "print") {
    const month = root.querySelector("#export-month")?.value;
    if (!month) {
      root.querySelector("#export-error").textContent = text("export.chooseMonth");
      return;
    }
    window.print();
  } else if (action === "apply-update") {
    applyRemoteUpdate();
  } else if (action === "dismiss-update") {
    state.updateAvailable = false;
    state.remoteData = null;
    paint();
  }
}

async function handleChange(event) {
  const target = event.target;
  if (target.id === "personnel-pdf") {
    handlePersonnelPdf(event);
    return;
  }
  if (target.id === "personnel-file") {
    handlePersonnelFile(event);
    return;
  }
  if (target.matches("[data-full-roster]")) {
    if (state.personnelReview) state.personnelReview.fullRoster = target.checked;
    paint({ transition: false });
    return;
  }
  if (target.matches("[data-review-check]")) {
    updateReviewEntry(target.dataset.reviewCategory, target.dataset.reviewIndex, "selected", target.checked);
    return;
  }
  if (target.dataset.reviewField) {
    updateReviewEntry(target.dataset.reviewCategory, target.dataset.reviewIndex, target.dataset.reviewField, target.value);
    paint({ transition: false });
    return;
  }
  if (target.matches("[data-personnel-filter]")) {
    state.personnelFilters = { ...state.personnelFilters, [target.dataset.personnelFilter]: target.value };
    paint();
    return;
  }
  if (target.id === "launch-type" || target.id === "launch-day" || target.id === "launch-date") {
    handleLaunchChange(target);
    return;
  }
  if (target.matches("[data-function]")) {
    state.launchDraft = collectLaunchDraft(target.form);
    state.launchError = "";
    const feedback = root.querySelector("#launch-error");
    if (feedback) feedback.textContent = "";
    return;
  }
  if (target.id === "swap-service" || target.id === "swap-leaving") {
    updateSwapDraft(target.form, target.id === "swap-service" ? "service" : "leaving");
    return;
  }
  if (target.id === "export-month") {
    state.exportMonth = target.value;
    paint();
    return;
  }
  if (target.dataset.action === "change-situation") {
    if (!isOperator(state.user)) return showToast(text("errors.permission"), "error");
    const personId = Number(target.dataset.id);
    if (await updateData(data => {
      const person = data.militares.find(item => item.id === personId);
      if (!person) return;
      person.situacao = target.value;
      addPersonnelHistory(data, person, text("personnel.actionEdited"));
    })) {
      paint({ afterUpdate: () => showToast(text("counts.situation")) });
    }
    return;
  }
  if (target.dataset.action === "change-profile") {
    if (!isAdmin(state.user)) return showToast(text("errors.permission"), "error");
    const personId = Number(target.dataset.id);
    const person = state.data.militares.find(item => item.id === personId);
    if (!person || String(person.id) === String(state.user.id)) return showToast(text("errors.permission"), "error");
    if (await updateData(data => {
      const person = data.militares.find(item => item.id === personId);
      if (!person) return;
      person.papel = target.value;
      addPersonnelHistory(data, person, text("personnel.actionEdited"));
    })) {
      if (person.estado !== "ativo") {
        paint();
        return;
      }
      try {
        await createAccount(loginNameForPersonnel(person), target.value);
        paint();
      } catch (error) {
        console.error("Não foi possível sincronizar o papel da conta.", error);
        paint({ afterUpdate: () => showToast(text("personnel.roleSyncError"), "error") });
      }
    }
    return;
  }
  if (target.dataset.action === "toggle-driver" || target.dataset.action === "toggle-roster") {
    if (!isAdmin(state.user)) return showToast(text("errors.permission"), "error");
    const personId = Number(target.dataset.id);
    const field = target.dataset.action === "toggle-driver" ? "motorista" : "na_escala";
    if (await updateData(data => {
      const person = data.militares.find(item => item.id === personId);
      if (!person) return;
      person[field] = target.checked;
      addPersonnelHistory(data, person, text("personnel.actionEdited"));
    })) paint();
  }
}

async function handleSubmit(event) {
  if (event.target.id === "login-form") {
    handleUsernameSubmit(event);
  } else if (event.target.id === "password-login-form") {
    event.preventDefault();
    const input = event.target.elements.password;
    const password = input.value;
    input.value = "";
    await handlePinComplete(password);
  } else if (event.target.id === "initial-data-form") {
    await handleInitialDataImport(event);
  } else if (event.target.id === "initial-create-form") {
    await handleInitialDataCreate(event);
  } else if (event.target.id === "launch-form") {
    await submitLaunch(event);
  } else if (event.target.id === "swap-form") {
    await submitSwap(event);
  }
}

async function handleImport(event) {
  if (!isOperator(state.user)) {
    showToast(text("errors.permission"), "error");
    event.target.value = "";
    return;
  }
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const imported = await importRepositoryFile(file);
    const response = await showDialog({
      title: text("data.import"),
      message: text("data.confirmImport"),
      acceptLabel: text("data.import"),
    });
    if (!response.accepted) return;
    const saved = await saveImportedRepository(imported, state.dataRevision);
    state.data = saved.data;
    state.dataRevision = saved.revision;
    state.readOnly = false;
    state.remoteData = null;
    state.updateAvailable = false;
    const member = state.data.militares.find(person => person.id === safeSessionUserId());
    state.user = member ? { ...member, papel: state.apiUser.role } : null;
    if (!state.user) {
      await logoutAccount();
      showLogin(text("data.importSuccess"));
      return;
    }
    state.route = "home";
    paint({ afterUpdate: () => showToast(text("data.importSuccess")) });
  } catch (error) {
    console.error("Não foi possível importar o backup.", error);
    const message = error instanceof ApiError && error.status === 409
      ? text("data.concurrentUpdate")
      : error instanceof ApiError && error.code === "not_in_roster" ? text("data.importAdminMismatch")
      : error instanceof ApiError && error.code === "backup_failed" ? text("data.backupFailed")
      : error.message === "storage" ? text("data.storageError") : text("data.invalidFile");
    const feedback = root.querySelector("#data-error");
    if (feedback) feedback.textContent = message;
    else showToast(message, "error");
  } finally {
    event.target.value = "";
  }
}

async function handleInitialDataImport(event) {
  event.preventDefault();
  if (state.apiUser?.role !== "admin") {
    showLogin(text("errors.permission"));
    return;
  }
  const fileInput = root.querySelector("#initial-data-file");
  const feedback = root.querySelector("#initial-data-error");
  const file = fileInput?.files?.[0];
  if (!file) return;
  try {
    const imported = await importRepositoryFile(file);
    if (findPersonByUsername(imported, state.apiUser.username)?.papel !== "admin") {
      if (feedback) feedback.textContent = text("data.initialMissingAdmin");
      return;
    }
    const saved = await saveScaleData(imported, 0);
    state.data = saved.data;
    state.dataRevision = saved.revision;
    const person = findPersonByUsername(saved.data, state.apiUser.username);
    state.user = { ...person, papel: "admin" };
    state.readOnly = false;
    state.route = "counts";
    paint({ focusMain: true });
    showToast(text("data.importSuccess"), "success");
  } catch (error) {
    console.error("Não foi possível inicializar os dados do servidor.", error);
    if (error instanceof ApiError && error.status === 409) {
      await initialize();
      return;
    }
    if (feedback) feedback.textContent = error instanceof ApiError && error.status === 413
      ? text("data.initialImportError")
      : text("data.initialImportError");
  } finally {
    if (fileInput) fileInput.value = "";
  }
}

async function handleInitialDataCreate(event) {
  event.preventDefault();
  if (state.apiUser?.role !== "admin") {
    showLogin(text("errors.permission"));
    return;
  }
  const form = event.target;
  const feedback = root.querySelector("#initial-create-error");
  const values = new FormData(form);
  const person = {
    id: 1, posto: values.get("posto"), vinculo: values.get("vinculo"), guerra: String(values.get("guerra") || "").trim(),
    papel: "admin", situacao: "apto", motorista: values.has("motorista"), na_escala: values.has("na_escala"),
    estado: "ativo", desligado_em: "", motivo_desligamento: "",
    codigo_salt: "", codigo_hash: "", reconhecimento_salt: "", reconhecimento_hash: "",
  };
  if (loginNameForPersonnel(person) !== state.apiUser.username) {
    feedback.textContent = text("data.initialNameMismatch");
    return;
  }
  const data = { versao: 3, militares: [person], servicos: [], trocas: [], historico_efetivo: [] };
  try {
    const saved = await saveScaleData(data, 0);
    state.data = saved.data;
    state.dataRevision = saved.revision;
    state.user = { ...findPersonByUsername(saved.data, state.apiUser.username), papel: "admin" };
    state.readOnly = false;
    state.route = "counts";
    paint({ focusMain: true });
  } catch (error) {
    console.error("Não foi possível criar o efetivo inicial.", error);
    if (error instanceof ApiError && error.status === 409) {
      await initialize();
      return;
    }
    feedback.textContent = text("data.initialCreateError");
  }
}

async function applyRemoteUpdate() {
  if (!state.remoteData || state.readOnly) return;
  const response = await showDialog({
    title: text("data.update"),
    message: text("data.confirmUpdate"),
    acceptLabel: text("data.update"),
  });
  if (!response.accepted) return;
  try {
    const saved = await saveImportedRepository(mergeRemoteData(state.data, state.remoteData), state.dataRevision);
    state.data = saved.data;
    state.dataRevision = saved.revision;
    const member = state.data.militares.find(person => person.id === safeSessionUserId());
    state.user = member ? { ...member, papel: state.apiUser.role } : null;
    state.remoteData = null;
    state.updateAvailable = false;
    if (!state.user) {
      await logoutAccount();
      showLogin(text("data.importSuccess"));
      return;
    }
    state.route = "home";
    paint({ afterUpdate: () => showToast(text("data.update")) });
  } catch (error) {
    console.error("Não foi possível atualizar os dados remotos.", error);
    showToast(text(error instanceof ApiError && error.code === "backup_failed" ? "data.backupFailed" : "data.storageError"), "error");
  }
}

async function initialize() {
  root.setAttribute("aria-busy", "true");
  root.replaceChildren();
  const skeletonTimer = window.setTimeout(() => {
    setRenderedMarkup(root, `<main class="skeleton-screen" role="status" aria-label="${text("app.loading")}">
      <span class="skeleton-line skeleton-line--title"></span>
      <span class="skeleton-line skeleton-line--wide"></span>
      <span class="skeleton-line skeleton-line--short"></span>
      <span class="skeleton-line skeleton-line--wide"></span>
      <span class="skeleton-line skeleton-line--short"></span>
    </main>`);
  }, 180);
  try {
    const apiUser = await getSession();
    clearSession();
    if (!apiUser) {
      showLogin();
    } else {
      state.themePreference = readThemePreference();
      await establishApiSession(apiUser);
    }
  } catch (error) {
    console.error("Falha ao iniciar a escala.", error);
    showLoadFailure(error);
  } finally {
    window.clearTimeout(skeletonTimer);
  }

  if ("serviceWorker" in navigator && window.isSecureContext) {
    navigator.serviceWorker.register("./sw.js").catch(error => {
      console.error("Não foi possível ativar o modo offline.", error);
      showToast(text("errors.unsupported"), "error");
    });
  }
}

state.themePreference = readThemePreference();
applyMetadata();
applyTheme();
root.addEventListener("click", handleClick);
root.addEventListener("keydown", handleKeydown);
root.addEventListener("input", handleInput);
root.addEventListener("change", handleChange);
root.addEventListener("submit", handleSubmit);
root.addEventListener("change", event => {
  if (event.target.id === "import-file") handleImport(event);
});
window.addEventListener("beforeunload", () => { state.generatedCodes = []; });
window.addEventListener("afterprint", () => document.body.classList.remove("printing-codes"));
root.addEventListener("submit", event => {
  if (event.target.id === "dialog-form") event.preventDefault();
});
const colorScheme = matchMedia("(prefers-color-scheme: dark)");
const updateAutomaticTheme = () => {
  if (state.themePreference === "auto") {
    applyTheme();
    updateThemeButton();
  }
};
if (colorScheme.addEventListener) colorScheme.addEventListener("change", updateAutomaticTheme);
else colorScheme.addListener(updateAutomaticTheme);

initialize();
