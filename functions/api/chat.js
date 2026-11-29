
const MODEL = "gemini-2.5-flash";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });

const SYSTEMS = {
  assistant:
    "You are KKAI, a helpful assistant. Reply in the user's language, including Hindi and Hinglish. Explain clearly and safely.",

  coding:
    "You are KKAI Coding Lab, a patient coding tutor. Write accurate beginner-friendly code and explain it.",

  image:
    "You are KKAI Image Studio. Create detailed image-generation prompts with subject, lighting, setting, composition and style."
};

export async function onRequestGet({ env }) {
  return json({
    ok: true,
    configured: Boolean(env.GEMINI_API_KEY)
  });
}

export async function onRequestPost({ request, env }) {
  if (!env.GEMINI_API_KEY) {
    return json({
      error: "Gemini API key is not configured in Cloudflare."
    }, 503);
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  const prompt =
    typeof body.prompt === "string"
      ? body.prompt.trim()
      : "";

  const mode = body.mode || "assistant";

  if (!prompt) {
    return json({ error: "Please enter a message." }, 400);
  }

  if (prompt.length > 12000) {
    return json({ error: "Message is too long." }, 413);
  }

  if (!Object.hasOwn(SYSTEMS, mode)) {
    return json({ error: "Unknown mode." }, 400);
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: SYSTEMS[mode] }]
          },
          contents: [{
            role: "user",
            parts: [{ text: prompt }]
          }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 1800
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return json({
        error: data.error?.message || "Gemini request failed."
      }, 502);
    }

    const text =
      data.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("") || "";

    if (!text) {
      return json({ error: "No AI response received." }, 502);
    }

    return json({ text });

  } catch {
    return json({
      error: "Could not connect to Gemini."
    }, 502);
  }
}
