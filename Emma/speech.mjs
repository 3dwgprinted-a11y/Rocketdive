export function chunks(text) {
  const clean = String(text)
    .replace(/https?:\/\/\S+/g, " link ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 5000);
  const parts = [];
  let rest = clean;
  while (rest) {
    const limit = parts.length ? 180 : 100;
    const sentence = rest.match(/^.{1,180}?[.!?](?=\s|$)/u);
    let end = sentence && sentence[0].length <= limit ? sentence[0].length : 0;
    if (!end && rest.length <= limit) end = rest.length;
    if (!end) {
      const window = rest.slice(0, limit + 1);
      const pause = Math.max(window.lastIndexOf(", "), window.lastIndexOf("; "));
      end = pause >= 35 ? pause + 1 : window.lastIndexOf(" ");
      if (end <= 0) end = limit;
    }
    parts.push(rest.slice(0, end).trim());
    rest = rest.slice(end).trimStart();
  }
  return parts;
}
export function wav(samples, rate = 24000) {
  const b = Buffer.alloc(44 + 2 * samples.length);
  b.write("RIFF");
  b.writeUInt32LE(b.length - 8, 4);
  b.write("WAVEfmt ", 8);
  for (const [i, n] of [
    [16, 16],
    [24, rate],
    [28, rate * 2],
    [40, b.length - 44],
  ])
    b.writeUInt32LE(n, i);
  for (const [i, n] of [
    [20, 1],
    [22, 1],
    [32, 2],
    [34, 16],
  ])
    b.writeUInt16LE(n, i);
  b.write("data", 36);
  samples.forEach((n, i) =>
    b.writeInt16LE(
      Math.round(Math.min(1, Math.max(-1, n)) * 32767),
      44 + i * 2,
    ),
  );
  return b;
}
export function speaker(generate, play, stopAudio, report) {
  let ticket = 0,
    queue = Promise.resolve();
  function stop() {
    ticket++;
    stopAudio();
  }
  function say(text) {
    stop();
    const id = ticket;
    queue = queue
      .then(async () => {
        const parts = chunks(text);
        if (!parts.length || id !== ticket) return;
        // Resolve errors as values so prefetch cannot reject unhandled.
        const prepare = (part) =>
          Promise.resolve().then(() => generate(part)).then(
            (sound) => ({ sound }),
            (error) => ({ error }),
          );
        let next = prepare(parts[0]);
        for (let i = 0; i < parts.length; i++) {
          const result = await next;
          if (id !== ticket) return;
          if (result.error) throw result.error;
          const playing = play(result.sound);
          next = i + 1 < parts.length ? prepare(parts[i + 1]) : null;
          try {
            await playing;
          } finally {
            if (id !== ticket && next) await next;
          }
          if (id !== ticket) return;
        }
      })
      .catch(report);
    return queue;
  }
  return { say, stop };
}
