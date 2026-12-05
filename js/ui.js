import { canDeletePersonnel, countServices, dayDistance, displayRank, getHistory, getScaleColor, isoToday, SERVICE_TYPES, isAdmin, isEligible, isOperator } from "./domain.js";
import { text, TEXT } from "./strings.js";

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

export function formatDate(value, options = { day: "2-digit", month: "2-digit", year: "numeric" }) {
  if (!value) return "—";
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", options).format(new Date(year, month - 1, day));
}

export function formatServiceType(type) {
  return type === "motorista" ? text("common.driver") : text("common.guard");
}

function scaleColorLabel(service) {
  return text(`common.scale${getScaleColor(service.data, service.tipo_dia) === "preta" ? "Black" : "Red"}`);
}

export function personName(data, id) {
  const person = (data.militares || []).find(candidate => String(candidate.id) === String(id));
  return person ? `${escapeHtml(displayRank(person))} ${escapeHtml(person.guerra)}` : text("common.notFound");
}

function insignia(posto, size = "label") {
  const person = typeof posto === "object" ? posto : null;
  const source = person ? person.posto : String(posto || "").trim();
  const rank = source.replace(/\s+(?:EP|EV)\s*$/i, "").trim();
  const vinculo = person?.vinculo || (/\bEV\b/i.test(source) ? "EV" : "EP");
  const count = rank === "3º Sgt" ? 3 : rank === "Cb" ? 2 : rank === "Sd" && vinculo !== "EV" ? 1 : 0;
  if (!count) return "";
  const title = rank === "3º Sgt" ? "3º Sargento" : rank === "Cb" ? "Cabo" : "Soldado EP";
  const paths = count === 3
    ? ["M4 8 12 2 20 8", "M4 15 12 9 20 15", "M4 22 12 16 20 22"]
    : count === 2
      ? ["M4 12 12 4 20 12", "M4 20 12 12 20 20"]
      : ["M4 16 12 8 20 16"];
  return `<svg class="rank-insignia rank-insignia--${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" title="${title}">${paths.map(path => `<path d="${path}"/>`).join("")}</svg>`;
}

function steeringWheelIcon() {
  return '<svg class="service-driver__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M5.6 5.6 10.6 10.6m7.8-5L13.4 10.6M12 14v7"/></svg>';
}

function roleInsignia(definition) {
  if (definition.key === "sgt") return insignia("3º Sgt", "label");
  if (definition.key === "cabo") return insignia("Cb", "label");
  if (definition.key === "motorista") return steeringWheelIcon();
  return "";
}

function personIdentity(data, id, size = "chip") {
  const person = (data.militares || []).find(candidate => String(candidate.id) === String(id));
  if (!person) return text("common.notFound");
  return `<span class="ranked-person">${insignia(person, size)}<span>${escapeHtml(`${displayRank(person)} ${person.guerra}`)}</span></span>`;
}

function pageHeading(eyebrow, title, action = "") {
  const distinctEyebrow = eyebrow && eyebrow.toLocaleLowerCase("pt-BR") !== title.toLocaleLowerCase("pt-BR")
    ? `<p class="page-heading__eyebrow">${escapeHtml(eyebrow)}</p>`
    : "";
  return `<div class="page-heading"><div>${distinctEyebrow}<h1>${escapeHtml(title)}</h1></div>${action}</div>`;
}

function renderNavigation(state) {
  const items = [
    ["home", "nav.home"],
    ["scales", "nav.scales"],
    ...(isOperator(state.user) ? [["launch", "nav.launch"]] : []),
    ["history", "nav.history"],
    ...(isOperator(state.user) ? [["swaps", "nav.swaps"], ["counts", "nav.counts"], ["more", "nav.more"]] : []),
  ];
  const icons = {
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    scales: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    launch: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
    history: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    swaps: '<path d="M4 7h15l-3-3M20 17H5l3 3"/>',
    counts: '<path d="M4 20V11M10 20V5M16 20V9M22 20V3"/>',
    more: '<circle cx="5" cy="5" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="19" cy="5" r="1"/><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="19" r="1"/><circle cx="12" cy="19" r="1"/><circle cx="19" cy="19" r="1"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9a2.5 2.5 0 1 1 4.5 1.5c-1.1 1.1-2.1 1.4-2.1 3M12 17h.01"/>',
  };
  return `<nav class="primary-nav" aria-label="${escapeHtml(text("nav.ariaLabel"))}"><ul class="primary-nav__list">
    ${items.map(([route, label]) => {
      const current = state.route === route || (state.route === "motorists" && route === "scales");
      const desktopOnly = route === "swaps" || route === "counts" ? " desktop-only" : "";
      const mobileHide = route === "swaps" || route === "counts" ? " mobile-hide" : "";
      return `<li class="primary-nav__item${desktopOnly}${mobileHide}"><button class="primary-nav__button" type="button" data-route="${route}"${current ? ' aria-current="page"' : ""}>
        <svg class="primary-nav__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[route]}</svg>
        <span>${escapeHtml(text(label))}</span>${current ? '<span class="primary-nav__indicator" aria-hidden="true"></span>' : ""}</button></li>`;
    }).join("")}
  </ul></nav>`;
}

function renderThemeToggle(state) {
  const themes = ["light", "dark"];
  const targetTheme = themes[(themes.indexOf(state.resolvedTheme) + 1) % themes.length];
  const targetLabel = targetTheme[0].toUpperCase() + targetTheme.slice(1);
  return `<button class="theme-toggle" type="button" data-action="toggle-theme"
    aria-label="${escapeHtml(text(`common.themeTo${targetLabel}`))}" title="${escapeHtml(text(`common.themeTo${targetLabel}`))}">
    <svg class="theme-toggle__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle class="theme-toggle__sun" cx="12" cy="12" r="4"/><path class="theme-toggle__sun" d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>
      <path class="theme-toggle__moon" d="M20.2 15.2A8.5 8.5 0 0 1 8.8 3.8 8.5 8.5 0 1 0 20.2 15.2Z"/>
    </svg><span class="theme-toggle__label">${escapeHtml(text(`common.theme${targetLabel}`))}</span>
  </button>`;
}

function serviceDefinition(type, functionKey) {
  return SERVICE_TYPES[type]?.find(item => item.key === functionKey) ||
    (type === "guarda" && functionKey === "motorista" ? SERVICE_TYPES.motorista[0] : null);
}

function renderShell(state, content) {
  const userName = state.user ? `${state.user.posto} ${state.user.guerra}` : "";
  const mastheadTools = state.user
    ? `<div class="masthead__tools"><span class="masthead__user" title="${escapeHtml(userName)}">${insignia(state.user, "chip")}<span>${escapeHtml(userName)}</span></span>
        ${renderThemeToggle(state)}<button class="button--quiet" type="button" data-action="change-pin">${escapeHtml(text("password.change"))}</button><button class="button--quiet" type="button" data-action="logout">${escapeHtml(text("nav.logout"))}</button></div>`
    : "";
  return `<a class="skip-link" href="#main-content">${escapeHtml(text("common.skipContent"))}</a>
    <header class="site-header"><div class="masthead">
      <a class="brand" href="#home" data-route="home">
        <span class="brand__mark" aria-hidden="true">E</span><span class="brand__title"><span class="brand__title-full">${escapeHtml(TEXT.app.name)}</span><span class="brand__title-short">${escapeHtml(text("app.shortName"))}</span></span>
      </a>${mastheadTools}
    </div></header>
    ${state.user ? renderNavigation(state) : ""}
    ${state.updateAvailable ? `<div class="notice" role="status">${escapeHtml(text("data.latest"))} <button class="button--quiet" type="button" data-action="apply-update">${escapeHtml(text("data.update"))}</button></div>` : ""}
    <main class="page-shell" id="main-content" tabindex="-1">${content}</main>
    <div class="toast-region" id="toast-region" aria-live="polite" aria-atomic="false"></div>
    <dialog class="dialog" id="app-dialog" aria-labelledby="dialog-title">
      <form method="dialog" id="dialog-form">
        <h2 id="dialog-title"></h2><div id="dialog-content"></div>
        <div class="dialog__actions" id="dialog-actions"></div>
      </form>
    </dialog>`;
}

