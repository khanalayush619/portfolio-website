const TO_EMAIL   = "khanalayush619@gmail.com";
const FROM_EMAIL = "Portfolio Contact <onboarding@resend.dev>";

const rateLimitMap = new Map(); 
const MAX_MESSAGES = 2;
const ONE_DAY_MS   = 24 * 60 * 60 * 1000;

function checkRateLimit(email) {
  const now   = Date.now();
  const entry = rateLimitMap.get(email);

  if (!entry || now - entry.firstSent > ONE_DAY_MS) {
    rateLimitMap.set(email, { count: 1, firstSent: now });
    return { allowed: true, remaining: MAX_MESSAGES - 1 };
  }

  if (entry.count >= MAX_MESSAGES) {
    return { allowed: false, remaining: 0 };
  }

  entry.count += 1;
  return { allowed: true, remaining: MAX_MESSAGES - entry.count };
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Basic email format check */
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export default async function handler(req, res) {
  // Only accept POST
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { name, email, subject, message, _honey } = req.body ?? {};

  // -- Honeypot: bots fill hidden fields, real users don't
  if (_honey) {
    // Silently succeed — don't reveal the trap
    return res.status(200).json({ ok: true });
  }

  // -- Field validation --
  if (!name?.trim() || !email?.trim() || !subject?.trim() || !message?.trim()) {
    return res.status(400).json({ error: "All fields are required." });
  }

  if (!isValidEmail(email.trim())) {
    return res.status(400).json({ error: "Invalid email address." });
  }

  // -- Server-side rate limit --
  const { allowed } = checkRateLimit(email.trim().toLowerCase());
  if (!allowed) {
    return res.status(429).json({
      error: "Too many messages. Please reach out directly via email.",
    });
  }

  // -- Send via Resend --
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("RESEND_API_KEY environment variable is not set.");
    return res.status(500).json({ error: "Server configuration error." });
  }

  const safeName    = escapeHtml(name.trim());
  const safeEmail   = escapeHtml(email.trim());
  const safeSubject = escapeHtml(subject.trim());
  const safeMessage = escapeHtml(message.trim()).replace(/\n/g, "<br/>");

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from:     FROM_EMAIL,
        to:       [TO_EMAIL],
        reply_to: [safeEmail],   
        subject:  `[Portfolio] ${safeSubject}`,
        html: `
          <p><strong>Name:</strong> ${safeName}</p>
          <p><strong>Email:</strong> ${safeEmail}</p>
          <p><strong>Subject:</strong> ${safeSubject}</p>
          <hr/>
          <p>${safeMessage}</p>
        `,
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      console.error("Resend API error:", err);
      return res.status(502).json({ error: err.message || "Failed to send email." });
    }

    const data = await response.json();
    return res.status(200).json({ ok: true, id: data.id });

  } catch (err) {
    console.error("Unexpected error:", err);
    return res.status(500).json({ error: "Unexpected server error." });
  }
}