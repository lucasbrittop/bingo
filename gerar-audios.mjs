// Gera os áudios do bingo em audios/ com as vozes criadas pelo testar-vozes.mjs.
// Uso: node gerar-audios.mjs            gera só o que falta
//      node gerar-audios.mjs 22 vovo3   refaz esses
import fs from "node:fs";
import path from "node:path";

const PASTA = import.meta.dirname;
const SAIDA = path.join(PASTA, "audios");
const chave = fs.readFileSync(path.join(PASTA, ".chave-gemini"), "utf8").trim();
const vozes = JSON.parse(fs.readFileSync(path.join(PASTA, "vozes-teste", "vozes.json"), "utf8"));

const UNI = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze",
  "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZ = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta"];
const extenso = n => n < 20 ? UNI[n] : DEZ[Math.floor(n / 10)] + (n % 10 ? " e " + UNI[n % 10] : "");
const letra = n => ["bê", "i", "ene", "gê", "ó"][Math.floor((n - 1) / 15)];

const BORDOES = {
  1: "Abriu a porteira", 3: "Três é demais", 5: "Bate aqui a mão cheia", 6: "Meia dúzia de ovo caipira",
  7: "Conta de mentiroso", 8: "Comeu biscoito", 10: "É a camisa do craque", 11: "Um atrás do outro",
  12: "Uma dúzia certinha", 13: "Olha o azar, bate na madeira", 15: "Vai ter valsa, é debutante",
  18: "Já pode tirar carteira", 20: "Vintão no bolso", 22: "Dois patinhos na lagoa", 24: "Véspera de Natal",
  25: "É Natal, minha gente", 28: "Fevereiro acabou", 30: "Os trinta chegaram, o joelho estalou", 31: "Estoura a champanhe",
  33: "Diga trinta e três pro doutor", 36: "Tá com febre não, tá normal", 38: "Agora sim, tá com febre",
  40: "Chegou nos quarentão", 44: "Quá quá, quá quá", 45: "Fim do primeiro tempo", 48: "Dois dias sem dormir",
  50: "Meio século de estrada", 51: "Essa é uma boa ideia", 55: "Dois barrigudinhos", 60: "Uma hora certinha",
  65: "Fila preferencial", 66: "Meia meia, um par de meia", 69: "Um pra cima, outro pra baixo",
  70: "Setentão com corpinho de vinte", 75: "É a idade da dona Silze, mas não conta pra ela",
};

const ITENS = [];
for (let n = 1; n <= 75; n++) ITENS.push({ id: String(n), voz: vozes.rodeio, texto: BORDOES[n]
  ? `${BORDOES[n]}! Letra ${letra(n)}, ${extenso(n)}!`
  : `Letra ${letra(n)}, ${extenso(n)}! ${extenso(n)[0].toUpperCase() + extenso(n).slice(1)}!` });
["Biiiiiingoooooo!", "É bingo, é bingo, é bingoooooo!", "Olha o biiiiingo, minha gente!"]
  .forEach((texto, i) => ITENS.push({ id: "bingo" + (i + 1), voz: vozes.narrador, texto }));
[
  "Gente, alguém roubou o perfume da dona Silze! Pode devolver, que eu tô sentindo o cheiro daqui!",
  "Ih, alguém vai sair daqui com o perfume da dona Silze, hein!",
  "A dona Silze tá quietinha demais ali no canto... Isso aí tá aprontando, meu fio!",
  "Confere essa cartela direitinho, que eu conheço essa família!",
  "Uai, mas já? Eu nem achei meus óculos ainda!",
  "Ganhou, né? Mas pra me ligar no domingo, ninguém lembra!",
  "Esse aí marcou com feijão e comeu metade no caminho!",
  "Se for mentira, vai lavar a louça da ceia todinha!",
  "Faltava só um número pra mim! Eu falo isso tem quarenta anos!",
  "Não espalha não, mas eu vi gente espiando a cartela do vizinho!",
].forEach((texto, i) => ITENS.push({ id: "vovo" + (i + 1), voz: vozes.vovo, texto }));

// O uso gratuito permite poucos pedidos por dia: cada pedido leva várias frases
// separadas por pausas longas, e o áudio é cortado nessas pausas.
const POR_LOTE = 9;
const MODELO = process.env.MODELO || "gemini-3.8-flash-lite-tts";
const LOTES = path.join(SAIDA, "lotes");