export function renderLogin(state = {}) {
  const activeTheme = typeof document === "undefined" ? "light" : document.documentElement.dataset.theme || "light";
  const hasAccount = state.loginPersonId !== null && state.loginPersonId !== undefined;
  const code = state.pinEntry || "";
  const locked = hasAccount && Number(state.lockoutSeconds) > 0;
  const error = !hasAccount ? state.loginError || "" : locked
    ? text("login.blocked", { seconds: state.lockoutSeconds })
    : state.pinError || "";
  const prompt = text("login.prompt");
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];
  const loginStep = !hasAccount
    ? `<form class="login-name-form" id="login-form" novalidate>
        <label class="field" for="login-name"><span>${escapeHtml(text("login.usernameLabel"))}</span>
          <input id="login-name" name="username" type="text" list="login-candidates" autocomplete="off" spellcheck="false"
            maxlength="80" placeholder="${escapeHtml(text("login.usernamePlaceholder"))}" value="${escapeHtml(state.usernameEntry || "")}"
            aria-describedby="login-name-help"${state.loginListStatus !== "ready" ? " disabled" : ""}></label>
        <datalist id="login-candidates">${(state.loginCandidates || []).map(candidate => `<option value="${escapeHtml(candidate.name)}"></option>`).join("")}</datalist>
        <p class="login-name-help" id="login-name-help">${escapeHtml(text("login.usernameHelp"))}</p>
        ${state.loginListStatus === "loading" ? `<p role="status">${escapeHtml(text("login.listLoading"))}</p>` : ""}
        ${state.loginListStatus === "empty" ? `<p role="status">${escapeHtml(text("login.listEmpty"))}</p>` : ""}
        ${state.loginListStatus === "error" ? `<p role="alert">${escapeHtml(text("login.listError"))}</p><button class="button--secondary" type="button" data-action="retry-login-list">${escapeHtml(text("login.listRetry"))}</button>` : ""}
        <button class="button--primary" type="submit"${state.loginListStatus !== "ready" ? " disabled" : ""}>${escapeHtml(text("login.continue"))}</button>
        <p class="feedback login-name-feedback" role="${error ? "alert" : "status"}" aria-live="polite">${escapeHtml(error)}</p>
        <p class="text-small">${escapeHtml(text("login.disclaimer"))}</p>
      </form>`
    : `<div class="login-account">
        <div><span class="text-small">${escapeHtml(text("login.usernameLabel"))}</span><strong>${escapeHtml(state.loginName || "")}</strong></div>
        <button class="button--quiet" type="button" data-action="change-login">${escapeHtml(text("login.changeLogin"))}</button>
      </div>
      <form class="login-password-form" id="password-login-form">
        <label class="field" for="login-password"><span>${escapeHtml(text("login.passwordLabel"))}</span>
          <input id="login-password" name="password" type="password" autocomplete="current-password" maxlength="128" required${locked ? " disabled" : ""}></label>
        <button class="button--primary" type="submit"${locked ? " disabled" : ""}>${escapeHtml(text("login.passwordSubmit"))}</button>
      </form>
      <p class="pin-panel__prompt">${escapeHtml(text("login.passwordAlternative"))}</p>
      <label class="pin-dots${error ? " is-error" : ""}" for="pin-input" aria-hidden="true">
        ${Array.from({ length: 4 }, (_, index) => `<span class="pin-dot${index < code.length ? " is-filled" : ""}" aria-hidden="true"></span>`).join("")}
      </label>
      <input class="pin-input sr-only" id="pin-input" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="one-time-code"
        aria-label="${escapeHtml(prompt)}" value="${escapeHtml(code)}"${locked ? " disabled" : ""}>
      <div class="numeric-keypad" role="group" aria-label="Teclado numérico">
        ${keys.map(digit => `<button class="numeric-keypad__key" type="button" data-action="pin-digit" data-digit="${digit}" aria-label="${escapeHtml(text("login.keypadDigit", { digit }))}"${locked ? " disabled" : ""}>${digit}</button>`).join("")}
        <button class="numeric-keypad__key numeric-keypad__utility" type="button" data-action="pin-clear" aria-label="${escapeHtml(text("login.keypadClear"))}"${locked ? " disabled" : ""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/></svg><span>Limpar</span></button>
        <button class="numeric-keypad__key" type="button" data-action="pin-digit" data-digit="0" aria-label="${escapeHtml(text("login.keypadDigit", { digit: 0 }))}"${locked ? " disabled" : ""}>0</button>
        <button class="numeric-keypad__key numeric-keypad__utility" type="button" data-action="pin-backspace" aria-label="${escapeHtml(text("login.keypadDelete"))}"${locked ? " disabled" : ""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5H20a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-7-7z"/><path d="m12 9 6 6m0-6-6 6"/></svg><span>Apagar</span></button>
      </div><p class="text-small">${escapeHtml(text("login.sessionInfo"))}</p>
      <p class="feedback pin-panel__feedback" role="status" aria-live="polite">${escapeHtml(error)}</p>
      <p class="text-small">${escapeHtml(text("login.disclaimer"))}</p>`;
  return `<header class="site-header"><div class="masthead"><a class="brand" href="#">
      <span class="brand__mark" aria-hidden="true">E</span><span class="brand__title">${escapeHtml(TEXT.app.name)}</span>
    </a>${renderThemeToggle({ resolvedTheme: activeTheme })}</div></header>
    <main class="page-shell page-shell--auth" id="main-content"><section class="panel auth-panel pin-panel" aria-labelledby="login-title">
      <div class="panel__header"><h1 id="login-title">${escapeHtml(text("login.title"))}</h1></div>
      <div class="panel__body">${loginStep}</div></section></main>`;
}

function serviceRows(service, data, compact = false, highlightPersonId = null, options = {}) {
  const definitions = [...(SERVICE_TYPES[service.tipo] || [])];
  if (service.tipo === "guarda" && (service.itens || []).some(item => item.funcao === "motorista")) {
    definitions.push(SERVICE_TYPES.motorista[0]);
  }
  return definitions.filter(definition => !options.excludeDriver || definition.key !== "motorista").map(definition => {
    const assigned = (service.itens || []).filter(item => item.funcao === definition.key);
    const people = assigned.map(item => data.militares.find(person => person.id === item.militar_id)).filter(Boolean);
    const names = people.length
      ? `<ul class="service-person-list">${people.map(person => `<li class="service-person${String(person.id) === String(highlightPersonId) ? " is-highlighted" : ""}">
          ${insignia(person, "chip")}<span class="service-person__rank">${escapeHtml(displayRank(person))}</span><strong class="service-person__name" title="${escapeHtml(person.guerra)}">${escapeHtml(person.guerra)}</strong>
        </li>`).join("")}</ul>`
      : "—";
    const label = text(definition.label);
    return compact
      ? `<li class="list-stack__item"><span class="list-stack__label service-role-label">${roleInsignia(definition)}<span>${escapeHtml(label)}</span></span><div class="list-stack__value">${names}</div></li>`
      : `<div class="service-board__row"><div class="service-board__role">${roleInsignia(definition)}<span>${escapeHtml(label)}</span></div><div class="service-board__names">${names}</div></div>`;
  }).join("");
}

function driverLine(service, data, highlightPersonId) {
  const item = (service.itens || []).find(current => current.funcao === "motorista");
  if (!item) return "";
  const person = data.militares.find(candidate => candidate.id === item.militar_id);
  if (!person) return "";
  return `<div class="service-driver${String(person.id) === String(highlightPersonId) ? " is-highlighted" : ""}">
    <span class="service-driver__label">${steeringWheelIcon()}${escapeHtml(text("common.driver"))}</span>
    <span class="service-driver__person">${insignia(person, "chip")}<span class="service-person__rank">${escapeHtml(displayRank(person))}</span><strong title="${escapeHtml(person.guerra)}">${escapeHtml(person.guerra)}</strong></span>
  </div>`;
}

