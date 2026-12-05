import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { findPersonByUsername, loginNameForPersonnel } from "../js/auth.js";

const code = "5829";
const militaryCode = "7419";
const syntheticPdf = fileURLToPath(new URL("./efetivo-sintetico.pdf", import.meta.url));
const person = (id, posto, guerra, motorista = false, papel = "militar") => ({
  id,
  posto: posto.replace(/\s+EV$/, ""),
  vinculo: /\bEV\b/.test(posto) ? "EV" : "EP",
  guerra,
  situacao: "apto",
  motorista,
  na_escala: true,
  papel,
  estado: "ativo",
  desligado_em: "",
  motivo_desligamento: "",
  codigo_salt: "",
  codigo_hash: "",
  reconhecimento_salt: "",
  reconhecimento_hash: "",
});
const fixture = {
  versao: 3,
  atualizado: "2099-12-01T00:00:00.000Z",
  militares: [
    person(1, "3º Sgt", "Exemplo9", false, "admin"),
    person(2, "3º Sgt", "SargentoTeste"),
    person(3, "Cb", "CaboTeste"),
    person(4, "Cb", "MotoristaTeste", true),
    person(5, "Sd", "Exemplo10"),
    person(6, "Sd", "SoldadoB"),
    person(7, "Sd", "SoldadoC"),
    person(8, "Sd EV", "RanchoA"),
    person(9, "Sd EV", "RanchoB"),
    person(10, "Sd EV", "RanchoC"),
    person(11, "3º Sgt", "Exemplo1", false, "admin"),
  ],
  servicos: [],
  trocas: [],
  historico_efetivo: [],
};

function cleanData(data) {
  const cleaned = structuredClone(data);
  for (const person of cleaned.militares) {
    delete person.codigo_hash;
    delete person.codigo_salt;
  }
  return cleaned;
}

