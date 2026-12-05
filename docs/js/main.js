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
  codeAlreadyExists,
  createPinLockoutStore,
  findPersonByUsername,
  generateUniqueCode,
  hashCode,
  isWeakPin,
  loginNameForPersonnel,
  randomPinSalt,
  verifyPersonPin,
} from "./auth.js";
import {
  comparePersonnel,
  createRecognitionSalt,
  createRosterSnapshot,
  hashRecognitionName,
  isRosterDuplicate,
  normalizeFullName,
  restoreRosterSnapshot as parseRosterSnapshot,
  rosterChangeSummary,
  updatePersonnelStatus,
} from "./personnel.js";

const root = document.querySelector("#app");
const THEME_KEY = "escala_tema";
const BACKUP_PENDING_KEY = "escala_backup_pendente";
const DEVICE_SESSION_KEY = "escala_dispositivo_login_v2";
const ROSTER_SNAPSHOT_KEY = "escala_efetivo_snapshot";
const today = isoToday();
const lockoutStore = createPinLockoutStore();
let activeViewTransition = null;
const state = {
  data: null,
  user: null,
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
  loginPersonId: null,
  loginName: "",
  loginError: "",
  pinEntry: "",
  pinError: "",
  lockoutSeconds: lockoutStore.secondsRemaining(),
  setupRequired: false,
  setupConfirming: false,
  setupCode: "",
  setupError: "",
  rememberConnected: false,
  personnelFilters: {},
  personnelSort: { key: "guerra", direction: 1 },
  personnelReview: null,
  reviewTab: "revisar",
  pdfProgress: null,
  pdfLoadingTask: null,
  pdfCancelled: false,
  generatedCodes: [],
  printCodesActive: false,
  personnelUndoSnapshotState: "",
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

function readDeviceSession() {
  try {
    const saved = JSON.parse(localStorage.getItem(DEVICE_SESSION_KEY) || "null");
    if (!saved || !Number.isSafeInteger(saved.id) || !Number.isFinite(saved.expiresAt) ||
      saved.expiresAt <= Date.now() || Object.keys(saved).some(key => !["id", "expiresAt"].includes(key))) {
      localStorage.removeItem(DEVICE_SESSION_KEY);
      return null;
    }
    return saved;
  } catch (error) {
    console.error("Não foi possível ler a sessão deste aparelho.", error);
    return null;
  }
}

function safeSessionUserId() {
  return readDeviceSession()?.id ?? state.user?.id ?? null;
}

function setSessionUser(person, remember) {
  clearSession();
  if (!remember) return;
  try {
    localStorage.setItem(DEVICE_SESSION_KEY, JSON.stringify({
      id: person.id,
      expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
    }));
  } catch (error) {
    console.error("Não foi possível manter a sessão neste aparelho.", error);
    showToast(text("errors.storageSession"), "error");
  }
}

function clearSession() {
  try {
    localStorage.removeItem(DEVICE_SESSION_KEY);
  } catch (error) {
    console.error("Não foi possível encerrar a sessão local.", error);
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

function showLogin(error = "") {
  state.usernameEntry = "";
  state.loginPersonId = null;
  state.loginName = "";
  state.loginError = error;
  state.pinEntry = "";
  state.pinError = "";
  state.setupRequired = false;
  state.setupConfirming = false;
  state.setupCode = "";
  state.setupError = "";
  setRenderedMarkup(root, renderLogin(state));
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
    }, { once: true });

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

function persist(nextData) {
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
    state.data = saveRepository(nextData);
    state.user = state.user
      ? state.data.militares.find(person => person.id === state.user.id) || null
      : null;
    try {
      localStorage.setItem(BACKUP_PENDING_KEY, "true");
    } catch (error) {
      console.error("Não foi possível guardar o lembrete de backup.", error);
    }
    return true;
  } catch (error) {
    console.error("A alteração não foi salva.", error);
    showToast(text("errors.save"), "error");
    return false;
  }
}

function updateData(change) {
  const draft = JSON.parse(JSON.stringify(state.data));
  change(draft);
  return persist(draft);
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
      ${[["militar", "military"], ["operador", "operator"], ["admin", "admin"]].map(([value, key]) => `<option value="${value}"${(person?.papel || "militar") === value ? " selected" : ""}>${text(`roles.${key}`)}</option>`).join("")}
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
  if (updateData(data => {
    if (current) {
      const index = data.militares.findIndex(person => person.id === current.id);
      data.militares[index] = newPerson;
    } else {
      data.militares.push(newPerson);
    }
    addPersonnelHistory(data, newPerson, text(current ? "personnel.actionEdited" : "personnel.actionAdded"));
  })) {
    showToast(text(current ? "personnel.actionEdited" : "personnel.actionAdded"));
    paint();
  }
  fullName = "";
}

async function generatePersonnelCode(personId, replace = false) {
  if (!isAdmin(state.user) || state.readOnly) return;
  const person = state.data.militares.find(item => String(item.id) === String(personId));
  if (!person || person.estado !== "ativo") return;
  if (person.codigo_hash && !replace) return;
  if (person.codigo_hash) {
    const response = await showDialog({
      title: text("personnel.regenerateCode"),
      message: text("personnel.confirmReplaceCode"),
      acceptLabel: text("personnel.regenerateCode"),
    });
    if (!response.accepted) return;
  }
  try {
    const generated = await generateUniqueCode(state.data.militares, person.id);
    if (!updateData(data => {
      const target = data.militares.find(item => item.id === person.id);
      target.codigo_salt = generated.salt;
      target.codigo_hash = generated.hash;
    })) return;
    state.generatedCodes = [{ id: person.id, posto: displayRank(person), guerra: person.guerra, code: generated.code }];
    paint({ afterUpdate: () => showToast(text("personnel.codeGenerated")) });
  } catch (error) {
    console.error("Não foi possível gerar um código único.", error);
    showToast(text(error.message === "crypto-unavailable" ? "login.unsupportedCrypto" : "personnel.codeGenerationError"), "error");
  }
}

async function generateMissingPersonnelCodes() {
  if (!isAdmin(state.user) || state.readOnly) return;
  const missing = state.data.militares.filter(person => person.estado === "ativo" && !person.codigo_hash);
  if (!missing.length) {
    showToast(text("personnel.noMissingCodes"));
    return;
  }
  try {
    const draft = JSON.parse(JSON.stringify(state.data));
    const generated = [];
    for (const person of missing) {
      const code = await generateUniqueCode(draft.militares);
      const target = draft.militares.find(item => item.id === person.id);
      target.codigo_salt = code.salt;
      target.codigo_hash = code.hash;
      generated.push({ id: person.id, posto: displayRank(person), guerra: person.guerra, code: code.code });
    }
    if (persist(draft)) {
      state.generatedCodes = generated;
      paint({ afterUpdate: () => showToast(text("personnel.codeGenerated")) });
    }
  } catch (error) {
    console.error("Não foi possível gerar os códigos faltantes.", error);
    showToast(text(error.message === "crypto-unavailable" ? "login.unsupportedCrypto" : "personnel.codeGenerationError"), "error");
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

function startLockoutCountdown() {
  if (state.lockoutTimer) window.clearInterval(state.lockoutTimer);
  if (!state.lockoutSeconds) return;
  state.lockoutTimer = window.setInterval(() => {
    state.lockoutSeconds = lockoutStore.secondsRemaining();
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
  const person = findPersonByUsername(state.data, state.usernameEntry);
  if (!person) {
    state.loginError = text("login.usernameNotAuthorized");
    paint();
    return;
  }
  state.loginPersonId = person.id;
  state.loginName = loginNameForPersonnel(person);
  state.loginError = "";
  state.pinError = "";
  state.pinEntry = "";
  state.setupRequired = !person.codigo_salt || !person.codigo_hash;
  state.setupConfirming = false;
  state.setupCode = "";
  state.setupError = "";
  paint({ afterUpdate: () => root.querySelector("#pin-input")?.focus({ preventScroll: true }) });
}

async function finishPinSetup(personId, code) {
  const person = state.data.militares.find(item => String(item.id) === String(personId) && item.estado === "ativo");
  if (!person) {
    showLogin(text("login.usernameNotAuthorized"));
    return;
  }
  if (isWeakPin(code)) {
    state.setupError = text("login.weakCode");
    state.setupCode = "";
    state.setupConfirming = false;
    state.pinEntry = "";
    paint();
    return;
  }
  try {
    if (await codeAlreadyExists(state.data.militares, code, person.id)) {
      state.setupError = text("login.duplicateCode");
      state.setupCode = "";
      state.setupConfirming = false;
      state.pinEntry = "";
      paint();
      return;
    }
    const salt = randomPinSalt();
    const hash = await hashCode(salt, code);
    if (!updateData(data => {
      const target = data.militares.find(item => String(item.id) === String(personId) && item.estado === "ativo");
      if (!target || target.codigo_salt || target.codigo_hash) return;
      target.codigo_salt = salt;
      target.codigo_hash = hash;
    })) return;
    state.user = state.data.militares.find(item => String(item.id) === String(personId) && item.estado === "ativo");
    if (!state.user?.codigo_hash) {
      state.setupError = text("login.usernameNotAuthorized");
      paint();
      return;
    }
    state.setupRequired = false;
    state.setupCode = "";
    state.setupConfirming = false;
    state.pinEntry = "";
    state.pinError = "";
    state.usernameEntry = "";
    state.loginName = "";
    state.loginPersonId = null;
    state.route = isAdmin(state.user) ? "counts" : "home";
    setSessionUser(state.user, state.rememberConnected);
    paint({ focusMain: true, afterUpdate: () => showToast(text("login.setupSuccess")) });
  } catch (error) {
    console.error("Não foi possível guardar o PIN inicial.", error);
    state.setupError = text(error.message === "crypto-unavailable" ? "login.unsupportedCrypto" : "errors.save");
    state.pinEntry = "";
    paint();
  }
}

async function handlePinComplete(code) {
  if (!/^\d{4}$/.test(code)) return;
  const person = state.data.militares.find(item =>
    String(item.id) === String(state.loginPersonId) && item.estado === "ativo");
  if (!person) {
    showLogin(text("login.usernameNotAuthorized"));
    return;
  }
  if (state.setupRequired) {
    if (!state.setupConfirming) {
      state.setupCode = code;
      state.setupConfirming = true;
      state.setupError = "";
      state.pinEntry = "";
      paint();
      return;
    }
    if (state.setupCode !== code) {
      state.setupError = text("login.setupMismatch");
      state.setupCode = "";
      state.setupConfirming = false;
      state.pinEntry = "";
      paint();
      return;
    }
    await finishPinSetup(person.id, code);
    return;
  }
  if (lockoutStore.secondsRemaining() > 0) {
    state.lockoutSeconds = lockoutStore.secondsRemaining();
    state.pinEntry = "";
    state.pinError = text("login.blocked", { seconds: state.lockoutSeconds });
    startLockoutCountdown();
    paint();
    return;
  }
  try {
    if (!await verifyPersonPin(person, code)) {
      state.pinEntry = "";
      state.lockoutSeconds = lockoutStore.failure();
      state.pinError = state.lockoutSeconds
        ? text("login.blocked", { seconds: state.lockoutSeconds })
        : text("login.incorrect");
      if (state.lockoutSeconds) startLockoutCountdown();
      navigator.vibrate?.(40);
      paint();
      return;
    }
    lockoutStore.success();
    state.user = person;
    state.pinEntry = "";
    state.pinError = "";
    state.lockoutSeconds = 0;
    state.usernameEntry = "";
    state.loginName = "";
    state.loginPersonId = null;
    setSessionUser(person, state.rememberConnected);
    state.route = "home";
    paint({ focusMain: true });
  } catch (error) {
    console.error("Não foi possível conferir o código.", error);
    state.pinEntry = "";
    state.pinError = text(error.message === "crypto-unavailable" ? "login.unsupportedCrypto" : "errors.unsupported");
    paint();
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
  paint();
}

function submitLaunch(event) {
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
  if (!updateData(data => data.servicos.push(service))) return;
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
  if (updateData(data => { data.servicos = data.servicos.filter(item => String(item.id) !== String(service.id)); })) {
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
  if (updateData(data => { data.servicos = data.servicos.filter(item => String(item.id) !== String(service.id)); })) {
    if (String(state.recentServiceId) === String(service.id)) state.recentServiceId = null;
    paint({
      afterUpdate: () => showToast(text("scales.deleted"), "success", {
        label: text("common.undo"),
        onActivate: () => restoreDeletedService(deletedService),
      }),
    });
  }
}

function restoreDeletedService(service) {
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
  if (updateData(data => data.servicos.push(service))) {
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

function submitSwap(event) {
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
  const saved = updateData(data => {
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
  if (updateData(data => {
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
  if (updateData(data => {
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

function restorePersonnelStatus(id, oldStatus, eventId) {
  if (!isOperator(state.user) || state.readOnly) {
    showToast(text("errors.permission"), "error");
    return;
  }
  if (!state.data.militares.some(person => String(person.id) === String(id))) {
    showToast(text("errors.noUndo"), "error");
    return;
  }
  if (updateData(data => {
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
  if (updateData(data => {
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
  if (updateData(data => {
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
      const name = normalizeFullName(entry.record?.guerra || "");
      if (name) incomingNames.set(name, (incomingNames.get(name) || 0) + 1);
    }
  }
  for (const entry of review[category]) {
    const name = normalizeFullName(entry.record?.guerra || "");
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
    const rank = normalizePersonnelRank(person.posto, person.vinculo);
    const name = String(person.guerra || person.nome_de_guerra || "").trim();
    const key = `${rank.posto}|${name.toLocaleLowerCase("pt-BR")}`;
    finalIdentities.set(key, (finalIdentities.get(key) || 0) + 1);
  }
  for (const record of [...selectedNew, ...selectedChanges].map(entry => entry.record || entry)) {
    const rank = normalizePersonnelRank(record.posto, record.vinculo);
    const name = String(record.guerra || record.nome_de_guerra || "").trim();
    const key = `${rank.posto}|${name.toLocaleLowerCase("pt-BR")}`;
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
    localStorage.setItem(ROSTER_SNAPSHOT_KEY, snapshot);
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
    if (!persist(draft)) {
      localStorage.removeItem(ROSTER_SNAPSHOT_KEY);
      return;
    }
    state.personnelUndoSnapshotState = JSON.stringify(state.data);
    window.clearTimeout(state.rosterSnapshotTimer);
    state.rosterSnapshotTimer = window.setTimeout(() => {
      if (state.personnelUndoSnapshotState !== JSON.stringify(state.data)) return;
      try {
        localStorage.removeItem(ROSTER_SNAPSHOT_KEY);
      } catch (error) {
        console.error("Não foi possível limpar o snapshot expirado.", error);
      }
      state.personnelUndoSnapshotState = "";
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

function restorePersonnelSnapshot() {
  if (!isOperator(state.user) || state.readOnly) return;
  try {
    const snapshot = localStorage.getItem(ROSTER_SNAPSHOT_KEY);
    if (!snapshot || !state.personnelUndoSnapshotState ||
      JSON.stringify(state.data) !== state.personnelUndoSnapshotState) {
      localStorage.removeItem(ROSTER_SNAPSHOT_KEY);
      state.personnelUndoSnapshotState = "";
      throw new Error("snapshot-missing");
    }
    const restored = saveImportedRepository(parseRosterSnapshot(snapshot));
    state.data = restored;
    state.user = restored.militares.find(person => person.id === state.user.id) || null;
    localStorage.removeItem(ROSTER_SNAPSHOT_KEY);
    window.clearTimeout(state.rosterSnapshotTimer);
    state.rosterSnapshotTimer = null;
    state.personnelUndoSnapshotState = "";
    paint({ afterUpdate: () => showToast(text("scales.undoDeleted")) });
  } catch (error) {
    console.error("Não foi possível restaurar o ponto de efetivo.", error);
    showToast(text("errors.noUndo"), "error");
  }
}

async function printGeneratedCodes() {
  if (!isAdmin(state.user) || !state.generatedCodes.length) return;
  state.printCodesActive = true;
  document.body.classList.add("printing-codes");
  paint();
  requestAnimationFrame(() => window.print());
}

function clearGeneratedCodes() {
  state.generatedCodes = [];
  state.printCodesActive = false;
  document.body.classList.remove("printing-codes");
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
  state.setupError = "";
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
    "generate-code": () => generatePersonnelCode(button.dataset.id),
    "regenerate-code": () => generatePersonnelCode(button.dataset.id, true),
    "generate-missing-codes": () => generateMissingPersonnelCodes(),
    "copy-personnel-code": () => copyGeneratedCode(button.dataset.id),
    "close-generated-codes": () => clearGeneratedCodes(),
    "print-codes": () => printGeneratedCodes(),
    "choose-personnel-pdf": () => root.querySelector("#personnel-pdf")?.click(),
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
    state.setupRequired = false;
    state.setupConfirming = false;
    state.setupCode = "";
    state.setupError = "";
    paint({ afterUpdate: () => root.querySelector("#login-name")?.focus({ preventScroll: true }) });
    return;
  }
  if (action === "pin-backspace" || action === "pin-clear") {
    state.pinEntry = action === "pin-clear" ? "" : state.pinEntry.slice(0, -1);
    state.pinError = "";
    state.setupError = "";
    updatePinDots();
    return;
  }
  if (action === "remember-device") {
    state.rememberConnected = button.checked;
    return;
  }
  if (action === "delete-service") closeServiceMenus();
  if (action === "logout") {
    clearSession();
    state.generatedCodes = [];
    state.user = null;
    state.route = "home";
    paint();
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

function handleChange(event) {
  const target = event.target;
  if (target.id === "personnel-pdf") {
    handlePersonnelPdf(event);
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
    if (updateData(data => {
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
    if (updateData(data => {
      const person = data.militares.find(item => item.id === personId);
      if (!person) return;
      person.papel = target.value;
      addPersonnelHistory(data, person, text("personnel.actionEdited"));
    })) paint();
    return;
  }
  if (target.dataset.action === "toggle-driver" || target.dataset.action === "toggle-roster") {
    if (!isAdmin(state.user)) return showToast(text("errors.permission"), "error");
    const personId = Number(target.dataset.id);
    const field = target.dataset.action === "toggle-driver" ? "motorista" : "na_escala";
    if (updateData(data => {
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
  } else if (event.target.id === "launch-form") {
    submitLaunch(event);
  } else if (event.target.id === "swap-form") {
    submitSwap(event);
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
    state.data = saveImportedRepository(imported);
    state.readOnly = false;
    state.remoteData = null;
    state.updateAvailable = false;
    state.user = state.data.militares.find(person => person.id === safeSessionUserId());
    if (!state.user) {
      clearSession();
      showLogin(text("data.importSuccess"));
      return;
    }
    state.route = "home";
    paint({ afterUpdate: () => showToast(text("data.importSuccess")) });
  } catch (error) {
    console.error("Não foi possível importar o backup.", error);
    const message = error.message === "storage" ? text("data.storageError") : text("data.invalidFile");
    const feedback = root.querySelector("#data-error");
    if (feedback) feedback.textContent = message;
    else showToast(message, "error");
  } finally {
    event.target.value = "";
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
    state.data = saveImportedRepository(mergeRemoteData(state.data, state.remoteData));
    state.user = state.data.militares.find(person => person.id === safeSessionUserId()) || null;
    state.remoteData = null;
    state.updateAvailable = false;
    if (!state.user) {
      clearSession();
      showLogin(text("data.importSuccess"));
      return;
    }
    state.route = "home";
    paint({ afterUpdate: () => showToast(text("data.update")) });
  } catch (error) {
    console.error("Não foi possível atualizar os dados remotos.", error);
    showToast(text("data.storageError"), "error");
  }
}

async function handleLoginState(result) {
  state.data = result.data;
  state.readOnly = result.readOnly;
  state.updateAvailable = result.remoteUpdateAvailable;
  state.remoteData = result.remote || null;
  state.themePreference = readThemePreference();
  const savedSession = readDeviceSession();
  state.user = savedSession
    ? state.data.militares.find(person => person.id === savedSession.id && person.estado === "ativo" && person.codigo_hash) || null
    : null;
  if (!state.user && savedSession) clearSession();
  state.lockoutSeconds = lockoutStore.secondsRemaining();
  if (state.user) {
    state.route = "home";
    paint({ afterUpdate: () => {
      if (result.localRecoveryRequired) showToast(text("data.invalidLocal"), "error");
      else if (result.warning) console.warn("A cópia remota não pôde ser consultada; os dados locais foram mantidos.", result.warning);
    } });
  } else {
    showLogin();
    startLockoutCountdown();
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
    const result = await loadRepository();
    await handleLoginState(result);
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
window.addEventListener("afterprint", clearGeneratedCodes);
window.addEventListener("beforeunload", () => { state.generatedCodes = []; });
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