function emptyStateContent(message, guidance = "") {
  return `<svg class="empty-state__symbol" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" aria-hidden="true">
      <path d="M8 8h32v32H8zM14 15h20M14 22h20M14 29h12"/>
      <path d="M4 4v5m0-5h5m35 0h-5m5 0v5M4 44v-5m0 5h5m35 0h-5m5 0v-5"/>
    </svg><div class="empty-state__content"><p><strong>${escapeHtml(message)}</strong></p>${guidance ? `<p>${escapeHtml(guidance)}</p>` : ""}</div>`;
}

function emptyState(message, guidance = "") {
  return `<div class="empty-state">${emptyStateContent(message, guidance)}</div>`;
}

function renderBoard(service, data, highlightPersonId = null) {
  const title = service.tipo === "motorista" ? text("home.typeDriver") : text("home.typeGuard");
  const [year, month, day] = service.data.split("-").map(Number);
  const monthLabel = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric" })
    .format(new Date(year, month - 1, day)).replace(".", "");
  const fullDate = formatDate(service.data, { day: "numeric", month: "long", year: "numeric" });
  const count = (service.itens || []).filter(item => item.funcao !== "motorista").length;
  return `<section class="service-board" aria-label="${escapeHtml(title)}">
    <div class="service-board__masthead service-board__masthead--today">
      <time class="service-board__date-block" datetime="${escapeHtml(service.data)}" aria-label="${escapeHtml(fullDate)}">
        <strong class="service-board__date-day">${escapeHtml(String(day).padStart(2, "0"))}</strong>
        <span class="service-board__date-month">${escapeHtml(monthLabel)}</span>
      </time>
      <div class="service-board__identification"><p class="service-board__eyebrow">${escapeHtml(text("home.eyebrow"))}</p>
        <div class="service-board__title-row"><h2>${escapeHtml(title)}</h2><span class="tag">${escapeHtml(scaleColorLabel(service))}</span></div>
        <span class="service-board__count numeric">${count} ${count === 1 ? "militar" : "militares"}</span>
      </div>
    </div><div class="service-board__rows">${serviceRows(service, data, false, highlightPersonId, { excludeDriver: true })}</div>
    ${driverLine(service, data, highlightPersonId)}
  </section>`;
}

function nextDutyCard(state, history, today) {
  const next = history.next;
  if (!next) {
    const message = state.user.na_escala ? text("home.noNext") : text("history.outside");
    return `<aside class="next-duty card-surface" aria-labelledby="next-duty-heading">
      <p class="next-duty__eyebrow">${escapeHtml(text("home.yourNext"))}</p><h2 id="next-duty-heading">${escapeHtml(message)}</h2>
      <p class="next-duty__help">${escapeHtml(text("home.nextHelp"))}</p></aside>`;
  }
  const item = (next.itens || []).find(current => String(current.militar_id) === String(state.user.id));
  const definition = SERVICE_TYPES[next.tipo]?.find(candidate => candidate.key === item?.funcao);
  const label = definition ? text(definition.label) : text("common.unavailable");
  const days = dayDistance(today, next.data);
  const dayLabel = new Intl.DateTimeFormat("pt-BR", { weekday: "long" })
    .format(new Date(`${next.data}T12:00:00`));
  const person = state.data.militares.find(candidate => String(candidate.id) === String(state.user.id));
  const countdown = days === 0 ? text("home.nextToday") : days === 1 ? text("home.nextOneDay") : text("home.nextInDays", { days });
  return `<aside class="next-duty card-surface" data-cascade="1" aria-labelledby="next-duty-heading">
    <p class="next-duty__eyebrow">${escapeHtml(text("home.yourNext"))}</p>
    <h2 id="next-duty-heading"><time datetime="${escapeHtml(next.data)}">${escapeHtml(formatDate(next.data, { day: "numeric", month: "short" }).replace(".", ""))}</time></h2>
    <p class="next-duty__weekday">${escapeHtml(dayLabel)}</p>
    <div class="next-duty__function">${insignia(person, "feature")}<span>${escapeHtml(label)}</span></div>
    <span class="next-duty__countdown">${escapeHtml(countdown)}</span>
  </aside>`;
}

function renderHome(state) {
  const today = isoToday();
  const todayServices = state.data.servicos.filter(service => service.data === today)
    .sort((a, b) => a.tipo.localeCompare(b.tipo));
  const history = getHistory(state.data, state.user.id, today);
  const assignedToday = todayServices.some(service =>
    (service.itens || []).some(item => String(item.militar_id) === String(state.user.id)));
  const board = todayServices.length
    ? todayServices.map((service, index) => `<div data-cascade="${index}">${renderBoard(service, state.data, state.highlightPersonId)}</div>`).join("")
    : emptyState(text("home.noToday"), text("home.emptyHelp"));
  const nextCard = nextDutyCard(state, history, today);
  const todayHeading = `<section class="home-today" data-cascade="0">
    ${assignedToday ? `<p class="today-duty" role="status">${escapeHtml(text("home.todayDuty"))}</p>` : ""}
    <h2 class="section-rule">${escapeHtml(text("home.rosterToday"))}</h2><div class="stack-gap">${board}</div>
    ${state.user.papel === "militar" ? `<p><button class="button--quiet" type="button" data-route="help">${escapeHtml(text("nav.help"))}</button></p>` : ""}
  </section>`;
  const layout = state.user.papel === "militar"
    ? `${nextCard}${todayHeading}`
    : `${todayHeading}${nextCard}`;
  return `${pageHeading(text("home.eyebrow"), text("home.title"))}<div class="home-layout${state.user.papel === "militar" ? " home-layout--simple" : ""}">${layout}</div>`;
}

function renderScales(state) {
  const month = isoToday().slice(0, 7);
  const services = state.data.servicos.filter(service =>
    isOperator(state.user) || service.data.startsWith(month)).sort((a, b) => b.data.localeCompare(a.data));
  const content = services.length ? services.map((service, index) => {
    const swaps = state.data.trocas.some(swap => String(swap.servico_id) === String(service.id));
    const day = scaleColorLabel(service);
    const actions = isOperator(state.user) && !state.readOnly
      ? swaps
        ? `<p class="text-small">${escapeHtml(text("scales.hasSwaps"))}</p>`
        : `<div class="service-actions">
            <button class="button--quiet service-actions__trigger" type="button" aria-label="${escapeHtml(text("scales.actions"))}" aria-haspopup="true" aria-expanded="false" aria-controls="service-actions-${service.id}" data-action="toggle-service-menu">⋯</button>
            <div class="service-actions__menu" id="service-actions-${service.id}" hidden>
              <button class="button--danger" type="button" data-action="delete-service" data-id="${service.id}">${escapeHtml(text("scales.delete"))}</button>
            </div>
          </div>`
      : "";
    return `<section class="panel schedule-entry" data-cascade="${Math.min(index, 12)}"><div class="panel__header"><div><h2>${escapeHtml(formatDate(service.data))}</h2><span class="tag">${escapeHtml(day)}</span></div>
      ${actions}
      </div><ul class="list-stack panel__body">${serviceRows(service, state.data, true, state.highlightPersonId)}</ul></section>`;
  }).join("") : emptyState(text(isOperator(state.user) ? "scales.noServices" : "scales.noMonthServices"), text("scales.noServicesHelp"));
  return `${pageHeading(text("nav.scales"), text("scales.title"), isOperator(state.user) ? `<button class="button--primary" type="button" data-route="launch">${escapeHtml(text("nav.launch"))}</button>` : "")}
    <div class="section-rule"><h2>${escapeHtml(text(isOperator(state.user) ? "scales.upcoming" : "scales.month"))}</h2></div><div class="stack-gap">${content}</div>`;
}

