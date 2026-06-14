// -- Nav: mobile dropdown --
const toggleBtn = document.querySelector(".toggle-button");
const dropDown = document.querySelector(".dropdown-menu");
const menuLinks = document.querySelectorAll(".dropdown-menu a");

toggleBtn.addEventListener("click", () => {
  dropDown.classList.toggle("hidden");
});

menuLinks.forEach((link) => {
  link.addEventListener("click", () => {
    dropDown.classList.add("hidden");
  });
});

// -- Nav: active-link highlight on scroll --
const sections = document.querySelectorAll("section");
const navLinks = document.querySelectorAll(".nav-link");
const navHeight = document.querySelector("header").offsetHeight;

window.addEventListener("scroll", () => {
  let current = "";

  sections.forEach((section) => {
    const sectionTop = section.offsetTop - navHeight - 20;
    if (window.scrollY >= sectionTop) {
      current = section.id;
    }
  });

  navLinks.forEach((link) => {
    link.classList.remove("active-link");
    if (link.getAttribute("href") === `#${current}`) {
      link.classList.add("active-link");
    }
  });
});

// -- Theme toggle --
document.addEventListener("DOMContentLoaded", () => {
  const btn = document.getElementById("themeToggle");
  const savedTheme = localStorage.getItem("theme");

  if (savedTheme === "dark") {
    document.documentElement.classList.add("dark");
  } else {
    document.documentElement.classList.remove("dark");
  }

  btn.addEventListener("click", () => {
    document.documentElement.classList.toggle("dark");
    localStorage.setItem(
      "theme",
      document.documentElement.classList.contains("dark") ? "dark" : "light",
    );
  });
});

// -- Projects: detail overlay toggle --
function toggleDetail(infoBtn) {
  const card = infoBtn.closest(".relative");
  const panel = card.querySelector(".detail-panel");
  const isOpen = !panel.classList.contains("opacity-0");

  if (isOpen) {
    panel.classList.add("opacity-0", "pointer-events-none");
  } else {
    panel.classList.remove("opacity-0", "pointer-events-none");
  }
}

// -- Certificate overlay --
function openCert(card) {
  const img = card.querySelector("img");
  const title = card.querySelector("p");
  const overlay = document.getElementById("certOverlay");
  const overlayImg = document.getElementById("certOverlayImg");
  const overlayTitle = document.getElementById("certOverlayTitle");
  const overlayCard = document.getElementById("certOverlayCard");

  overlayImg.src = img.src;
  overlayImg.alt = img.alt;
  overlayTitle.textContent = title.textContent;

  overlay.classList.remove("opacity-0", "pointer-events-none");

  requestAnimationFrame(() => {
    overlayCard.classList.remove("scale-90");
    overlayCard.classList.add("scale-100");
  });

  document.body.classList.add("overflow-hidden");
}

function closeCert() {
  const overlay = document.getElementById("certOverlay");
  const overlayCard = document.getElementById("certOverlayCard");

  overlayCard.classList.remove("scale-100");
  overlayCard.classList.add("scale-90");

  setTimeout(() => {
    overlay.classList.add("opacity-0", "pointer-events-none");
    document.body.classList.remove("overflow-hidden");
  }, 300);
}

// -- Contact form --

// Config
const MAX_MESSAGES = 2; // max sends per email address per day
const RL_KEY = "contact_sends"; // localStorage key for rate limit store

// --- Helpers ---

/** Basic email format check */
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Retrieve rate-limit entry for a sender email (resets after 24 h) */
function getRateLimit(senderEmail) {
  try {
    const data = JSON.parse(localStorage.getItem(RL_KEY) || "{}");
    const entry = data[senderEmail];
    if (!entry) return { count: 0 };

    const ONE_DAY = 24 * 60 * 60 * 1000;
    if (Date.now() - entry.firstSent > ONE_DAY) return { count: 0 };

    return { count: entry.count };
  } catch {
    return { count: 0 };
  }
}

/** Increment the rate-limit counter for a sender email */
function incrementRateLimit(senderEmail) {
  try {
    const data = JSON.parse(localStorage.getItem(RL_KEY) || "{}");
    const entry = data[senderEmail];

    data[senderEmail] = entry
      ? { ...entry, count: entry.count + 1 }
      : { count: 1, firstSent: Date.now() };

    localStorage.setItem(RL_KEY, JSON.stringify(data));
  } catch {
    // silently fail — don't block the send
  }
}

/** Show a status message below the form */
function showFormStatus(message, type = "success") {
  let el = document.getElementById("formStatus");
  if (!el) {
    el = document.createElement("p");
    el.id = "formStatus";
    document.getElementById("contactForm").appendChild(el);
  }

  const colours = {
    success: "text-green-500",
    error: "text-red-500",
    warn: "text-yellow-500",
  };

  el.textContent = message;
  el.className = `mt-2 text-sm font-semibold text-center ${colours[type] ?? colours.success}`;
}

async function sendViaResend({ name, email, subject, message, honey }) {
  const res = await fetch("/api/contact", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, email, subject, message, _honey: honey }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `HTTP ${res.status}`);
  }

  return res.json();
}

// --- Submit handler ---

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("contactForm");
  const submitBtn = form?.querySelector("button[type='submit']");

  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const name = document.getElementById("contactName").value.trim();
    const email = document
      .getElementById("contactEmail")
      .value.trim()
      .toLowerCase();
    const subject = document.getElementById("contactSubject").value.trim();
    const message = document.getElementById("contactMessage").value.trim();

    // Honeypot — bots fill hidden fields; real users never see it
    const honey = document.getElementById("contactHoney")?.value ?? "";
    if (honey) {
      // Silently succeed so bots don't know they were caught
      form.reset();
      return;
    }

    // Client-side field validation
    if (!name || !email || !subject || !message) {
      showFormStatus("Please fill in all fields.", "error");
      return;
    }

    if (!isValidEmail(email)) {
      showFormStatus("Please enter a valid email address.", "error");
      return;
    }

    // Client-side rate limit (secondary guard — server does the real check)
    const { count } = getRateLimit(email);
    if (count >= MAX_MESSAGES) {
      showFormStatus(
        `You've already sent ${MAX_MESSAGES} messages today. Reach out directly via email or phone.`,
        "warn",
      );
      return;
    }

    // Send
    submitBtn.disabled = true;
    submitBtn.textContent = "Sending…";

    try {
      await sendViaResend({ name, email, subject, message, honey });

      incrementRateLimit(email);

      const remaining = MAX_MESSAGES - (count + 1);
      showFormStatus(
        remaining > 0
          ? `Message sent! You have ${remaining} message${remaining !== 1 ? "s" : ""} left today.`
          : "Message sent! You've reached the daily limit — I'll be in touch soon.",
        "success",
      );

      form.reset();
    } catch (err) {
      console.error("Send error:", err);
      showFormStatus(
        "Something went wrong. Please try emailing me directly.",
        "error",
      );
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Send Message";
    }
  });
});