async function installApiMock(page) {
  const runtime = {
    data: cleanData(fixture),
    revision: 1,
    user: null,
    accounts: new Map([
      ["grafex.exemplo9", { role: "admin", pin: code, active: true }],
      ["grafex.exemplo10", { role: "militar", pin: militaryCode, active: true }],
      ["grafex.exemplo1", { role: "admin", pin: "6394", active: true }],
    ]),
  };
  const respond = (route, status, body) => route.fulfill({
    status,
    contentType: "application/json",
    headers: { "cache-control": "no-store" },
    body: JSON.stringify(body),
  });
  await page.route("**/api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/test/state") {
      if (request.method() === "GET") return respond(route, 200, runtime.data);
      const nextState = request.postDataJSON();
      if (nextState?.uninitialized === true) {
        runtime.data = null;
        runtime.revision = 0;
      } else {
        runtime.data = cleanData(nextState);
      }
      return respond(route, 200, { ok: true });
    }
    if (path === "/api/session" && request.method() === "GET") {
      return respond(route, runtime.user ? 200 : 401, runtime.user ? { user: runtime.user } : { error: "unauthorized" });
    }
    if (path === "/api/login-candidates" && request.method() === "GET") {
      const candidates = runtime.data
        ? runtime.data.militares.filter(person => person.estado === "ativo").map(person => ({
          name: person.guerra, username: loginNameForPersonnel(person),
        }))
        : [...runtime.accounts.keys()].map(username => ({ username, name: username.replace(/^grafex\./, "") }));
      return respond(route, 200, { candidates });
    }
    if (path === "/api/saude" && request.method() === "GET") {
      return respond(route, 200, { status: "ok" });
    }
    if (path === "/api/data" && request.method() === "GET") {
      if (!runtime.user) return respond(route, 401, { error: "unauthorized" });
      if (!runtime.data) return respond(route, 503, { error: "data_unavailable" });
      if (!findPersonByUsername(runtime.data, runtime.user.username)) return respond(route, 403, { error: "not_in_roster" });
      return respond(route, 200, { data: cleanData(runtime.data), revision: runtime.revision });
    }
    const body = request.postDataJSON();
    if (path === "/api/login") {
      const account = runtime.accounts.get(body.username);
      if (!account?.active || !account.pin || account.pin !== body.pin) return respond(route, 401, { error: "invalid" });
      runtime.user = { username: body.username, role: account.role };
      return respond(route, 200, { user: runtime.user });
    }
    if (path === "/api/activate") {
      const account = runtime.accounts.get(body.username);
      if (!account?.active || account.invitation !== body.invitation || !/^\d{4}$/.test(body.pin)) {
        return respond(route, 401, { error: "invalid" });
      }
      account.pin = body.pin;
      account.invitation = null;
      runtime.user = { username: body.username, role: account.role };
      return respond(route, 200, { user: runtime.user });
    }
    if (path === "/api/data" && request.method() === "POST") {
      if (!runtime.user) return respond(route, 401, { error: "unauthorized" });
      if (runtime.user.role !== "admin") return respond(route, 403, { error: "forbidden" });
      if (body.revision !== runtime.revision) return respond(route, 409, { error: "revision_conflict" });
      if (!findPersonByUsername(body.data, runtime.user.username)) return respond(route, 403, { error: "not_in_roster" });
      runtime.data = cleanData(body.data);
      runtime.data.atualizado = new Date().toISOString();
      runtime.revision += 1;
      return respond(route, 200, { data: cleanData(runtime.data), revision: runtime.revision });
    }
    if (!runtime.user) return respond(route, 401, { error: "unauthorized" });
    if (path === "/api/logout") {
      runtime.user = null;
      return respond(route, 200, { ok: true });
    }
    if (path === "/api/change-pin") {
      const account = runtime.accounts.get(runtime.user.username);
      if (account.pin !== body.currentPin) return respond(route, 401, { error: "invalid" });
      account.pin = body.newPin;
      runtime.user = null;
      return respond(route, 200, { ok: true });
    }
    if (runtime.user.role !== "admin") return respond(route, 403, { error: "forbidden" });
    if (path === "/api/admin/set-pin") {
      runtime.accounts.set(body.username, { role: "militar", pin: body.pin, active: true });
      return respond(route, 200, { ok: true });
    }
    if (path === "/api/admin/accounts") {
      if (runtime.accounts.has(body.username)) {
        runtime.accounts.get(body.username).role = body.role;
        return respond(route, 200, { ok: true });
      }
      runtime.accounts.set(body.username, { role: body.role, pin: null, active: true });
      return respond(route, 201, { ok: true });
    }
    if (path === "/api/admin/invitations") {
      const account = runtime.accounts.get(body.username);
      if (!account) return respond(route, 400, { error: "invalid_account" });
      account.active = true;
      account.invitation = `test${"A".repeat(39)}`;
      return respond(route, 200, { invitation: account.invitation, expiresInSeconds: 86400 });
    }
    return respond(route, 404, { error: "not_found" });
  });
}

async function getTestData(page) {
  return page.evaluate(async () => (await fetch("/api/test/state")).json());
}

async function setTestData(page, data) {
  await page.evaluate(async value => {
    await fetch("/api/test/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(value),
    });
  }, data);
}

async function signIn(page, pin = code, remember = false, username = "Exemplo9") {
  await page.goto("/");
  await page.locator("#login-name").fill(username.replace(/^grafex\./, ""));
  await page.getByRole("button", { name: "Continuar" }).click();
  await enterPin(page, pin);
  if (username.toLowerCase().endsWith("exemplo9")) await page.locator('.primary-nav [data-route="home"]').click();
  await expect(page.getByRole("heading", { name: "Quem está de serviço hoje?" })).toBeVisible();
}

async function enterPin(page, pin) {
  for (let index = 0; index < pin.length; index += 1) {
    await page.getByRole("button", { name: `Digitar ${pin[index]}` }).click();
    if (index < pin.length - 1) {
      await expect(page.locator("#pin-input")).toHaveValue(pin.slice(0, index + 1));
    }
  }
}

async function expectAccessible(page) {
  const { violations } = await new AxeBuilder({ page }).withTags([
    "wcag2a",
    "wcag2aa",
    "wcag21a",
    "wcag21aa",
  ]).analyze();
  expect(violations.map(({ id, impact, nodes }) => ({
    id,
    impact,
    targets: nodes.map(node => node.target),
    html: nodes.map(node => node.html),
    failureSummary: nodes.map(node => node.failureSummary),
  }))).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await installApiMock(page);
});