function optionsFor(data, type, definition, selected = "", counts = countServices(data, type)) {
  const people = data.militares.filter(person => person.estado !== "desligado" &&
    person.situacao === "apto" && person.na_escala === true &&
    isEligible(person, type) &&
    definition.eligible(person))
    .sort((a, b) => (counts.get(a.id)?.total || 0) - (counts.get(b.id)?.total || 0) || a.guerra.localeCompare(b.guerra, "pt-BR"));
  return `<option value="">${escapeHtml(text("common.select"))}</option>${people.map(person =>
    `<option value="${person.id}"${String(person.id) === String(selected) ? " selected" : ""}>${escapeHtml(`${displayRank(person)} ${person.guerra}`)} (${counts.get(person.id)?.total || 0})</option>`).join("")}`;
}

function renderLaunch(state) {
  const draft = state.launchDraft;
  const type = draft.tipo === "motorista" ? "motorista" : "guarda";
  const definitions = SERVICE_TYPES[type];
  const counts = countServices(state.data, type);
  const fields = definitions.map(definition => `<section class="form-section"><h2 class="form-section__title"><span class="service-role-label">${roleInsignia(definition)}<span>${escapeHtml(text(definition.label))}</span></span></h2>
    <div class="field-grid">${Array.from({ length: definition.quantity }, (_, index) => {
      const key = `${definition.key}-${index}`;
      const selected = draft.assignments[key] || "";
      const label = definition.quantity > 1 ? `${text(definition.label)} ${index + 1}` : text(definition.label);
      return `<div class="field"><label for="assign-${key}">${escapeHtml(label)}</label><select id="assign-${key}" name="${escapeHtml(key)}" data-function="${definition.key}" required>${optionsFor(state.data, type, definition, selected, counts)}</select></div>`;
    }).join("")}</div></section>`).join("");
  return `${pageHeading(text("nav.launch"), text("launch.title"))}
    <form class="panel" id="launch-form" novalidate><div class="panel__body">
      <div class="field-grid">
        <div class="field"><label for="launch-type">${escapeHtml(text("launch.type"))}</label><select id="launch-type" name="tipo">
          <option value="guarda"${type === "guarda" ? " selected" : ""}>${escapeHtml(text("home.typeGuard"))}</option>
          <option value="motorista"${type === "motorista" ? " selected" : ""}>${escapeHtml(text("home.typeDriver"))}</option>
        </select></div>
        <div class="field"><label for="launch-day">${escapeHtml(text("common.dayType"))}</label><select id="launch-day" name="tipo_dia">
          <option value="normal"${draft.tipo_dia === "normal" ? " selected" : ""}>${escapeHtml(text("common.normalDay"))}</option>
          <option value="fim_de_semana"${draft.tipo_dia === "fim_de_semana" ? " selected" : ""}>${escapeHtml(text("common.weekend"))}</option>
          <option value="feriado"${draft.tipo_dia === "feriado" ? " selected" : ""}>${escapeHtml(text("common.holiday"))}</option>
        </select></div>
        <div class="field"><label for="launch-date">${escapeHtml(text("common.date"))}</label><input id="launch-date" name="data" type="date" value="${escapeHtml(draft.data)}" required></div>
      </div>
      <p class="text-small">${escapeHtml(text("launch.composition"))}</p>
      <p class="text-small">${escapeHtml(text("launch.suggestionHelp"))} ${escapeHtml(text("launch.intervalNote"))}</p>
      ${state.readOnly ? "" : fields}
      <p class="feedback" id="launch-error" aria-live="polite">${escapeHtml(state.launchError || "")}</p>
      ${state.readOnly ? "" : `<div class="button-row"><button class="button--secondary" type="button" data-action="suggest">${escapeHtml(text("launch.suggestion"))}</button>
        <button class="button--primary" type="submit">${escapeHtml(text("launch.submit"))}</button></div>`}
    </div></form>`;
}

function renderSaved(state) {
  const service = state.data.servicos.find(item => String(item.id) === String(state.recentServiceId));
  if (!service) return renderHome(state);
  return `${pageHeading(text("nav.launch"), text("launch.title"))}
    <div class="notice" role="status"><p>${escapeHtml(text("launch.saved"))}</p><p>${escapeHtml(formatDate(service.data))} · ${escapeHtml(formatServiceType(service.tipo))}</p>
      <div class="button-row"><button class="button--secondary" type="button" data-route="scales">${escapeHtml(text("home.goToSchedule"))}</button>
      <button class="button--secondary" type="button" data-action="undo-service" data-id="${service.id}">${escapeHtml(text("home.undoSaved"))}</button>
      <button class="button--primary" type="button" data-action="export-backup">${escapeHtml(text("data.export"))}</button></div></div>
    <section class="service-board service-board--new"><div class="service-board__masthead"><h2>${escapeHtml(formatDate(service.data))}</h2><span class="service-board__stamp">${escapeHtml(formatServiceType(service.tipo))}</span></div>
      <div class="service-board__rows">${serviceRows(service, state.data, false, state.highlightPersonId)}</div></section>`;
}

function renderSwaps(state) {
  const canEdit = isOperator(state.user) && !state.readOnly;
  const draft = state.swapDraft;
  const selectedService = state.data.servicos.find(service => String(service.id) === String(draft.servicoId));
  const selectedIndex = draft.itemIndex === "" ? -1 : Number(draft.itemIndex);
  const leavingItem = selectedService?.itens?.[selectedIndex];
  const definition = leavingItem && serviceDefinition(selectedService.tipo, leavingItem.funcao);
  const candidateList = selectedService && leavingItem && definition
    ? state.data.militares.filter(person => person.estado !== "desligado" &&
      person.situacao === "apto" && person.na_escala === true &&
      isEligible(person, definition.key === "motorista" ? "motorista" : selectedService.tipo) &&
      definition.eligible(person) && person.id !== leavingItem.militar_id &&
      !state.data.servicos.some(service => String(service.id) !== String(selectedService.id) &&
        (service.itens || []).some(item => String(item.militar_id) === String(person.id)) &&
        dayDistance(selectedService.data, service.data) < 3) &&
      !selectedService.itens.some((item, index) => index !== selectedIndex && item.militar_id === person.id))
    : [];
  const form = canEdit ? `<section class="panel"><div class="panel__header"><h2>${escapeHtml(text("swaps.register"))}</h2></div>
    ${state.data.servicos.length ? "" : `<p class="panel__body empty-state">${escapeHtml(text("swaps.noServices"))}</p>`}
    <form class="panel__body" id="swap-form" novalidate>
    <div class="field-grid">
      <div class="field"><label for="swap-service">${escapeHtml(text("swaps.service"))}</label><select id="swap-service" name="servico_id">
        <option value="">${escapeHtml(text("common.select"))}</option>${[...state.data.servicos].sort((a, b) => b.data.localeCompare(a.data)).map(service =>
          `<option value="${service.id}"${String(service.id) === String(draft.servicoId) ? " selected" : ""}>${escapeHtml(formatDate(service.data))} — ${escapeHtml(formatServiceType(service.tipo))}</option>`).join("")}</select></div>
      <div class="field"><label for="swap-leaving">${escapeHtml(text("swaps.leaving"))}</label><select id="swap-leaving" name="item_index" ${selectedService ? "" : "disabled"}>
        <option value="">${escapeHtml(text("common.select"))}</option>${(selectedService?.itens || []).map((item, index) => {
          const role = serviceDefinition(selectedService.tipo, item.funcao);
          const label = role ? text(role.label) : item.funcao;
          return `<option value="${index}"${index === selectedIndex ? " selected" : ""}>${escapeHtml(label)} — ${personName(state.data, item.militar_id)}</option>`;
        }).join("")}</select>${definition ? `<span class="service-role-label swap-role-label">${roleInsignia(definition)}<span>${escapeHtml(text(definition.label))}</span></span>` : ""}</div>
      <div class="field"><label for="swap-entering">${escapeHtml(text("swaps.entering"))}</label><select id="swap-entering" name="militar_entrou" ${leavingItem ? "" : "disabled"}>
        <option value="">${escapeHtml(text("common.select"))}</option>${candidateList.map(person =>
          `<option value="${person.id}"${String(person.id) === String(draft.militarEntrou) ? " selected" : ""}>${escapeHtml(`${displayRank(person)} ${person.guerra}`)}</option>`).join("")}</select>
        ${selectedService && leavingItem && !candidateList.length ? `<small>${escapeHtml(text("swaps.noCandidates"))}</small>` : ""}</div>
      <div class="field"><label for="swap-reason">${escapeHtml(text("swaps.reason"))}</label><input id="swap-reason" name="motivo" maxlength="180" value="${escapeHtml(draft.motivo || "")}"></div>
    </div><p class="feedback" id="swap-error" aria-live="polite"></p><button class="button--primary" type="submit">${escapeHtml(text("swaps.submit"))}</button></form></section>` : "";
  const swaps = state.data.trocas.map((swap, index) => ({ swap, index }))
    .sort((a, b) => String(b.swap.data_hora || "").localeCompare(String(a.swap.data_hora || "")) || b.index - a.index)
    .map(entry => entry.swap);
  const list = swaps.length ? swaps.map(swap => {
    const service = state.data.servicos.find(item => String(item.id) === String(swap.servico_id));
    const registered = swap.data_hora ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(swap.data_hora)) : "—";
    return `<li class="list-stack__item${String(swap.militar_entrou) === String(state.highlightPersonId) ? " is-highlighted" : ""}"><span class="list-stack__label">${escapeHtml(service ? `${formatDate(service.data)} · ${formatServiceType(service.tipo)}` : text("common.notFound"))}</span>
      <span><strong class="swap-person-pair">${personIdentity(state.data, swap.militar_saiu)} <span aria-hidden="true">→</span> ${personIdentity(state.data, swap.militar_entrou)}</strong><br>
      <small>${escapeHtml(text("swaps.recordedBy"))}: ${personIdentity(state.data, swap.registrado_por)} · ${escapeHtml(registered)}</small>
      ${swap.motivo ? `<br><small>${escapeHtml(text("common.reason"))}: ${escapeHtml(swap.motivo)}</small>` : ""}</span></li>`;
  }).join("") : `<li class="empty-state">${emptyStateContent(text("swaps.none"))}</li>`;
  const undo = canEdit && swaps.length
    ? `<button class="button--secondary no-print" type="button" data-action="undo-swap">${escapeHtml(text("swaps.undo"))}</button>` : "";
  return `${pageHeading(text("nav.swaps"), text("swaps.title"))}${form}
    <div class="section-rule"><h2>${escapeHtml(text("swaps.history"))}</h2>${undo}</div><ul class="list-stack">${list}</ul>`;
}

