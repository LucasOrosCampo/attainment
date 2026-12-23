// Loaded only by the package smoke test. Never sends a request to OpenAI.
const send = globalThis.fetch;
globalThis.fetch = async (target, options) => {
  if (String(target) !== "https://api.openai.com/v1/chat/completions") return send(target, options);
  if (new Headers(options?.headers).get("authorization") !== "Bearer sk-attainment-test-api") {
    return Response.json({ error: { code: "invalid_api_key" } }, { status: 401 });
  }
  const { messages, model, store } = JSON.parse(options.body);
  const quote = "El corazón impulsa la sangre por dos circuitos.";
  if (model !== "gpt-4o-mini" || store !== false || !messages[1].content.includes(quote)) {
    return Response.json({ error: { code: "invalid_request" } }, { status: 400 });
  }
  const sources = JSON.parse(messages[1].content);
  if (sources.length !== 1 || sources[0].page !== 1) return new Response(null, { status: 400 });
  const item = messages[0].content.includes("Añade solo front")
    ? { front: "¿Por cuántos circuitos pasa la sangre?", back: "Dos.", page: 1, quote }
    : { question: "¿Cuántos circuitos se describen?", options: ["Uno", "Dos", "Tres", "Cuatro"],
      correct: 1, explanation: "El texto describe dos circuitos.", page: 1, quote };
  return Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ items: [item] }) } }] });
};
