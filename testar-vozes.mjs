// Cria 3 vozes de personagem no Gemini e grava uma amostra de cada em vozes-teste/
// Uso: node testar-vozes.mjs   (pede a chave na primeira vez)
import fs from "node:fs";
import path from "node:path";

const PASTA = import.meta.dirname;
const ARQ_CHAVE = path.join(PASTA, ".chave-gemini");
const SAIDA = path.join(PASTA, "vozes-teste");
const API = process.env.GEMINI_URL || "https://generativelanguage.googleapis.com/v1beta";
const MODELO = "gemini-3.8-flash-tts";

const PERSONAGENS = [
  { id: "rodeio", nome: "Locutor de rodeio", gender: "male",
    voz: "Locutor de rodeio brasileiro de uns 45 anos, sotaque caipira do interior de São Paulo, voz grave e potente, exagerado e engraçado, estica as vogais e vibra com tudo.",
    texto: "Seguuura, peão! Letra bê, número sete! Bê, sete! Olha os dois patinhos na lagoa: letra i, vinte e dois! I, vinte e dois! E agora a última da boiada: letra ó, setenta e cinco! Ó, setenta e cinco!" },
  { id: "narrador", nome: "Narrador de futebol", gender: "male",
    voz: "Narrador de futebol de rádio antigo, brasileiro de uns 60 anos, sotaque carioca, voz cheia e metálica, fala muito rápido, dramático e exagerado.",
    texto: "Olha o lance! Letra bê, número sete! Bê, sete! Tabelinha dos patinhos: letra i, vinte e dois! I, vinte e dois! Bateu, é gooool! Letra ó, setenta e cinco! Ó, setenta e cinco!" },
  { id: "vovo", nome: "Vovó fofoqueira", gender: "female",
    voz: "Vovó brasileira de uns 80 anos, sotaque mineiro do interior, voz fininha e tremida, fofoqueira, carinhosa e muito engraçada.",
    texto: "Ô meu fio, presta atenção: letra bê, número sete! Bê, sete. Ai, que gracinha, dois patinhos na lagoa: letra i, vinte e dois! I, vinte e dois. Uai, esse é quase a minha idade: letra ó, setenta e cinco! Ó, setenta e cinco." },
];

const esperar = ms => new Promise(r => setTimeout(r, ms));

function pedirChave() {
  return new Promise((ok, erro) => {
    const { stdin, stdout } = process;
    if (!stdin.isTTY) return erro(new Error("Rode este comando no terminal para informar a chave."));
    stdout.write("Cole a chave do Gemini e aperte Enter (ela não aparece na tela): ");
    let chave = "";
    stdin.setRawMode(true).setEncoding("utf8").resume();
    stdin.on("data", function ouvir(pedaco) {
      for (const c of pedaco) {
        if (c === "\u0003") { stdout.write("\n"); process.exit(1); }
        if (c === "\r" || c === "\n") {
          stdin.off("data", ouvir).setRawMode(false).pause();
          stdout.write("\n");
          return ok(chave.replace(/\x1b?\[20[01]~/g, "").trim());
        }
        chave = c === "\b" || c === "\x7f" ? chave.slice(0, -1) : chave + c;
      }
    });
  });
}

let chave;
async function chamar(rota, corpo) {
  for (let tentativa = 1; ; tentativa++) {
    const r = await fetch(`${API}/${rota}`, { method: "POST",
      headers: { "x-goog-api-key": chave, "Content-Type": "application/json" },
      body: JSON.stringify(corpo), signal: AbortSignal.timeout(120000) });
    if (r.ok) return r.json();
    const erro = await r.json().catch(() => ({}));
    if ((r.status === 429 || r.status >= 500) && tentativa < 3) {
      console.log(`  serviço ocupado ou limite por minuto (${r.status}); tentando de novo em 30 s...`);
      await esperar(30000);
      continue;
    }
    throw new Error(`${r.status}: ${erro.error?.message || r.statusText}`);
  }
}

async function gerar(p) {
  const voz = await chamar("voices", { store: true, voice: { model: MODELO, type: "prompted",
    display_name: `Bingo - ${p.nome}`, gender: p.gender, language_code: "pt-BR", prompted: { input: p.voz } } });
  const fala = await chamar("interactions", { model: MODELO,
    input: [{ type: "user_input", content: [{ type: "text", text: p.texto,
      annotations: [{ type: "speech_metadata", style: "very excited and funny" }] }] }],
    response_format: { type: "audio" }, generation_config: { speech_config: [{ voice: voz.id }] } });
  const audio = (fala.steps || []).filter(s => s.type === "model_output")
    .flatMap(s => s.content || []).filter(c => c.type === "audio").at(-1);
  if (!audio?.data) throw new Error("o Gemini respondeu sem áudio");
  fs.writeFileSync(path.join(SAIDA, p.id + ".wav"), Buffer.from(audio.data, "base64"));
  return voz.id;
}

try {
  const guardada = fs.existsSync(ARQ_CHAVE);
  chave = guardada ? fs.readFileSync(ARQ_CHAVE, "utf8").trim() : await pedirChave();
  if (!chave) throw new Error("nenhuma chave informada");
  fs.mkdirSync(SAIDA, { recursive: true });
  const prontas = {};
  for (const p of PERSONAGENS) {
    console.log(`Criando: ${p.nome}...`);
    try {
      prontas[p.id] = await gerar(p);
      if (!fs.existsSync(ARQ_CHAVE)) fs.writeFileSync(ARQ_CHAVE, chave);
      console.log("  pronto");
    } catch (e) {
      console.log("  falhou:", e.message);
      if (/^40[013]/.test(e.message)) break;   // chave ou pedido inválido: não adianta insistir
    }
  }
  const feitas = PERSONAGENS.filter(p => prontas[p.id]);
  if (!feitas.length) throw new Error("nenhuma voz foi gerada");
  fs.writeFileSync(path.join(SAIDA, "vozes.json"), JSON.stringify(prontas, null, 2));
  fs.writeFileSync(path.join(SAIDA, "ouvir.html"), `<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><title>Teste de vozes</title>
<style>body{font-family:"Segoe UI",sans-serif;background:#343838;color:#fff;max-width:560px;margin:8vh auto;padding:0 20px}
h2{color:#00dffc;margin:32px 0 10px}audio{width:100%}</style><h1>Qual voz fica no bingo?</h1>
${feitas.map(p => `<h2>${p.nome}</h2><audio controls src="${p.id}.wav"></audio>`).join("\n")}</html>`);
  console.log(`\n${feitas.length} de ${PERSONAGENS.length} vozes prontas. Abra vozes-teste/ouvir.html para escutar.`);
} catch (e) {
  console.error("Não deu certo:", e.message);
  process.exitCode = 1;
}