function renderHistory(state) {
  const history = getHistory(state.data, state.user.id);
  const serviceLabel = service => service ? `${formatDate(service.data)} — ${escapeHtml(formatServiceType(service.tipo))}` : "—";
  const entries = history.services.length ? history.services.map(service => {
    const item = service.itens.find(current => current.militar_id === state.user.id);
    const definition = serviceDefinition(service.tipo, item?.funcao);
    const day = scaleColorLabel(service);
    return `<li class="list-stack__item"><span class="list-stack__label">${escapeHtml(formatDate(service.data))}</span><span>${escapeHtml(formatServiceType(service.tipo))} · <span class="service-role-label">${definition ? roleInsignia(definition) : ""}<span>${escapeHtml(definition ? text(definition.label) : item?.funcao || "")}</span></span> · ${escapeHtml(day)}</span></li>`;
  }).join("") : `<li class="empty-state">${emptyStateContent(text("history.none"))}</li>`;
  return `${pageHeading(text("nav.history"), text("history.title"))}
    ${state.user.na_escala ? "" : `<p class="notice" role="status">${escapeHtml(text("history.outside"))}</p>`}
    <ul class="list-stack"><li class="list-stack__item"><span class="list-stack__label">${escapeHtml(text("history.total"))}</span><strong class="numeric" data-count-target="${history.total}">${history.total}</strong></li>
      <li class="list-stack__item"><span class="list-stack__label">${escapeHtml(text("history.preta"))}</span><strong class="numeric" data-count-target="${history.preta}">${history.preta}</strong></li>
      <li class="list-stack__item"><span class="list-stack__label">${escapeHtml(text("history.vermelha"))}</span><strong class="numeric" data-count-target="${history.vermelha}">${history.vermelha}</strong></li>
      <li class="list-stack__item"><span class="list-stack__label">${escapeHtml(text("history.weekends"))}</span><strong class="numeric" data-count-target="${history.weekends}">${history.weekends}</strong></li>
      <li class="list-stack__item"><span class="list-stack__label">${escapeHtml(text("history.holidays"))}</span><strong class="numeric" data-count-target="${history.holidays}">${history.holidays}</strong></li>
      <li class="list-stack__item"><span class="list-stack__label">${escapeHtml(text("history.last"))}</span><span>${serviceLabel(history.last)}</span></li>
      <li class="list-stack__item"><span class="list-stack__label">${escapeHtml(text("history.next"))}</span><span>${serviceLabel(history.next)}</span></li></ul>
    <div class="section-rule"><h2>${escapeHtml(text("history.services"))}</h2></div><ul class="list-stack">${entries}</ul>`;
}

function renderReviewItems(items, category, fullRoster) {
  if (!items.length) return emptyState(text("personnelImport.noRows"));
  return `<div class="review-list">${items.map((entry, index) => {
    const record = entry.record || entry;
    const current = entry.current;
    const posto = record.posto || "";
    const vinculo = record.vinculo || "";
    const guerra = record.guerra || record.nome_de_guerra || "";
    const selected = entry.selected ? " checked" : "";
    const disabled = category === "ausentes" && !fullRoster ? " disabled" : "";
    const candidates = record.boldCandidates?.length
      ? `<div class="candidate-chips">${record.boldCandidates.map(candidate =>
        `<button class="button--secondary" type="button" data-action="select-guerra-candidate" data-review-category="${category}" data-review-index="${index}" data-candidate="${escapeHtml(candidate)}">${escapeHtml(candidate)}</button>`).join("")}</div>`
      : "";
    const reasons = entry.reasons || record.reviewReasons || [];
    const reasonText = reasons.length
      ? `<p class="feedback">${escapeHtml(reasons.map(reason => text(`personnelImport.${reason}`) === `personnelImport.${reason}` ? reason : text(`personnelImport.${reason}`)).join(" · "))}</p>`
      : "";
    const before = current
      ? `<p class="review-card__before">${escapeHtml(`${displayRank(current)} ${current.guerra}`)} →</p>`
      : "";
    const completeName = record.nome_completo
      ? `<p class="text-small">${escapeHtml(record.nome_completo)}</p>`
      : "";
    const fields = category === "ausentes" ? "" : `<div class="field-grid">
        <label class="field"><span>${escapeHtml(text("personnel.post"))}</span><select data-review-field="posto" data-review-category="${category}" data-review-index="${index}">
          <option value="">${escapeHtml(text("common.select"))}</option>${["3º Sgt", "Cb", "Sd"].map(value => `<option value="${value}"${posto === value ? " selected" : ""}>${escapeHtml(value)}</option>`).join("")}
        </select></label>
        <label class="field"><span>${escapeHtml(text("personnel.affiliation"))}</span><select data-review-field="vinculo" data-review-category="${category}" data-review-index="${index}">
          ${reasons.includes("unknownAffiliation") ? `<option value="" selected>${escapeHtml(text("common.select"))}</option>` : ""}
          ${["EP", "EV"].map(value => `<option value="${value}"${vinculo === value && !reasons.includes("unknownAffiliation") ? " selected" : ""}>${value}</option>`).join("")}
        </select></label>
        <label class="field"><span>${escapeHtml(text("personnel.warName"))}</span><input data-review-field="guerra" data-review-category="${category}" data-review-index="${index}" value="${escapeHtml(guerra)}"></label>
      </div>`;
    return `<article class="review-card" data-cascade="${Math.min(index, 12)}">
      <label class="review-card__select"><input type="checkbox" data-review-check data-review-category="${category}" data-review-index="${index}"${selected}${disabled}>
        <span>${escapeHtml(current ? text("personnelImport.changesTab") : text(category === "novos" ? "personnelImport.newTab" : text("personnelImport.reviewTab")))}</span></label>
      ${before}${category === "ausentes" ? `<p>${personIdentity({ militares: [current] }, current.id)}</p>` : completeName}${reasonText}${candidates}${fields}
    </article>`;
  }).join("")}</div>`;
}

