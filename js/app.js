"use strict";
const $ = (id) => document.getElementById(id),
  N = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"],
  ES = [
    "Do",
    "Do sostenido",
    "Re",
    "Re sostenido",
    "Mi",
    "Fa",
    "Fa sostenido",
    "Sol",
    "Sol sostenido",
    "La",
    "La sostenido",
    "Si",
  ];
const tunings = { E: [64, 59, 55, 50, 45, 40], D: [62, 57, 53, 48, 43, 38] };
const pc = (m) => ((m % 12) + 12) % 12,
  name = (m) => N[pc(m)] + (Math.floor(m / 12) - 1),
  hz = (m) => 440 * 2 ** ((m - 69) / 12),
  midi = (f) => 69 + 12 * Math.log2(f / 440);

// Diferencia media normalizada acumulativa de YIN; ventana de comparación fija e interpolación.
function yin(x, sr) {
  let min = Math.floor(sr / 750),
    max = Math.min(Math.ceil(sr / 60), Math.floor(x.length / 2) - 1),
    w = x.length - max;
  let d = new Float64Array(max + 1),
    sum = 0;
  d[0] = 1;
  for (let t = 1; t <= max; t++) {
    let v = 0;
    for (let j = 0; j < w; j++) {
      let a = x[j] - x[j + t];
      v += a * a;
    }
    sum += v;
    d[t] = sum > 0 ? (v * t) / sum : 1;
  }
  let t = min;
  for (; t < max; t++) {
    if (d[t] < 0.15) {
      while (t + 1 <= max && d[t + 1] < d[t]) t++;
      break;
    }
  }
  if (t >= max || d[t] > 0.15) return null;
  let a = d[t - 1],
    b = d[t],
    c = d[t + 1],
    den = a - 2 * b + c,
    delta = den ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0;
  return { f: sr / (t + delta), confidence: 1 - b };
}
let source = null,
  splitter = null,
  scanning = false;
let challenge = { p: 9, s: 3 },
  revealed = false,
  correct = 0,
  wrong = 0,
  skipped = 0,
  ctx = null,
  stream = null,
  analyser = null,
  buffer = null,
  raf = 0,
  running = false,
  starting = false,
  lastFrame = 0,
  stable = [],
  locked = false,
  quiet = 0,
  advance = false;
