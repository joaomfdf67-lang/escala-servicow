const status = document.querySelector("#service-status");
const checkButton = document.querySelector("#check-status");

async function checkStatus() {
  status.textContent = "Verificando disponibilidade…";
  checkButton.disabled = true;
  try {
    const response = await fetch("/api/saude", { cache: "no-store", headers: { Accept: "application/json" } });
    const result = await response.json();
    status.textContent = response.ok && result.status === "ok"
      ? "Serviço disponível."
      : "Serviço indisponível. Tente novamente mais tarde.";
    status.dataset.state = response.ok && result.status === "ok" ? "online" : "offline";
  } catch {
    status.textContent = "Não foi possível verificar o serviço. Verifique a conexão.";
    status.dataset.state = "offline";
  } finally {
    checkButton.disabled = false;
  }
}

checkButton.addEventListener("click", checkStatus);
checkStatus();