function renderPersonnelReview(state) {
  const review = state.personnelReview;
  const tabs = [
    ["revisar", "personnelImport.reviewTab"],
    ["novos", "personnelImport.newTab"],
    ["mudancas", "personnelImport.changesTab"],
    ["ausentes", "personnelImport.missingTab"],
    ["iguais", "personnelImport.sameTab"],
  ];
  const currentTab = tabs.some(([key]) => key === state.reviewTab) ? state.reviewTab : "revisar";
  const content = currentTab === "iguais"
    ? `<details class="review-equal"><summary>${escapeHtml(text("personnelImport.sameTab"))} (${review.iguais.length})</summary><ul class="list-stack">${review.iguais.map(entry =>
      `<li class="list-stack__item">${personIdentity(state.data, entry.current.id)} <span>${escapeHtml(text("personnelImport.sameTab"))}</span></li>`).join("")}</ul></details>`
    : renderReviewItems(review[currentTab] || [], currentTab, review.fullRoster);
  return `<section class="panel personnel-review" aria-labelledby="review-title"><div class="panel__header"><h2 id="review-title">${escapeHtml(text("personnelImport.reviewTitle"))}</h2>
    <button class="button--quiet" type="button" data-action="cancel-personnel-review">${escapeHtml(text("personnelImport.cancelReview"))}</button></div>
    <div class="panel__body">
      <p class="text-small">${escapeHtml(text("personnelImport.reviewHelp"))}</p>
      <div class="review-tabs" role="tablist" aria-label="${escapeHtml(text("personnelImport.reviewTitle"))}">
        ${tabs.map(([key, label]) => `<button type="button" role="tab" class="${currentTab === key ? "is-active" : ""}" aria-selected="${currentTab === key}" data-action="personnel-review-tab" data-tab="${key}">
          ${escapeHtml(text(label))} <span>${(review[key] || []).length}</span></button>`).join("")}
      </div>
      ${content}
      ${currentTab === "ausentes" ? `<label class="field--check roster-complete"><input type="checkbox" data-full-roster${review.fullRoster ? " checked" : ""}><span>${escapeHtml(text("personnelImport.fullRoster"))}</span></label><p class="text-small">${escapeHtml(text("personnelImport.absentHelp"))}</p>` : ""}
      <div class="button-row"><button class="button--secondary" type="button" data-action="select-all-review" data-category="${currentTab}">${escapeHtml(text("personnelImport.selectAll"))}</button>
        <button class="button--primary" type="button" data-action="apply-personnel-review">${escapeHtml(text("personnelImport.applySelected"))}</button></div>
    </div></section>`;
}

function renderCounts(state) {
  return renderPersonnel(state);
}

