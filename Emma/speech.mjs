export function chunks(text) {
  return (
    String(text)
      .replace(/https?:\/\/\S+/g, " link ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 5000)
      .match(/.{1,200}(?:[.!?] |$)|.{1,200}(?: |$)|.{1,200}/gu) || []
  );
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
        for (const part of chunks(text)) {
          if (id !== ticket) return;
          const sound = await generate(part.trim());
          if (id !== ticket) return;
          await play(sound);
        }
      })
      .catch(report);
    return queue;
  }
  return { say, stop };
}
