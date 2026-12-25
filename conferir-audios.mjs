// Transcreve os áudios e mostra os que não dizem o número certo.
import fs from "node:fs";
import path from "node:path";
const PASTA = import.meta.dirname, A = path.join(PASTA, "audios");
const chave = fs.readFileSync(path.join(PASTA, ".chave-gemini"), "utf8").trim();
const textos = JSON.parse(fs.readFileSync(path.join(A, "textos.json"), "utf8"));
const ids = (process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(textos)).filter(i => fs.existsSync(path.join(A, i + ".wav")));
const lotes = []; while (ids.length) lotes.push(ids.splice(0, 15));
const res = {};
await Promise.all(lotes.map(async l => {
  const parts = [{ text: "Transcreva literalmente, em português, cada áudio a seguir, separadamente. Não complete nem corrija frases cortadas. Escreva números com algarismos. Responda só um array JSON de strings, na mesma ordem, com um item por áudio." }];
  l.forEach((id, k) => parts.push({ text: `Áudio ${k + 1}:` }, { inlineData: { mimeType: "audio/wav", data: fs.readFileSync(path.join(A, id + ".wav")).toString("base64") } }));
  for (const modelo of ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, { method: "POST",
      headers: { "x-goog-api-key": chave, "Content-Type": "application/json" }, signal: AbortSignal.timeout(25000),
      body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseMimeType: "application/json" } }) }).catch(e => ({ ok: false, status: e.message }));
    if (!r.ok) { console.log(modelo, r.status); continue; }
    const t = JSON.parse((await r.json()).candidates[0].content.parts.map(p => p.text || "").join(""));
    if (t.length === l.length) { l.forEach((id, k) => res[id] = t[k]); return; }
  }
}));
for (const [id, t] of Object.entries(res)) {
  const n = +id, ruim = n ? !(t.match(/\d+/g) || []).includes(id) : false;
  console.log(ruim ? "XX" : "ok", id, "|", t);
}
console.log("sem transcrição:", Object.keys(textos).filter(i => !res[i]).join(" ") || "nenhum");