test("login, home, and launch views meet WCAG A and AA checks", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Acesse sua escala" })).toBeVisible();
  await expectAccessible(page);

  await signIn(page);
  await expectAccessible(page);

  await page.locator('[data-route="launch"]').click();
  await expectAccessible(page);
});

test("keypad labels and icons stay centered and inside equal-sized keys", async ({ page }) => {
  for (const width of [320, 390, 1280]) {
    for (const colorScheme of ["light", "dark"]) {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme });
      await page.goto("/");
      await page.locator("#login-name").fill("Exemplo9");
      await page.getByRole("button", { name: "Continuar" }).click();
      const measurements = await page.locator(".numeric-keypad__key").evaluateAll(keys => keys.map(key => {
        const bounds = key.getBoundingClientRect();
        const label = key.querySelector("span") || key;
        const range = document.createRange();
        range.selectNodeContents(label);
        const text = range.getBoundingClientRect();
        const icon = key.querySelector("svg")?.getBoundingClientRect();
        return {
          width: bounds.width,
          height: bounds.height,
          textOffset: Math.abs((text.left + text.right - bounds.left - bounds.right) / 2),
          textFits: text.left >= bounds.left && text.right <= bounds.right,
          utility: key.classList.contains("numeric-keypad__utility"),
          iconOffset: icon ? Math.abs((icon.left + icon.right - bounds.left - bounds.right) / 2) : null,
        };
      }));
      expect(measurements).toHaveLength(12);
      for (const key of measurements) {
        expect(key.width).toBeGreaterThanOrEqual(44);
        expect(key.height).toBeGreaterThanOrEqual(44);
        expect(Math.abs(key.width - measurements[0].width)).toBeLessThan(1);
        expect(key.textFits).toBe(true);
        expect(key.textOffset).toBeLessThan(1);
        if (key.utility) {
          expect(key.iconOffset).not.toBeNull();
          expect(key.iconOffset).toBeLessThan(1);
        }
      }
    }
  }
});

test("status page shows service availability without a session", async ({ page }) => {
  await page.goto("/status.html");
  await expect(page.getByRole("heading", { name: "Status do serviço" })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Serviço disponível.");
  await expectAccessible(page);
});

test("help page offers profile-appropriate guidance", async ({ page }) => {
  await signIn(page);
  await page.locator('[data-route="more"]').click();
  await page.locator('[data-route="help"]').click();
  await expect(page.getByRole("heading", { name: "Ajuda" })).toBeVisible();
  await expectAccessible(page);
  await expect(page.getByRole("heading", { name: "Para o militar" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Para o escalante" })).toBeVisible();

  await page.locator('[data-action="logout"]').click();
  await signIn(page, militaryCode, false, "grafex.exemplo10");
  await page.locator('.home-today [data-route="help"]').click();
  await expect(page.getByRole("heading", { name: "Para o militar" })).toBeVisible();
  await expectAccessible(page);
  await expect(page.getByRole("heading", { name: "Para o escalante" })).toHaveCount(0);
});

test("main user flow produces no Content Security Policy violations", async ({ page }) => {
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", event => {
      window.__cspViolations.push(event.violatedDirective);
    });
  });
  await signIn(page);
  await page.locator('[data-route="launch"]').click();
  expect(await page.evaluate(() => window.__cspViolations)).toEqual([]);
});

