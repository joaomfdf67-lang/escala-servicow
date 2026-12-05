function incluir_(nome) {
  return HtmlService.createHtmlOutputFromFile(nome).getContent();
}

function doGet() {
  return HtmlService.createTemplateFromFile("index").evaluate()
    .setTitle("Escala de serviço")
    .addMetaTag("viewport", "width=device-width, initial-scale=1, viewport-fit=cover");
}