function renderPersonnel(state) {
  if (!isOperator(state.user)) return `${pageHeading(text("nav.counts"), text("errors.permission"))}`;
  const filters = state.personnelFilters || {};
  const counts = countServices(state.data, filters.group === "motorista" ? "motorista" : "guarda");
  const canEdit = !state.readOnly;
  const people = state.data.militares.filter(person => {
    if (filters.query && !person.guerra.toLocaleLowerCase("pt-BR").includes(filters.query.toLocaleLowerCase("pt-BR"))) return false;
    if (filters.posto && person.posto !== filters.posto) return false;
    if (filters.vinculo && person.vinculo !== filters.vinculo) return false;
    if (filters.group === "guarda" && person.motorista) return false;
    if (filters.group === "motorista" && !person.motorista) return false;
    if (filters.situacao && person.situacao !== filters.situacao) return false;
    if (filters.estado && person.estado !== filters.estado) return false;
    return true;
  });
  const sort = state.personnelSort || { key: "guerra", direction: 1 };
  people.sort((first, second) => {
    const aCount = counts.get(first.id) || {};
    const bCount = counts.get(second.id) || {};
    const a = sort.key === "total" ? aCount.total || 0
      : sort.key === "weekends" ? aCount.weekends || 0
        : sort.key === "holidays" ? aCount.holidays || 0
          : sort.key === "perfil" ? first.papel
            : sort.key === "situacao" ? first.situacao
              : sort.key === "posto" ? first.posto
                : first.guerra;
    const b = sort.key === "total" ? bCount.total || 0
      : sort.key === "weekends" ? bCount.weekends || 0
        : sort.key === "holidays" ? bCount.holidays || 0
          : sort.key === "perfil" ? second.papel
            : sort.key === "situacao" ? second.situacao
              : sort.key === "posto" ? second.posto
                : second.guerra;
    return (typeof a === "number" ? a - b : String(a).localeCompare(String(b), "pt-BR")) * sort.direction;
  });
  const profileCell = person => isAdmin(state.user) && canEdit
    ? `<select aria-label="${escapeHtml(`${text("personnel.profile")}: ${displayRank(person)} ${person.guerra}`)}" data-action="change-profile" data-id="${person.id}">
        ${[["militar", "military"], ["admin", "admin"]]
          .map(([value, key]) => `<option value="${value}"${person.papel === value ? " selected" : ""}>${escapeHtml(text(`roles.${key}`))}</option>`).join("")}</select>`
    : escapeHtml(text(`roles.${person.papel === "admin" ? "admin" : "military"}`));
  const situationCell = person => canEdit
    ? `<select aria-label="${escapeHtml(`${text("counts.situation")}: ${displayRank(person)} ${person.guerra}`)}" data-action="change-situation" data-id="${person.id}">
        ${[["apto", "eligible"], ["dispensa", "leave"], ["baixa", "medicalLeave"], ["ferias", "vacation"], ["missao", "mission"]]
          .map(([value, key]) => `<option value="${value}"${person.situacao === value ? " selected" : ""}>${escapeHtml(text(`common.${key}`))}</option>`).join("")}</select>`
    : escapeHtml(text(`common.${person.situacao === "apto" ? "eligible" : person.situacao === "dispensa" ? "leave" : person.situacao === "baixa" ? "medicalLeave" : person.situacao === "ferias" ? "vacation" : "mission"}`));
  const actionsCell = person => {
    if (!canEdit) return "—";
    const buttons = [`<button class="button--secondary" type="button" data-action="edit-personnel" data-id="${person.id}">${escapeHtml(text("counts.edit"))}</button>`];
    if (person.estado === "ativo") {
      buttons.push(`<button class="button--danger" type="button" data-action="deactivate-personnel" data-id="${person.id}">${escapeHtml(text("counts.deactivate"))}</button>`);
    } else {
      buttons.push(`<button class="button--secondary" type="button" data-action="reactivate-personnel" data-id="${person.id}">${escapeHtml(text("counts.reactivate"))}</button>`);
    }
    if (canDeletePersonnel(state.data, person.id) && String(person.id) !== String(state.user.id)) {
      buttons.push(`<button class="button--quiet" type="button" data-action="delete-personnel" data-id="${person.id}">${escapeHtml(text("counts.remove"))}</button>`);
    }
    if (isAdmin(state.user)) {
      if (person.estado === "ativo" && String(person.id) !== String(state.user.id)) {
        buttons.push(`<button class="button--secondary" type="button" data-action="set-personnel-pin" data-id="${person.id}">${escapeHtml(text("password.set"))}</button>`);
        buttons.push(`<button class="button--secondary" type="button" data-action="generate-personnel-code" data-id="${person.id}">${escapeHtml(text("personnel.generateCode"))}</button>`);
      }
    }
    return `<div class="personnel-actions">${buttons.join("")}</div>`;
  };
  const row = person => {
    const count = counts.get(person.id) || { total: 0, weekends: 0, holidays: 0 };
    const deleted = person.estado === "desligado";
    return `<tr data-person-id="${person.id}" class="${deleted ? "is-inactive" : ""}">
      <td data-label="${escapeHtml(text("counts.name"))}">${personIdentity(state.data, person.id)}${person.motorista ? ` <span class="tag">${escapeHtml(text("counts.driverTag"))}</span>` : ""}${deleted ? ` <span class="tag tag--alert">${escapeHtml(text("counts.inactive"))}</span>` : ""}</td>
      <td data-label="${escapeHtml(text("personnel.profile"))}">${profileCell(person)}</td>
      <td data-label="${escapeHtml(text("counts.total"))}" class="numeric">${count.total || 0}</td>
      <td data-label="${escapeHtml(text("counts.weekends"))}" class="numeric">${count.weekends || 0}</td>
      <td data-label="${escapeHtml(text("counts.holidays"))}" class="numeric">${count.holidays || 0}</td>
      <td data-label="${escapeHtml(text("counts.situation"))}">${situationCell(person)}</td>
      <td data-label="${escapeHtml(text("counts.actions"))}">${actionsCell(person)}</td>
    </tr>`;
  };
  const sortButton = (key, label) => `<button type="button" class="table-sort" data-action="sort-personnel" data-sort="${key}" aria-label="${escapeHtml(text("counts.sortBy", { column: label }))}">${escapeHtml(label)}</button>`;
  const rows = people.map(row).join("");
  const history = [...(state.data.historico_efetivo || [])]
    .sort((a, b) => String(b.data_hora).localeCompare(String(a.data_hora)))
    .map(entry => `<li class="list-stack__item"><span class="list-stack__label">${escapeHtml(new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(entry.data_hora)))}</span>
      <span>${escapeHtml(entry.acao)} · ${escapeHtml(`${entry.posto} ${entry.guerra}`)} · ${escapeHtml(personName(state.data, entry.feito_por))}</span></li>`).join("");
  const generatedCodes = state.generatedCodes?.length ? `<section class="panel generated-codes" aria-live="polite">
    <div class="panel__header"><h2>${escapeHtml(text("personnel.generatedTitle"))}</h2><button class="button--quiet" type="button" data-action="close-generated-codes">${escapeHtml(text("personnel.closeCodes"))}</button></div>
    <ul class="code-list">${state.generatedCodes.map(entry => `<li class="code-list__item"><strong><span class="ranked-person">${insignia(entry.posto, "label")}<span>${escapeHtml(`${entry.posto} ${entry.guerra}`)}</span></span></strong>
      <code class="personnel-code">${escapeHtml(entry.code)}</code><span class="code-print-help">${escapeHtml(text("personnel.invitationHelp"))}</span>
      <button class="button--secondary no-print" type="button" data-action="copy-personnel-code" data-id="${entry.id}">${escapeHtml(text("personnel.copyCode"))}</button></li>`).join("")}</ul>
    <p class="text-small">${escapeHtml(text("personnel.codeGenerated"))}</p>
    <button class="button--secondary no-print" type="button" data-action="print-personnel-codes">${escapeHtml(text("personnel.printCodes"))}</button>
  </section>` : "";
  const review = state.personnelReview ? renderPersonnelReview(state) : "";
  const pdfProgress = state.pdfProgress ? `<section class="panel"><div class="panel__body">
    <p>${escapeHtml(text("personnelImport.pdfProgress", state.pdfProgress))}</p><progress max="${state.pdfProgress.total || 1}" value="${state.pdfProgress.current || 0}" aria-label="${escapeHtml(text("personnelImport.pdfTitle"))}"></progress>
    <button class="button--secondary" type="button" data-action="cancel-pdf">${escapeHtml(text("personnelImport.pdfCancel"))}</button></div></section>` : "";
  return `${pageHeading(text("nav.counts"), text("counts.title"))}
    <div class="button-row personnel-toolbar">
      <button class="button--primary" type="button" data-action="add-personnel"${canEdit ? "" : " disabled"}>${escapeHtml(text("personnel.add"))}</button>
      <button class="button--secondary" type="button" data-action="generate-personnel-codes"${canEdit && isAdmin(state.user) ? "" : " disabled"}>${escapeHtml(text("personnel.generateCodes"))}</button>
      <button class="button--secondary" type="button" data-action="choose-personnel-pdf"${canEdit ? "" : " disabled"}>${escapeHtml(text("personnelImport.pdfButton"))}</button>
      <button class="button--secondary" type="button" data-action="choose-personnel-file"${canEdit ? "" : " disabled"}>${escapeHtml(text("personnelImport.fileButton"))}</button>
      <input class="sr-only" type="file" id="personnel-pdf" accept="application/pdf,.pdf" aria-label="${escapeHtml(text("personnelImport.pdfChoose"))}">
      <input class="sr-only" type="file" id="personnel-file" accept="application/json,.json" aria-label="${escapeHtml(text("personnelImport.fileChoose"))}">
    </div><p class="text-small">${escapeHtml(text("personnelImport.fileHelp"))}</p>${generatedCodes}${pdfProgress}${review}
    <div class="personnel-filters">
      <label class="field"><span>${escapeHtml(text("counts.search"))}</span><input type="search" data-personnel-filter="query" value="${escapeHtml(filters.query || "")}" placeholder="${escapeHtml(text("counts.search"))}"></label>
      <label class="field"><span>${escapeHtml(text("counts.postFilter"))}</span><select data-personnel-filter="posto"><option value="">${escapeHtml(text("counts.all"))}</option>${["3º Sgt", "Cb", "Sd"].map(post => `<option value="${post}"${filters.posto === post ? " selected" : ""}>${escapeHtml(post)}</option>`).join("")}</select></label>
      <label class="field"><span>${escapeHtml(text("counts.affiliationFilter"))}</span><select data-personnel-filter="vinculo"><option value="">${escapeHtml(text("counts.all"))}</option>${["EP", "EV"].map(value => `<option${filters.vinculo === value ? " selected" : ""}>${value}</option>`).join("")}</select></label>
      <label class="field"><span>${escapeHtml(text("counts.groupFilter"))}</span><select data-personnel-filter="group"><option value="">${escapeHtml(text("counts.all"))}</option><option value="guarda"${filters.group === "guarda" ? " selected" : ""}>${escapeHtml(text("counts.guardGroup"))}</option><option value="motorista"${filters.group === "motorista" ? " selected" : ""}>${escapeHtml(text("counts.driverGroup"))}</option></select></label>
      <label class="field"><span>${escapeHtml(text("counts.situation"))}</span><select data-personnel-filter="situacao"><option value="">${escapeHtml(text("counts.all"))}</option>${[["apto", "eligible"], ["dispensa", "leave"], ["baixa", "medicalLeave"], ["ferias", "vacation"], ["missao", "mission"]].map(([value, key]) => `<option value="${value}"${filters.situacao === value ? " selected" : ""}>${escapeHtml(text(`common.${key}`))}</option>`).join("")}</select></label>
      <label class="field"><span>${escapeHtml(text("counts.stateFilter"))}</span><select data-personnel-filter="estado"><option value="">${escapeHtml(text("counts.all"))}</option><option value="ativo"${filters.estado === "ativo" ? " selected" : ""}>${escapeHtml(text("counts.active"))}</option><option value="desligado"${filters.estado === "desligado" ? " selected" : ""}>${escapeHtml(text("counts.inactive"))}</option></select></label>
    </div>
    ${people.length ? `<div class="table-scroll personnel-table-wrap"><table class="data-table personnel-table"><thead><tr>
      <th scope="col">${sortButton("guerra", text("counts.name"))}</th><th scope="col">${sortButton("perfil", text("personnel.profile"))}</th>
      <th scope="col">${sortButton("total", text("counts.total"))}</th><th scope="col">${sortButton("weekends", text("counts.weekends"))}</th>
      <th scope="col">${sortButton("holidays", text("counts.holidays"))}</th><th scope="col">${sortButton("situacao", text("counts.situation"))}</th>
      <th scope="col">${escapeHtml(text("counts.actions"))}</th>
      </tr></thead><tbody>${rows}</tbody></table></div>` : emptyState(text("counts.empty"))}
    <section class="panel personnel-history"><div class="panel__header"><h2>${escapeHtml(text("personnel.historyTitle"))}</h2></div>
      ${history ? `<ul class="list-stack panel__body">${history}</ul>` : emptyState(text("history.none"))}</section>`;
}