test("the app does not fetch or persist the public roster in browser storage", async ({ page }) => {
  let publicRosterRequested = false;
  await page.addInitScript(() => localStorage.setItem("escala_dados", "{\"legacy\":true}"));
  page.on("request", request => {
    if (new URL(request.url()).pathname.endsWith("/dados.json")) publicRosterRequested = true;
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Acesse sua escala" })).toBeVisible();
  expect(publicRosterRequested).toBe(false);
  await signIn(page);
  expect(await page.evaluate(() => localStorage.getItem("escala_dados"))).toBeNull();
});

test("admin defines an individual password without an activation invitation", async ({ page }) => {
  await page.goto("/");
  await page.locator("#login-name").fill("Exemplo1");
  await expect(page.locator("#login-invitation")).toHaveCount(0);
  await page.getByRole("button", { name: "Continuar" }).click();
  const adminPin = "6394";
  await enterPin(page, adminPin);

  await expect(page.getByRole("heading", { name: "Efetivo", exact: true })).toBeVisible();
  await page.locator('[data-action="set-personnel-pin"][data-id="2"]').click();
  await page.getByLabel("Nova senha ou PIN").fill("7482");
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await page.getByLabel("Confirme a nova senha").fill("7482");
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(page.getByText("Senha definida. Entregue-a ao usuário em particular.")).toBeVisible();
  const saved = await getTestData(page);
  expect(JSON.stringify(saved)).not.toContain(adminPin);
  expect(saved.militares.every(record => !("codigo_hash" in record) && !("codigo_salt" in record))).toBe(true);
});

test("first admin imports the initial roster directly to the API", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async () => fetch("/api/test/state", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ uninitialized: true }),
  }));
  await page.locator("#login-name").fill("Exemplo1");
  await page.getByRole("button", { name: "Continuar" }).click();
  await enterPin(page, "6394");

  await expect(page.getByRole("heading", { name: "Inicializar a escala" })).toBeVisible();
  await page.locator("#initial-data-file").setInputFiles({
    name: "initial.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(fixture)),
  });
  await page.getByRole("button", { name: "Importar dados iniciais" }).click();
  await expect(page.getByRole("heading", { name: "Efetivo", exact: true })).toBeVisible();
  const saved = await getTestData(page);
  expect(saved.militares).toHaveLength(fixture.militares.length);
  expect(saved.militares.every(record => !("codigo_hash" in record) && !("codigo_salt" in record))).toBe(true);
});

test("user changes their own password and signs in again", async ({ page }) => {
  await signIn(page, militaryCode, false, "grafex.exemplo10");
  await page.getByRole("button", { name: "Alterar senha" }).click();
  await page.getByLabel("Senha ou PIN atual").fill(militaryCode);
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await page.getByLabel("Nova senha ou PIN").fill("8536");
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await page.getByLabel("Confirme a nova senha").fill("8536");
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(page.getByText("Senha alterada. Entre novamente com a nova senha.")).toBeVisible();
  await page.locator("#login-name").fill("Exemplo10");
  await page.getByRole("button", { name: "Continuar" }).click();
  await enterPin(page, "8536");
  await expect(page.getByRole("heading", { name: "Quem está de serviço hoje?" })).toBeVisible();
});

test("login lists active names and requires a name from the list", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#login-candidates option")).toHaveCount(fixture.militares.length);
  await page.locator("#login-name").fill("NaoCadastrado");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.locator(".login-name-feedback")).toContainText("não autorizado");
  await expect(page.locator("#pin-input")).toHaveCount(0);
});

test("login lets the user retry when the roster cannot be loaded", async ({ page }) => {
  let first = true;
  await page.route("**/api/login-candidates", route => {
    if (!first) return route.fallback();
    first = false;
    return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "unavailable" }) });
  });
  await page.goto("/");
  await expect(page.getByText("Não foi possível carregar o efetivo.")).toBeVisible();
  await expect(page.locator("#login-name")).toBeDisabled();
  await page.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.locator("#login-name")).toBeEnabled();
  await expect(page.locator("#login-candidates option")).toHaveCount(fixture.militares.length);
});

