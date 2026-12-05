import { readFile, writeFile } from "node:fs/promises";

const entry = new URL("../nucleo/regras.js", import.meta.url);
const source = await readFile(entry, "utf8");
if (source.trim() !== 'export * from "../js/domain.js";') {
  throw new Error("Entrada do núcleo mudou; revise o empacotamento Apps Script.");
}
const domain = await readFile(new URL("../js/domain.js", import.meta.url), "utf8");
const bundled = domain.replace(/^export (?=(?:const|function)\s)/gm, "");
if (/^\s*(?:import|export)\b/m.test(bundled)) {
  throw new Error("O núcleo contém módulos não suportados pelo empacotamento Apps Script.");
}
const target = new URL("../apps-script/Nucleo.gs", import.meta.url);
const output = `// Gerado por npm run build:gas. Edite js/domain.js, não este arquivo.\n${bundled}`;
const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");
if (/<\/style/i.test(css)) throw new Error("O CSS contém um fechamento incompatível com HtmlService.");
const fontPath = "./assets/fonts/BarlowSemiCondensed-Bold.ttf";
if (!css.includes(`url("${fontPath}")`)) throw new Error("Fonte da interface não encontrada no CSS.");
const font = await readFile(new URL(`../${fontPath}`, import.meta.url));
const gasCss = css.replace(`url("${fontPath}")`, `url("data:font/ttf;base64,${font.toString("base64")}")`);
if ([...gasCss.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gi)].some(match => !match[2].startsWith("data:"))) {
  throw new Error("O CSS contém recurso que não está incorporado.");
}
const styleTarget = new URL("../apps-script/estilo.html", import.meta.url);
const styleOutput = `<!-- Gerado por npm run build:gas a partir de styles.css. -->\n<style>\n${gasCss}\n</style>\n`;
if (process.argv[2] === "--check") {
  if (await readFile(target, "utf8") !== output) throw new Error("Núcleo Apps Script desatualizado; execute npm run build:gas.");
  if (await readFile(styleTarget, "utf8") !== styleOutput) throw new Error("Estilo Apps Script desatualizado; execute npm run build:gas.");
  console.log("Núcleo e estilo Apps Script atualizados.");
} else {
  await writeFile(target, output, "utf8");
  await writeFile(styleTarget, styleOutput, "utf8");
  console.log("Núcleo e estilo Apps Script gerados.");
}