async function pedir(lote) {
  const r = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", { method: "POST",
    headers: { "x-goog-api-key": chave, "Content-Type": "application/json" }, signal: AbortSignal.timeout(110000),
    body: JSON.stringify({ model: MODELO,
      input: [{ type: "user_input", content: [{ type: "text",
        text: lote.map(i => i.texto).join("\n\n<long pause> <long pause>\n\n"),
        annotations: [{ type: "speech_metadata", style: "excited, funny, speaking fast" }] }] }],
      response_format: { type: "audio" }, generation_config: { speech_config: [{ voice: lote[0].voz }] } }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${r.status}: ${j.error?.message || r.statusText}`);
  const audio = (j.steps || []).filter(s => s.type === "model_output")
    .flatMap(s => s.content || []).filter(c => c.type === "audio").at(-1);
  if (!audio?.data) throw new Error("resposta sem áudio");
  return Buffer.from(audio.data, "base64");
}

function wav(pcm) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(24000, 24); h.writeUInt32LE(48000, 28);
  h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

// corta nas pausas longas, preferindo cortes em que cada trecho dura o esperado para o seu texto
function cortar(arquivo, textos) {
  const pcm = arquivo.subarray(arquivo.indexOf("data") + 8);
  const Q = 480, n = Math.floor(pcm.length / Q);            // quadros de 10 ms
  const vol = Array.from({ length: n }, (_, q) => {
    let soma = 0;
    for (let i = 0; i < Q; i += 2) soma += pcm.readInt16LE(q * Q + i) ** 2;
    return Math.sqrt(soma / (Q / 2));
  });
  const limite = Math.max(...vol) * 0.02;
  const com = vol.map((v, i) => v > limite ? i : -1).filter(i => i >= 0);
  const pausas = [];
  for (let i = 1; i < com.length; i++) if (com[i] - com[i - 1] > 40) pausas.push({ de: com[i - 1], ate: com[i], t: com[i] - com[i - 1] });
  const N = textos.length, P = pausas.length;
  if (P < N - 1) return null;
  const letras = textos.reduce((s, t) => s + t.length, 0);
  const maiores = pausas.map(p => p.t).sort((a, b) => b - a).slice(0, N - 1).reduce((s, t) => s + t, 0);
  const falado = com.at(-1) - com[0] - maiores;
  // melhor[k][j]: melhor nota com os k primeiros textos terminando na pausa j (P = fim do áudio)
  const melhor = Array.from({ length: N + 1 }, () => Array(P + 1).fill(null));
  for (let k = 1; k <= N; k++) for (let j = 0; j <= P; j++) {
    if ((k === N) !== (j === P)) continue;
    const fim = j === P ? com.at(-1) : pausas[j].de, esperado = falado * textos[k - 1].length / letras;
    const nota = ini => (j === P ? 0 : pausas[j].t / 100) - 3 * ((fim - ini) / esperado - 1) ** 2;
    if (k === 1) { melhor[k][j] = { v: nota(com[0]), ant: null, j }; continue; }
    for (let i = 0; i < j; i++) {
      const a = melhor[k - 1][i];
      if (a && (!melhor[k][j] || a.v + nota(pausas[i].ate) > melhor[k][j].v)) melhor[k][j] = { v: a.v + nota(pausas[i].ate), ant: a, j };
    }
  }
  const usadas = [];
  for (let m = melhor[N][P]?.ant; m; m = m.ant) usadas.push(pausas[m.j]);
  if (usadas.length !== N - 1) return null;
  usadas.sort((a, b) => a.de - b.de);
  const ini = [com[0], ...usadas.map(p => p.ate)], fim = [...usadas.map(p => p.de), com.at(-1)];
  return ini.map((a, k) => wav(pcm.subarray(Math.max(0, a - 4) * Q, Math.min(n, fim[k] + 12) * Q)));
}

fs.mkdirSync(LOTES, { recursive: true });
fs.writeFileSync(path.join(SAIDA, "textos.json"), JSON.stringify(Object.fromEntries(ITENS.map(i => [i.id, i.texto])), null, 1));
const refazer = process.argv.slice(2);
const fila = ITENS.filter(i => refazer.length ? refazer.includes(i.id) : !fs.existsSync(path.join(SAIDA, i.id + ".wav")));
const lotes = [];
for (const voz of new Set(fila.map(i => i.voz))) {
  const meus = fila.filter(i => i.voz === voz);
  while (meus.length) lotes.push(meus.splice(0, POR_LOTE));
}
await Promise.all(lotes.slice(0, +process.env.MAX || 99).map(async lote => {
  const nome = `${lote[0].id}-${lote.at(-1).id}`;
  try {
    const guardado = path.join(LOTES, nome + ".wav");
    const bruto = !refazer.length && fs.existsSync(guardado) ? fs.readFileSync(guardado) : await pedir(lote);
    fs.writeFileSync(guardado, bruto);
    console.log(`lote ${nome}:`);
    const partes = cortar(bruto, lote.map(i => i.texto));
    if (!partes) return console.log(`  não deu para cortar com segurança`);
    partes.forEach((p, k) => fs.writeFileSync(path.join(SAIDA, lote[k].id + ".wav"), p));
    console.log(`  ok, ${partes.length} frases: ${partes.map(p => (p.length / 48000).toFixed(1)).join(" ")} s`);
  } catch (e) { console.log(`lote ${nome} falhou: ${e.message.slice(0, 260)}`); }
}));