test("admin signs in, suggests a complete roster, saves it, and can undo the launch", async ({ page }) => {
  await signIn(page);

  await page.locator('[data-route="launch"]').click();
  await page.locator("#launch-date").fill("2027-01-30");
  await page.locator("#launch-date").press("Tab");
  await expect(page.locator("#launch-day")).toHaveValue("fim_de_semana");
  await page.getByRole("button", { name: "Sugerir escala" }).click();

  const assignments = await page.locator("[data-function]").evaluateAll(selects => ({
    total: selects.length,
    filled: selects.filter(select => select.value).length,
    unique: new Set(selects.map(select => select.value).filter(Boolean)).size,
    ranch: selects.filter(select => select.dataset.function === "rancho")
      .every(select => select.selectedOptions[0].textContent.includes("Sd EV")),
  }));
  expect(assignments).toEqual({ total: 8, filled: 8, unique: 8, ranch: true });

  await page.getByRole("button", { name: "Salvar serviço" }).click();
  await expect(page.getByText("Serviço salvo no servidor.", { exact: true })).toBeVisible();
  await expect.poll(async () => (await getTestData(page)).servicos.length).toBe(1);

  await page.getByRole("button", { name: "Desfazer lançamento" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Desfazer lançamento" }).click();
  await expect.poll(async () => (await getTestData(page)).servicos.length).toBe(0);
});

test("driver service has its own one-person roster", async ({ page }) => {
  await signIn(page);
  await page.locator('[data-route="launch"]').click();
  await page.locator("#launch-type").selectOption("motorista");
  await page.locator("#launch-date").fill("2027-01-30");
  await page.locator("#launch-date").press("Tab");
  await page.getByRole("button", { name: "Sugerir escala" }).click();

  await expect(page.locator("[data-function]")).toHaveCount(1);
  await expect(page.locator('[data-function="motorista"]')).toHaveValue("4");
  await page.getByRole("button", { name: "Salvar serviço" }).click();
  await expect.poll(async () => {
    const [service] = (await getTestData(page)).servicos;
    return service && service.tipo === "motorista" && service.itens.length === 1;
  }).toBe(true);
});

test("mobile home and stacked count view do not create page-level horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("#login-name")).toBeVisible();
  const loginLayout = await page.evaluate(() => ({
    sideMargin: document.querySelector(".page-shell").getBoundingClientRect().left,
    usernameFontSize: Number.parseFloat(getComputedStyle(document.querySelector("#login-name")).fontSize),
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  }));
  expect(loginLayout.sideMargin).toBeGreaterThanOrEqual(15);
  expect(loginLayout.usernameFontSize).toBeGreaterThanOrEqual(17);
  expect(loginLayout.overflow).toBe(false);
  await signIn(page);

  const homeOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(homeOverflow).toBe(false);
  const touchTargets = await page.locator(".primary-nav__button").evaluateAll(buttons =>
    buttons.filter(button => button.getBoundingClientRect().width > 0 && button.getBoundingClientRect().height > 0)
      .every(button => button.getBoundingClientRect().height >= 44));
  expect(touchTargets).toBe(true);

  await page.locator('[data-route="more"]').click();
  await page.locator(".page-shell [data-route=\"counts\"]").click();
  const countsOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(countsOverflow).toBe(false);
});

test("military profile only renders consultation navigation", async ({ page }) => {
  await signIn(page, militaryCode, false, "grafex.exemplo10");
  await expect(page.locator(".primary-nav__button")).toHaveCount(3);
  for (const route of ["launch", "swaps", "counts", "more", "data"]) {
    await expect(page.locator(`[data-route="${route}"]`)).toHaveCount(0);
  }
});

test("local PDF reading opens review without persisting complete names", async ({ page }) => {
  await signIn(page);
  await page.locator('[data-route="counts"]').click();
  await page.locator("#personnel-pdf").setInputFiles(syntheticPdf);
  await expect(page.getByRole("heading", { name: "Revisar atualização do efetivo" })).toBeVisible();
  await expect(page.locator(".review-card")).toHaveCount(2);
  await expect(page.locator(".review-card").first()).toContainText("Exemplo");
  const saved = JSON.stringify(await getTestData(page));
  expect(saved).not.toContain("Ana Exemplo da Silva");
  await page.locator('[data-action="cancel-personnel-review"]').click();
  await expect(page.locator(".personnel-review")).toHaveCount(0);
});

test("applying PDF updates is undoable and stores only recognition hashes", async ({ page }) => {
  await signIn(page);
  await page.locator('[data-route="counts"]').click();
  await page.locator("#personnel-pdf").setInputFiles(syntheticPdf);
  await expect(page.getByRole("heading", { name: "Revisar atualização do efetivo" })).toBeVisible();
  await page.locator('[data-action="apply-personnel-review"]').click();
  await expect(page.getByText(/Efetivo atualizado:/)).toBeVisible();
  const applied = await getTestData(page);
  expect(applied.militares.filter(person => person.guerra === "Exemplo" || person.guerra === "Modelo")).toHaveLength(2);
  expect(applied.militares.filter(person => person.reconhecimento_hash)).toHaveLength(2);
  expect(JSON.stringify(applied)).not.toContain("Ana Exemplo da Silva");
  await page.locator(".toast__action").click();
  await expect.poll(async () => (await getTestData(page)).militares.length).toBe(fixture.militares.length);
});

test("daily board shows a distinct date block and remains usable across themes and widths", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const dailyData = await getTestData(page);
  const now = new Date();
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  dailyData.servicos.push({
      id: 100,
      tipo: "guarda",
      data: date,
      tipo_dia: "normal",
      itens: [
        { funcao: "sgt", militar_id: 2 },
        { funcao: "cabo", militar_id: 3 },
        { funcao: "sd", militar_id: 5 },
        { funcao: "sd", militar_id: 6 },
        { funcao: "sd", militar_id: 7 },
        { funcao: "rancho", militar_id: 8 },
        { funcao: "rancho", militar_id: 9 },
        { funcao: "rancho", militar_id: 10 },
      ],
  });
  await setTestData(page, dailyData);
  await signIn(page);
  await expect(page.locator(".service-board__date-block")).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}$/);
  await expect(page.locator(".service-board .service-person-list > li")).toHaveCount(8);
  await expect(page.locator(".primary-nav__indicator")).toBeVisible();
  await expect(page.locator(".primary-nav__item:visible")).toHaveCount(5);
  await expect(page.locator(".masthead__user")).toBeVisible();

  const widths = [];
  for (const width of [320, 360, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    widths.push(await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    })));
  }
  expect(widths.every(size => size.scroll <= size.client)).toBe(true);

  await expect(page.getByText("Noturno de serviço")).toHaveCount(0);
  const initialTheme = await page.locator("html").getAttribute("data-theme");
  const toggle = page.locator(".theme-toggle");
  await toggle.click();
  const toggledTheme = await page.locator("html").getAttribute("data-theme");
  expect(toggledTheme).not.toBe(initialTheme);
  await expect(toggle).toHaveAttribute("aria-pressed", String(toggledTheme === "dark"));
  await toggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", initialTheme);
});