function buildReport(state) {
  const month = state.exportMonth;
  if (!month || !/^\d{4}-\d{2}$/.test(month)) return `<p class="feedback">${escapeHtml(text("export.invalid"))}</p>`;
  const [year, monthNum] = month.split("-").map(Number);
  const monthTitle = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(new Date(year, monthNum - 1, 1));
  const services = state.data.servicos.filter(service => service.data.startsWith(month))
    .sort((a, b) => a.data.localeCompare(b.data));
  const definitions = SERVICE_TYPES.guarda;
  const rows = services.map(service => `<tr><th scope="row">${escapeHtml(formatDate(service.data))}</th><td>${escapeHtml(scaleColorLabel(service))}</td>
    ${definitions.map(definition => `<td>${(service.itens || []).filter(item => item.funcao === definition.key).map(item => personIdentity(state.data, item.militar_id)).join(", ") || "—"}</td>`).join("")}</tr>`).join("");
  const emptyRow = `<tr><td colspan="${definitions.length + 2}">${escapeHtml(text("export.noServices"))}</td></tr>`;
  return `<section class="report" id="monthly-report"><header class="report__header">
    <p>${escapeHtml(text("app.genericUnit"))}</p><h1>${escapeHtml(text("export.header"))} — ${escapeHtml(monthTitle)}</h1>
    <p>${escapeHtml(text("export.guardTitle"))}</p></header>
    <table class="data-table"><thead><tr><th scope="col">${escapeHtml(text("common.date"))}</th><th scope="col">${escapeHtml(text("common.dayType"))}</th>${definitions.map(definition => `<th scope="col"><span class="service-role-label">${roleInsignia(definition)}<span>${escapeHtml(text(definition.label))}</span></span></th>`).join("")}</tr></thead>
      <tbody>${rows || emptyRow}</tbody></table>
    <p class="text-small text-right">${escapeHtml(text("export.issued"))} ${escapeHtml(formatDate(isoToday()))}</p>
    <div class="report__signature"><div class="report__signature-line">${escapeHtml(text("export.signature"))}</div></div></section>`;
}

function renderExport(state) {
  return `${pageHeading(text("nav.export"), text("export.title"))}
    <section class="panel no-print"><div class="panel__body"><div class="field-grid">
      <div class="field"><label for="export-month">${escapeHtml(text("export.month"))}</label><input id="export-month" type="month" value="${escapeHtml(state.exportMonth)}"></div></div>
      <p class="feedback" id="export-error" aria-live="polite"></p>
      <button class="button--primary" type="button" data-action="print">${escapeHtml(text("export.submit"))}</button></div></section>
    <div id="report-preview">${buildReport(state)}</div>`;
}

function renderData(state) {
  return `${pageHeading(text("nav.data"), text("data.title"))}
    <section class="panel"><div class="panel__body"><p>${escapeHtml(text("data.description"))}</p>
      <p class="notice">${escapeHtml(text("data.exportReminder"))}</p>
      <p>${escapeHtml(text("common.lastUpdated"))}: ${escapeHtml(state.data.atualizado ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(state.data.atualizado)) : "—")}</p>
      <div class="button-row"><button class="button--primary" type="button" data-action="export-backup">${escapeHtml(text("data.export"))}</button>
        ${isAdmin(state.user) ? `<button class="button--secondary" type="button" data-action="export-database">${escapeHtml(text("data.databaseExport"))}</button>` : ""}
        <label class="button--secondary button-label" for="import-file">${escapeHtml(text("data.import"))}<input class="sr-only" id="import-file" type="file" accept=".json,application/json"></label></div>
      ${isAdmin(state.user) ? `<p class="text-small">${escapeHtml(text("data.databaseExportHelp"))}</p>` : ""}
      <p class="feedback" id="data-error" aria-live="polite"></p>
    </div></section>
    <section class="panel"><div class="panel__header"><h2>${escapeHtml(text("data.about"))}</h2></div><div class="panel__body">
      <button class="button--secondary" type="button" data-route="about">${escapeHtml(text("nav.about"))}</button></div></section>`;
}

function renderAbout(state) {
  return `${pageHeading(text("nav.more"), text("about.title"))}<ul class="list-stack">
    <li class="list-stack__item"><span class="list-stack__label">${escapeHtml(text("app.name"))}</span><span>${escapeHtml(text("about.purpose"))}</span></li>
    <li class="list-stack__item"><span class="list-stack__label">${escapeHtml(text("login.title"))}</span><span>${escapeHtml(text("about.login"))}</span></li>
    <li class="list-stack__item"><span class="list-stack__label">${escapeHtml(text("common.status"))}</span><span>${escapeHtml(text("about.privacy"))}</span></li>
    <li class="list-stack__item"><span class="list-stack__label">${escapeHtml(text("nav.data"))}</span><span>${escapeHtml(text("about.hosting"))}</span></li>
    <li class="list-stack__item"><span class="list-stack__label">${escapeHtml(text("about.version"))}</span><span>${state.data.versao}</span></li></ul>`;
}

function renderMore(state) {
  const links = isOperator(state.user)
    ? [
      ["swaps", "nav.swaps"],
      ["counts", "nav.counts"],
      ["export", "nav.export"],
      ["data", "nav.data"],
      ["help", "nav.help"],
      ["about", "nav.about"],
    ]
    : [["help", "nav.help"]];
  return `${pageHeading(text("nav.more"), text("nav.more"))}<ul class="list-stack">${links.map(([route, label]) =>
    `<li class="list-stack__item"><button class="button--secondary" type="button" data-route="${route}">${escapeHtml(text(label))}</button></li>`).join("")}</ul>`;
}

function renderHelp(state) {
  const operatorGuide = isOperator(state.user)
    ? `<section class="panel"><div class="panel__header"><h2>${escapeHtml(text("help.operatorTitle"))}</h2></div><div class="panel__body">
        <ol class="list-stack">
          <li class="list-stack__item">${escapeHtml(text("help.launch"))}</li>
          <li class="list-stack__item">${escapeHtml(text("help.swaps"))}</li>
          <li class="list-stack__item">${escapeHtml(text("help.personnel"))}</li>
          <li class="list-stack__item">${escapeHtml(text("help.invitations"))}</li>
          <li class="list-stack__item">${escapeHtml(text("help.export"))}</li>
        </ol></div></section>`
    : "";
  return `${pageHeading(text("nav.more"), text("help.title"))}
    <section class="panel"><div class="panel__header"><h2>${escapeHtml(text("help.militaryTitle"))}</h2></div><div class="panel__body">
      <ol class="list-stack">
        <li class="list-stack__item">${escapeHtml(text("help.login"))}</li>
        <li class="list-stack__item">${escapeHtml(text("help.scales"))}</li>
        <li class="list-stack__item">${escapeHtml(text("help.history"))}</li>
      </ol></div></section>${operatorGuide}`;
}

export function renderApp(state) {
  let content = "";
  switch (state.route) {
    case "home": content = renderHome(state); break;
    case "scales":
    case "motorists": content = renderScales(state); break;
    case "launch": content = renderLaunch(state); break;
    case "saved": content = renderSaved(state); break;
    case "swaps": content = renderSwaps(state); break;
    case "history": content = renderHistory(state); break;
    case "counts": content = renderCounts(state); break;
    case "personnel": content = renderPersonnel(state); break;
    case "export": content = renderExport(state); break;
    case "data": content = renderData(state); break;
    case "about": content = renderAbout(state); break;
    case "more": content = renderMore(state); break;
    case "help": content = renderHelp(state); break;
    default: content = renderHome(state);
  }
  return renderShell(state, content);
}