function positions(p = challenge.p) {
  return tunings[$("tuning").value]
    .flatMap((base, s) =>
      Array.from({ length: 13 }, (_, f) => ({ s, f, m: base + f })),
    )
    .filter(
      (x) =>
        pc(x.m) === p && ($("mode").value === "any" || x.s === challenge.s),
    );
}
function status(s, cl = "") {
  let type = cl === "good" ? "success" : cl === "bad" ? "danger" : "secondary";
  $("status").textContent = s;
  $("status").className = `alert alert-${type} mb-3`;
}
function render() {
  let p = challenge.p;
  $("target").textContent = N[p];
  $("prompt").textContent =
    ES[p] +
    ($("mode").value === "string"
      ? " · " + (challenge.s + 1) + "ª cuerda"
      : " · cualquier cuerda");
  $("correct").textContent = correct;
  $("wrong").textContent = wrong;
  $("skipped").textContent = skipped;
  $("answer").classList.toggle("d-none", !revealed);
  $("hint").textContent = revealed ? "Ocultar solución" : "Ver solución";
  let pos = positions();
  $("answer").textContent = pos
    .map(
      (x) =>
        `${x.s + 1}ª cuerda, ${x.f === 0 ? "al aire" : "traste " + x.f} (${name(x.m)})`,
    )
    .join(" · ");
  let el = $("fret");
  el.replaceChildren();
  function cell(t, cl) {
    let d = document.createElement("div");
    d.className = "cell " + cl;
    d.textContent = t;
    el.append(d);
  }
  cell("", "head");
  for (let f = 0; f <= 12; f++) cell(f, "head");
  tunings[$("tuning").value].forEach((base, s) => {
    cell(`${s + 1}·${N[pc(base)]}`, "string");
    for (let f = 0; f <= 12; f++) {
      let hit = revealed && pos.some((x) => x.s === s && x.f === f);
      cell(hit ? N[p] : "", `${f === 0 ? "open " : ""}${hit ? "hit" : ""}`);
    }
  });
  let t = +$("tol").value;
  $("tolVal").textContent = `±${t} cents`;
  $("band").style.left = 50 - t + "%";
  $("band").style.width = 2 * t + "%";
}
function next() {
  let opts =
    $("pool").value === "natural"
      ? [0, 2, 4, 5, 7, 9, 11]
      : Array.from({ length: 12 }, (_, i) => i);
  let p = opts.filter((x) => x !== challenge.p);
  challenge = {
    p: p[Math.floor(Math.random() * p.length)],
    s: Math.floor(Math.random() * 6),
  };
  revealed = false;
  stable = [];
  advance = false;
  render();
  status(
    running ? "Escuchando…" : "Activa la entrada de audio para practicar.",
  );
}
function clearRead() {
  $("detected").textContent = "—";
  $("freq").textContent = "—";
  $("cents").textContent = "—";
  $("needle").style.display = "none";
}
function process(t) {
  if (!running) return;
  raf = requestAnimationFrame(process);
  if (t - lastFrame < 85) return;
  lastFrame = t;
  analyser.getFloatTimeDomainData(buffer);
  let rms = Math.sqrt(buffer.reduce((a, v) => a + v * v, 0) / buffer.length);
  let peak = 0;
  for (let v of buffer) peak = Math.max(peak, Math.abs(v));
  let db = 20 * Math.log10(Math.max(rms, 1e-6)),
    level = $("level");
  $("db").textContent = db.toFixed(1) + " dBFS";
  level.style.width = Math.max(0, Math.min(100, ((db + 60) / 60) * 100)) + "%";
  level.classList.toggle("bg-danger", peak >= 0.98);
  level.classList.toggle("bg-success", peak < 0.98);
  $("clip").textContent =
    peak >= 0.98
      ? "Saturación: reduce la ganancia"
      : rms < +$("sensitivity").value
        ? "Señal baja / silencio"
        : "Señal presente";
  if (rms < +$("sensitivity").value) {
    quiet++;
    stable = [];
    if (quiet >= 3) {
      if (advance) {
        next();
      }
      locked = false;
      clearRead();
    }
    return;
  }
  quiet = 0;
  let out = yin(buffer, ctx.sampleRate);
  if (!out) {
    stable = [];
    return;
  }
  let m = midi(out.f),
    nearest = Math.round(m),
    c = (m - nearest) * 100;
  $("detected").textContent = name(nearest);
  $("freq").textContent = out.f.toFixed(1) + " Hz";
  $("cents").textContent = (c >= 0 ? "+" : "") + c.toFixed(0);
  $("needle").style.display = "block";
  $("needle").style.left = 50 + Math.max(-50, Math.min(50, c)) + "%";
  if (locked) return;
  stable.push(m);
  if (stable.length > 3) stable.shift();
  if (stable.length < 3 || Math.max(...stable) - Math.min(...stable) > 0.18)
    return;
  let avg = stable.reduce((a, b) => a + b, 0) / stable.length;
  let distance = Math.min(...positions().map((x) => Math.abs(avg - x.m) * 100));
  if (distance <= +$("tol").value) {
    correct++;
    advance = true;
    locked = true;
    render();
    status("¡Correcto! Silencia la cuerda para continuar.", "good");
  } else if (
    Math.abs(avg - Math.round(avg)) * 100 <= +$("tol").value &&
    positions().every((x) => x.m !== Math.round(avg))
  ) {
    wrong++;
    locked = true;
    render();
    status("Otra nota u octava. Silencia y vuelve a intentar.", "bad");
  } else {
    status(
      "Nota fuera de tolerancia. Ajusta la afinación o vuelve a tocar.",
      "bad",
    );
  }
}
function constraints() {
  let audio = {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    channelCount: { ideal: 2 },
  };
  if ($("device").value) audio.deviceId = { exact: $("device").value };
  return { audio, video: false };
}
async function listInputs(activeId) {
  let devices = await navigator.mediaDevices.enumerateDevices(),
    selected = activeId ?? $("device").value,
    select = $("device");
  select.replaceChildren(new Option("Predeterminada del sistema", ""));
  let i = 0;
  for (let d of devices.filter((d) => d.kind === "audioinput")) {
    i++;
    if (d.deviceId && d.deviceId !== "default")
      select.add(new Option(d.label || "Entrada de audio " + i, d.deviceId));
  }
  if (Array.from(select.options).some((o) => o.value === selected))
    select.value = selected;
}
function controls(disabled) {
  $("device").disabled = disabled;
  $("scan").disabled = disabled;
  $("channel").disabled = disabled;
}
$("scan").onclick = async () => {
  if (running || starting || scanning) return;
  scanning = true;
  controls(true);
  $("start").disabled = true;
  let probe;
  try {
    if (!navigator.mediaDevices?.getUserMedia)
      throw Error("Abre la página en HTTPS o localhost.");
    probe = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
      video: false,
    });
    await listInputs();
    $("micinfo").textContent =
      "Selecciona la entrada deseada y activa el audio.";
  } catch (e) {
    $("micinfo").textContent = "No se pudieron detectar entradas: " + e.message;
  } finally {
    if (probe) probe.getTracks().forEach((t) => t.stop());
    scanning = false;
    controls(false);
    $("start").disabled = false;
  }
};
async function stop() {
  running = false;
  cancelAnimationFrame(raf);
  if (stream) stream.getTracks().forEach((x) => x.stop());
  if (ctx && ctx.state !== "closed") await ctx.close();
  ctx = null;
  stream = null;
  source = null;
  splitter = null;
  controls(false);
  $("db").textContent = "—";
  $("level").style.width = "0%";
  $("clip").textContent = "Sin señal";
  locked = false;
  advance = false;
  quiet = 0;
  stable = [];
  clearRead();
  $("start").textContent = "Activar audio y comenzar";
  $("micTag").textContent = "Audio apagado";
  $("micTag").className = "badge rounded-pill text-bg-secondary";
  status("Audio detenido.");
  $("micinfo").textContent =
    "Procesamiento local. No se guarda ni se envía audio.";
}
$("start").onclick = async () => {
  if (starting || scanning) return;
  if (running) {
    await stop();
    return;
  }
  starting = true;
  $("start").disabled = true;
  controls(true);
  try {
    if (!navigator.mediaDevices?.getUserMedia)
      throw Error(
        "El navegador no permite acceder al micrófono aquí. Abre la página mediante HTTPS.",
      );
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw Error("Web Audio no disponible.");
    ctx = new AC();
    await ctx.resume();
    stream = await navigator.mediaDevices.getUserMedia(constraints());
    let track = stream.getAudioTracks()[0],
      settings = track.getSettings(),
      channel = $("channel").value;
    await listInputs().catch(() => {});
    if (channel === "1" && settings.channelCount === 1)
      throw Error("La entrada solo entrega un canal. Selecciona canal 1.");
    analyser = ctx.createAnalyser();
    analyser.fftSize = 4096;
    source = ctx.createMediaStreamSource(stream);
    if (channel === "mix") {
      source.connect(analyser);
    } else {
      splitter = ctx.createChannelSplitter(2);
      source.connect(splitter);
      splitter.connect(analyser, +channel, 0);
    }
    track.addEventListener("ended", () => {
      if (running)
        stop().then(() => {
          $("micinfo").textContent =
            "Entrada desconectada. Vuelve a seleccionar una fuente.";
        });
    });
    buffer = new Float32Array(analyser.fftSize);
    running = true;
    $("start").textContent = "Detener audio";
    $("micTag").textContent = "Audio activo";
    $("micTag").className = "badge rounded-pill text-bg-success";
    $("micinfo").textContent =
      "Entrada activa: " +
      (track.label || "entrada del sistema") +
      " · " +
      (settings.channelCount ?? "canales no informados") +
      " · " +
      ctx.sampleRate +
      " Hz. Toca notas individuales.";
    status("Escuchando…");
    raf = requestAnimationFrame(process);
  } catch (e) {
    await stop();
    $("micinfo").textContent = "No se pudo iniciar: " + e.message;
  } finally {
    starting = false;
    $("start").disabled = false;
  }
};
$("hint").onclick = () => {
  revealed = !revealed;
  render();
};
$("skip").onclick = () => {
  if (!advance) skipped++;
  next();
  locked = true;
  quiet = 0;
};
$("reset").onclick = () => {
  correct = wrong = skipped = 0;
  next();
  locked = true;
  quiet = 0;
};
$("tol").oninput = render;
["tuning", "mode", "pool"].forEach(
  (id) =>
    ($(id).onchange = () => {
      next();
      locked = true;
      quiet = 0;
    }),
);
navigator.mediaDevices?.addEventListener?.("devicechange", () => {
  if (!running && !starting && !scanning) listInputs().catch(() => {});
});
if (navigator.mediaDevices?.enumerateDevices) listInputs().catch(() => {});
window.addEventListener("pagehide", () => {
  if (stream) stream.getTracks().forEach((x) => x.stop());
});
render();