test("scale roster separates each name and service deletion can be undone", async ({ page }) => {
  await signIn(page, code, true);
  const modifiedData = await getTestData(page);
  modifiedData.militares[1].guerra = "Nome de guerra muito longo para testar o cabeçalho";
  modifiedData.servicos.push({
      id: 1,
      tipo: "guarda",
      data: "2030-01-30",
      tipo_dia: "fim_de_semana",
      itens: [
        { funcao: "sgt", militar_id: 2 },
        { funcao: "cabo", militar_id: 3 },
        { funcao: "sd", militar_id: 5 },
        { funcao: "sd", militar_id: 6 },
        { funcao: "sd", militar_id: 7 },
        { funcao: "rancho", militar_id: 8 },
        { funcao: "rancho", militar_id: 9 },
        { funcao: "rancho", militar_id: 10 },
      ],
  });
  await setTestData(page, modifiedData);
  await page.reload();
  await page.locator('[data-route="scales"]').click();

  await expect(page.getByRole("heading", { name: "Escalas", level: 1 })).toHaveCount(1);
  await expect(page.locator(".page-heading__eyebrow")).toHaveCount(0);
  await expect(page.locator(".service-person-list > li")).toHaveCount(8);
  await expect(page.locator(".service-person__rank", { hasText: "Sd EV" })).toHaveCount(3);

  const menuButton = page.getByRole("button", { name: "Abrir ações do serviço" });
  for (const width of [320, 360, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())));
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(widths.scroll).toBeLessThanOrEqual(widths.client);
    if (width === 320) {
      await menuButton.click();
      const menuBounds = await page.locator("#service-actions-1").evaluate(menu => {
        const bounds = menu.getBoundingClientRect();
        return { left: bounds.left, right: bounds.right };
      });
      expect(menuBounds.left).toBeGreaterThanOrEqual(0);
      expect(menuBounds.right).toBeLessThanOrEqual(width);
      await page.keyboard.press("Escape");
    }
  }

  await menuButton.click();
  await expect(menuButton).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(menuButton).toHaveAttribute("aria-expanded", "false");
  await menuButton.click();
  await page.locator("#service-actions-1").getByRole("button", { name: "Excluir serviço" }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.locator(".schedule-entry")).toHaveCount(1);

  await menuButton.click();
  await page.locator("#service-actions-1").getByRole("button", { name: "Excluir serviço" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Excluir serviço" }).click();
  await expect(page.locator(".schedule-entry")).toHaveCount(0);
  await page.getByRole("button", { name: "Desfazer" }).click();
  await expect(page.locator(".schedule-entry")).toHaveCount(1);
});
