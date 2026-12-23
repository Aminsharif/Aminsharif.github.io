/* ==========================================================================
   Amin Sharif — static public site behaviour
   --------------------------------------------------------------------------
   Mirrors the public (non-admin) parts of the Next.js platform, without any
   server or framework runtime:
   - header / mobile drawer / desktop mega-menu state
   - progressive reveal observer
   - privacy-friendly YouTube video facade
   - contact and proposal inquiry forms (FormSubmit AJAX)
   - pricing calculator (calculated from the embedded catalogue)
   - consultation booking widget (slots calculated in the browser)
   - thank-you / booking-confirmed confirmation pages
   ========================================================================== */
(function () {
  "use strict";

  var doc = document;
  var siteConfig = window.SITE_CONFIG || {};
  var FORM_ENDPOINT =
    siteConfig.formEndpoint ||
    "https://formsubmit.co/ajax/info@aminsharif.com";
  var THANK_YOU_PATH = siteConfig.thankYouPath || "/thank-you";
  var BOOKING_CONFIRMED_PATH =
    siteConfig.bookingConfirmedPath || "/book-consultation/confirmed";

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var SCHEMA_EMAIL_RE =
    /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
  var MINUTE_MS = 60000;
  var DAY_MS = 86400000;

  // Mirrors src/config/service-architecture.ts and src/config/inquiry-options.ts
  // so the static form resolves the same server-validated service/project values.
  var PRIMARY_SERVICES = [
    {
      slug: "n8n-workflow-automation",
      label: "Workflow Automation with n8n",
    },
    { slug: "crm-automation", label: "CRM Automation & Integrations" },
    { slug: "ai-voice-agents", label: "AI Voice Agents" },
    {
      slug: "ai-customer-support",
      label: "AI Customer Support Systems",
    },
    { slug: "rag-knowledge-base", label: "RAG & Knowledge Base AI" },
    {
      slug: "custom-software",
      label: "Custom Software & Web Applications",
    },
  ];
  var PROPOSAL_PROJECT_TYPES = [
    { key: "ai-workflow-automation", label: "AI workflow automation" },
    { key: "crm-automation", label: "CRM and business process automation" },
    { key: "ai-voice-agents", label: "AI voice agents" },
    { key: "ai-customer-support", label: "AI customer support" },
    { key: "rag-knowledge-systems", label: "RAG and knowledge systems" },
    { key: "custom-software", label: "Custom software / web application" },
    { key: "custom-web-application", label: "Custom web application" },
    { key: "saas-mvp", label: "SaaS MVP" },
    { key: "business-website", label: "Business website" },
    { key: "client-portal", label: "Client portal" },
    { key: "admin-dashboard", label: "Admin dashboard" },
    { key: "internal-tools", label: "Internal tools" },
    { key: "ecommerce", label: "E-commerce platform" },
    { key: "other", label: "Other / not sure yet" },
  ];

  /* ------------------------------------------------------------------ */
  /* Small helpers                                                       */
  /* ------------------------------------------------------------------ */

  function trim(value) {
    return String(value == null ? "" : value).trim();
  }

  function parseJsonScript(id) {
    var el = doc.getElementById(id);
    if (!el) return null;
    try {
      return JSON.parse(el.textContent || "");
    } catch (error) {
      return null;
    }
  }

  function randomReference(prefix) {
    var year;
    try {
      var parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Dhaka",
        year: "numeric",
      }).formatToParts(new Date());
      var yearPart = parts.find(function (part) {
        return part.type === "year";
      });
      year = yearPart ? Number(yearPart.value) : new Date().getFullYear();
    } catch (error) {
      year = new Date().getFullYear();
    }
    var sequence;
    try {
      var values = new Uint32Array(1);
      window.crypto.getRandomValues(values);
      sequence = (values[0] % 99999) + 1;
    } catch (error) {
      sequence = (Date.now() % 99999) + 1;
    }
    return prefix + "-" + year + "-" + String(sequence).padStart(5, "0");
  }

  function addDescribedBy(element, id) {
    if (!element) return;
    var tokens = trim(element.getAttribute("aria-describedby"))
      .split(/\s+/)
      .filter(Boolean);
    if (tokens.indexOf(id) === -1) tokens.push(id);
    element.setAttribute("aria-describedby", tokens.join(" "));
  }

  function removeDescribedBy(element, id) {
    if (!element) return;
    var tokens = trim(element.getAttribute("aria-describedby"))
      .split(/\s+/)
      .filter(function (token) {
        return token && token !== id;
      });
    if (tokens.length > 0) {
      element.setAttribute("aria-describedby", tokens.join(" "));
    } else {
      element.removeAttribute("aria-describedby");
    }
  }

  function setButtonBusy(button, busy, busyText) {
    if (!button) return;
    if (!button.dataset.idleLabel) {
      button.dataset.idleLabel = button.textContent;
    }
    button.disabled = Boolean(busy);
    button.textContent = busy ? busyText : button.dataset.idleLabel;
  }

  function collectFormPayload(form) {
    var payload = {};
    var elements = form.elements;
    for (var index = 0; index < elements.length; index += 1) {
      var el = elements[index];
      if (!el.name || el.disabled) continue;
      if (el.name === "website" || el.name === "_next") continue;
      if (el.type === "checkbox") {
        if (el.checked) payload[el.name] = el.value || "on";
        continue;
      }
      if (el.type === "submit" || el.type === "button" || el.type === "file") {
        continue;
      }
      payload[el.name] = trim(el.value);
    }
    return payload;
  }

  function postFormSubmit(payload) {
    return fetch(FORM_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    }).then(function (response) {
      return response
        .json()
        .catch(function () {
          return null;
        })
        .then(function (data) {
          if (!response.ok) {
            throw new Error(
              (data && data.message) || "The form could not be submitted.",
            );
          }
          if (
            data &&
            (data.success === false ||
              String(data.success).toLowerCase() === "false")
          ) {
            throw new Error(
              data.message || "The form could not be submitted.",
            );
          }
          return data;
        });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Time-zone helpers (Intl only)                                       */
  /* ------------------------------------------------------------------ */

  var zonedPartsCache = new Map();

  function partsFormatter(timeZone) {
    var formatter = zonedPartsCache.get(timeZone);
    if (!formatter) {
      formatter = new Intl.DateTimeFormat("en-GB", {
        timeZone: timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      });
      zonedPartsCache.set(timeZone, formatter);
    }
    return formatter;
  }

  function zonedParts(date, timeZone) {
    var raw = {};
    var parts = partsFormatter(timeZone).formatToParts(date);
    for (var index = 0; index < parts.length; index += 1) {
      var part = parts[index];
      if (part.type !== "literal") raw[part.type] = part.value;
    }
    return {
      year: Number(raw.year),
      month: Number(raw.month),
      day: Number(raw.day),
      hour: Number(raw.hour) % 24,
      minute: Number(raw.minute),
      second: Number(raw.second),
    };
  }

  function pad2(value) {
    return String(value).padStart(2, "0");
  }

  function formatDateInZone(date, timeZone) {
    try {
      var p = zonedParts(date, timeZone);
      return (
        String(p.year).padStart(4, "0") +
        "-" +
        pad2(p.month) +
        "-" +
        pad2(p.day)
      );
    } catch (error) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function formatHHmmInZone(date, timeZone) {
    var p = zonedParts(date, timeZone);
    return pad2(p.hour) + ":" + pad2(p.minute);
  }

  function calcOffset(ms, timeZone) {
    var p = zonedParts(new Date(ms), timeZone);
    var asUTC = Date.UTC(
      p.year,
      p.month - 1,
      p.day,
      p.hour,
      p.minute,
      p.second,
      0,
    );
    var asTS = ms;
    var over = asTS % 1000;
    asTS -= over >= 0 ? over : 1000 + over;
    return asUTC - asTS;
  }

  function localFieldsAsUtcMs(date) {
    return Date.UTC(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      date.getHours(),
      date.getMinutes(),
      date.getSeconds(),
      date.getMilliseconds(),
    );
  }

  /**
   * Port of date-fns-tz `fromZonedTime` (the helper the platform's
   * availability module uses). String wall-clock times are parsed as UTC and
   * shifted by the zone offset resolved by `tzParseTimezone`/`fixOffset`.
   */
  function fromZonedWall(wall, timeZone) {
    var match =
      /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(wall);
    if (!match) return new Date(NaN);
    var target = Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      Number(match[4]),
      Number(match[5]),
      Number(match[6] || 0),
      0,
    );
    var date = new Date(target);
    var initialOffset = calcOffset(localFieldsAsUtcMs(date), timeZone);
    var offset = initialOffset;
    var utcGuess = target - offset;
    var secondOffset = calcOffset(utcGuess, timeZone);
    if (secondOffset !== offset) {
      utcGuess -= secondOffset - offset;
      var thirdOffset = calcOffset(utcGuess, timeZone);
      offset =
        secondOffset === thirdOffset
          ? secondOffset
          : Math.max(secondOffset, thirdOffset);
    }
    return new Date(target - offset);
  }

  function isValidTimeZone(timeZone) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: timeZone }).format(
        new Date(),
      );
      return true;
    } catch (error) {
      return false;
    }
  }

  function calendarDateInZone(timeZone) {
    try {
      return formatDateInZone(new Date(), timeZone);
    } catch (error) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function formatDayLabel(date, timeZone) {
    try {
      return new Intl.DateTimeFormat("en-GB", {
        timeZone: timeZone,
        weekday: "short",
        day: "numeric",
        month: "short",
      }).format(new Date(date + "T12:00:00.000Z"));
    } catch (error) {
      return date;
    }
  }

  function addDaysToDateKey(date, days) {
    var cursor = new Date(date + "T12:00:00.000Z");
    cursor.setUTCDate(cursor.getUTCDate() + days);
    return (
      String(cursor.getUTCFullYear()).padStart(4, "0") +
      "-" +
      pad2(cursor.getUTCMonth() + 1) +
      "-" +
      pad2(cursor.getUTCDate())
    );
  }

  function isCalendarDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    return !Number.isNaN(new Date(value + "T12:00:00.000Z").getTime());
  }

  /* ------------------------------------------------------------------ */
  /* Slot generation (port of modules/booking/availability.ts)           */
  /* ------------------------------------------------------------------ */

  function parseTimeToMinutes(value) {
    var match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(trim(value));
    if (!match) return null;
    return Number(match[1]) * 60 + Number(match[2]);
  }

  function minutesToClock(minutes) {
    var hours = Math.floor(minutes / 60);
    var mins = minutes % 60;
    return pad2(hours) + ":" + pad2(mins);
  }

  function normalizeRange(start, end) {
    if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
    if (start < 0 || end > 24 * 60 || end <= start) return null;
    return { start: start, end: end };
  }

  function generateSlots(input) {
    var date = input.date;
    var timeZone = input.timeZone;
    var rules = input.rules || [];
    var durationMinutes = input.durationMinutes;
    var minNoticeMinutes = input.minNoticeMinutes || 0;
    var maxAdvanceDays = input.maxAdvanceDays || 365;
    var now = input.now || new Date();

    if (!isCalendarDate(date)) {
      throw new Error("Invalid availability date.");
    }
    if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
      throw new Error("Appointment duration must be greater than zero.");
    }

    var step = Math.max(
      5,
      Math.floor(input.stepMinutes == null ? durationMinutes : input.stepMinutes),
    );
    var durationMs = durationMinutes * MINUTE_MS;

    var windowStart = fromZonedWall(date + "T00:00:00", timeZone);
    var nextDateKey = addDaysToDateKey(date, 1);
    var windowEnd = new Date(
      fromZonedWall(nextDateKey + "T00:00:00", timeZone).getTime() - 1,
    );

    var earliest = now.getTime() + Math.max(0, minNoticeMinutes) * MINUTE_MS;
    var latest =
      now.getTime() + Math.max(1, maxAdvanceDays) * DAY_MS;

    var staffZones = new Set();
    for (var r = 0; r < rules.length; r += 1) {
      staffZones.add(rules[r].timezone);
    }
    if (staffZones.size === 0) staffZones.add(timeZone);

    var staffDates = new Set();
    staffZones.forEach(function (zone) {
      var first = formatDateInZone(
        new Date(windowStart.getTime() - DAY_MS),
        zone,
      );
      var last = formatDateInZone(windowEnd, zone);
      var cursor = new Date(first + "T12:00:00.000Z");
      for (var guard = 0; guard < 4; guard += 1) {
        var value =
          String(cursor.getUTCFullYear()).padStart(4, "0") +
          "-" +
          pad2(cursor.getUTCMonth() + 1) +
          "-" +
          pad2(cursor.getUTCDate());
        staffDates.add(value);
        if (value >= last) break;
        cursor = new Date(cursor.getTime() + DAY_MS);
      }
    });

    var candidates = [];
    Array.from(staffDates)
      .sort()
      .forEach(function (staffDate) {
        var dayOfWeek = new Date(
          staffDate + "T12:00:00.000Z",
        ).getUTCDay();
        var zonesForDate = new Set();
        rules.forEach(function (rule) {
          if (rule.dayOfWeek === dayOfWeek) zonesForDate.add(rule.timezone);
        });
        zonesForDate.forEach(function (zone) {
          var ranges = rules
            .filter(function (rule) {
              return rule.timezone === zone && rule.dayOfWeek === dayOfWeek;
            })
            .map(function (rule) {
              return normalizeRange(
                parseTimeToMinutes(rule.startTime) == null
                  ? -1
                  : parseTimeToMinutes(rule.startTime),
                parseTimeToMinutes(rule.endTime) == null
                  ? -1
                  : parseTimeToMinutes(rule.endTime),
              );
            })
            .filter(Boolean)
            .sort(function (a, b) {
              return a.start - b.start;
            });

          ranges.forEach(function (range) {
            for (
              var minute = range.start;
              minute + durationMinutes <= range.end;
              minute += step
            ) {
              var clock = minutesToClock(minute);
              var startsAt = fromZonedWall(
                staffDate + "T" + clock + ":00",
                zone,
              );
              if (formatHHmmInZone(startsAt, zone) !== clock) continue;
              var endsAt = new Date(startsAt.getTime() + durationMs);
              var clippedStart = new Date(
                Math.max(startsAt.getTime(), windowStart.getTime()),
              );
              var clippedEnd = new Date(
                Math.min(endsAt.getTime(), windowEnd.getTime()),
              );
              if (clippedEnd.getTime() <= clippedStart.getTime()) continue;
              if (
                clippedEnd.getTime() - clippedStart.getTime() !==
                durationMs
              ) {
                continue;
              }
              candidates.push({
                startsAt: clippedStart,
                endsAt: clippedEnd,
              });
            }
          });
        });
      });

    var seen = new Set();
    var slots = [];
    candidates
      .sort(function (a, b) {
        return a.startsAt.getTime() - b.startsAt.getTime();
      })
      .forEach(function (slot) {
        var startMs = slot.startsAt.getTime();
        if (seen.has(startMs)) return;
        seen.add(startMs);
        if (startMs < earliest || startMs > latest) return;
        slots.push({
          startsAt: slot.startsAt,
          endsAt: slot.endsAt,
          startsAtIso: slot.startsAt.toISOString(),
          label: formatHHmmInZone(slot.startsAt, timeZone),
        });
      });

    return slots;
  }

  /* ------------------------------------------------------------------ */
  /* Header / navigation drawer                                          */
  /* ------------------------------------------------------------------ */

  function initHeader() {
    var header = doc.querySelector(".header");
    if (!header) return;
    var nav = header.querySelector("#primary-nav");
    var overlay = header.querySelector(".nav-overlay");
    var hamburger = header.querySelector(".hamburger");
    var closeButton = header.querySelector(".nav__close");
    var brand = header.querySelector(".brand");
    if (!nav) return;

    var menuItems = Array.prototype.slice
      .call(nav.querySelectorAll(".nav__item"))
      .filter(function (item) {
        return Boolean(item.querySelector(".nav__caret"));
      });

    var openMenu = null;
    var mobileOpen = false;
    var hoverSuppressed = false;

    function setOpenMenu(item) {
      openMenu = item;
      menuItems.forEach(function (entry) {
        var isOpen = entry === item;
        entry.classList.toggle("is-open", isOpen);
        var caret = entry.querySelector(".nav__caret");
        if (caret) caret.setAttribute("aria-expanded", isOpen ? "true" : "false");
      });
    }

    function setHoverSuppressed(value) {
      hoverSuppressed = Boolean(value);
      menuItems.forEach(function (entry) {
        entry.classList.toggle("hover-suppressed", hoverSuppressed);
      });
    }

    function setMobileOpen(value) {
      mobileOpen = Boolean(value);
      nav.classList.toggle("is-open", mobileOpen);
      if (overlay) overlay.classList.toggle("is-open", mobileOpen);
      doc.body.style.overflow = mobileOpen ? "hidden" : "";
      if (hamburger) {
        hamburger.setAttribute("aria-expanded", mobileOpen ? "true" : "false");
        hamburger.setAttribute(
          "aria-label",
          mobileOpen ? "Close menu" : "Open menu",
        );
      }
    }

    function closeAll() {
      setOpenMenu(null);
      setMobileOpen(false);
      setHoverSuppressed(true);
    }

    menuItems.forEach(function (item) {
      item.addEventListener("pointerenter", function () {
        setHoverSuppressed(false);
      });
      var caret = item.querySelector(".nav__caret");
      if (!caret) return;
      caret.addEventListener("click", function () {
        var isOpen = openMenu === item;
        setHoverSuppressed(isOpen);
        setOpenMenu(isOpen ? null : item);
      });
    });

    nav.addEventListener("pointerleave", function () {
      setHoverSuppressed(false);
    });

    if (hamburger) {
      hamburger.addEventListener("click", function () {
        setMobileOpen(!mobileOpen);
      });
    }
    if (closeButton) {
      closeButton.addEventListener("click", function () {
        setMobileOpen(false);
      });
    }
    if (overlay) {
      overlay.addEventListener("click", function () {
        setMobileOpen(false);
      });
    }
    if (brand) brand.addEventListener("click", closeAll);
    nav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", closeAll);
    });

    doc.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      setOpenMenu(null);
      setMobileOpen(false);
      setHoverSuppressed(true);
    });

    doc.addEventListener("pointerdown", function (event) {
      if (!header.contains(event.target)) {
        setOpenMenu(null);
      }
    });

    function onScroll() {
      header.classList.toggle("is-scrolled", window.scrollY > 8);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  /* ------------------------------------------------------------------ */
  /* Progressive reveal                                                  */
  /* ------------------------------------------------------------------ */

  function initReveal() {
    var elements = Array.prototype.slice.call(
      doc.querySelectorAll(".public-site .reveal"),
    );
    if (elements.length === 0) return;

    function reveal(element) {
      element.classList.remove("reveal-pending");
      element.classList.add("is-visible");
    }

    var reduceMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (typeof IntersectionObserver === "undefined" || reduceMotion) {
      elements.forEach(reveal);
      return;
    }

    var viewportHeight = window.innerHeight || 0;
    var pending = [];
    elements.forEach(function (element) {
      var rect = element.getBoundingClientRect();
      if (rect.top < viewportHeight) {
        reveal(element);
      } else {
        element.classList.add("reveal-pending");
        pending.push(element);
      }
    });
    if (pending.length === 0) return;

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          reveal(entry.target);
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 },
    );
    pending.forEach(function (element) {
      observer.observe(element);
    });

    window.setTimeout(function () {
      pending.forEach(reveal);
    }, 3000);
  }

  /* ------------------------------------------------------------------ */
  /* YouTube facade                                                      */
  /* ------------------------------------------------------------------ */

  function parseVideoId(rawValue) {
    var raw = trim(rawValue);
    if (!raw) return null;
    if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
    try {
      var url = new URL(raw.indexOf("://") !== -1 ? raw : "https://" + raw);
      if (url.protocol !== "https:" && url.protocol !== "http:") return null;
      var host = url.hostname.toLowerCase();
      var allowed = [
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "music.youtube.com",
        "youtube-nocookie.com",
        "www.youtube-nocookie.com",
        "youtu.be",
        "www.youtu.be",
      ];
      if (allowed.indexOf(host) === -1) return null;
      var candidate = null;
      if (host === "youtu.be" || host === "www.youtu.be") {
        candidate = url.pathname.split("/").filter(Boolean)[0] || null;
      } else if (url.pathname === "/watch") {
        candidate = url.searchParams.get("v");
      } else {
        var pieces = url.pathname.split("/").filter(Boolean);
        if (
          pieces[0] === "embed" ||
          pieces[0] === "shorts" ||
          pieces[0] === "live" ||
          pieces[0] === "v"
        ) {
          candidate = pieces[1] || null;
        }
      }
      return candidate && /^[A-Za-z0-9_-]{11}$/.test(candidate)
        ? candidate
        : null;
    } catch (error) {
      return null;
    }
  }

  function initVideoFacades() {
    doc.querySelectorAll(".hero-video__facade").forEach(function (button) {
      button.addEventListener("click", function () {
        var container = button.closest(".hero-video");
        if (!container) return;
        var videoId = parseVideoId(button.dataset.videoId);
        if (!videoId) {
          var image = button.querySelector("img");
          var source = image ? image.getAttribute("src") || "" : "";
          var match = /\/vi\/([A-Za-z0-9_-]{11})\//.exec(source);
          if (match) videoId = match[1];
        }
        if (!videoId) return;

        var label = button.getAttribute("aria-label") || "";
        var title = label.replace(/^Play video:\s*/i, "").trim();
        if (!title) title = "Video overview";

        var frame = doc.createElement("div");
        frame.className = "hero-video__frame";
        var iframe = doc.createElement("iframe");
        iframe.src =
          "https://www.youtube-nocookie.com/embed/" +
          videoId +
          "?autoplay=1&rel=0&modestbranding=1&playsinline=1";
        iframe.title = title;
        iframe.setAttribute(
          "allow",
          "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share",
        );
        iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
        iframe.setAttribute("allowfullscreen", "");
        frame.appendChild(iframe);
        container.replaceChildren(frame);
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Error rendering helpers                                             */
  /* ------------------------------------------------------------------ */

  function clearFieldErrors(form) {
    form.querySelectorAll("[data-client-error]").forEach(function (node) {
      node.remove();
    });
    form.querySelectorAll("[data-form-message]").forEach(function (node) {
      node.remove();
    });
    form
      .querySelectorAll("input, select, textarea")
      .forEach(function (element) {
        if (element.getAttribute("aria-invalid") === "true") {
          element.removeAttribute("aria-invalid");
        }
        var described = trim(element.getAttribute("aria-describedby"));
        if (!described) return;
        var tokens = described.split(/\s+/).filter(function (token) {
          return token && !/-error$/.test(token);
        });
        if (tokens.length > 0) {
          element.setAttribute("aria-describedby", tokens.join(" "));
        } else {
          element.removeAttribute("aria-describedby");
        }
      });
  }

  function renderFieldError(form, input, errorId, message, options) {
    if (!input) return;
    var existing = form.querySelector('[id="' + errorId + '"]');
    if (!message) {
      if (existing) existing.remove();
      input.removeAttribute("aria-invalid");
      removeDescribedBy(input, errorId);
      return;
    }
    if (!existing) {
      existing = doc.createElement((options && options.tagName) || "span");
      existing.className = "form-error";
      existing.id = errorId;
      existing.setAttribute("role", "alert");
      existing.dataset.clientError = "true";
      if (options && options.container) {
        options.container.insertBefore(
          existing,
          options.after ? options.after.nextSibling : options.container.firstChild,
        );
      } else if (input.closest(".form-field")) {
        input.closest(".form-field").appendChild(existing);
      } else {
        input.parentNode.insertBefore(existing, input.nextSibling);
      }
    }
    existing.textContent = message;
    input.setAttribute("aria-invalid", "true");
    addDescribedBy(input, errorId);
  }

  function renderFormMessage(form, message, anchor) {
    form.querySelectorAll("[data-form-message]").forEach(function (node) {
      node.remove();
    });
    if (!message) return;
    var node = doc.createElement("p");
    node.className = "form-error";
    node.setAttribute("role", "alert");
    node.dataset.formMessage = "true";
    node.textContent = message;
    if (anchor && anchor.parentNode) {
      anchor.parentNode.insertBefore(node, anchor);
    } else {
      form.appendChild(node);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Lead forms (contact + request-proposal)                             */
  /* ------------------------------------------------------------------ */

  function initLeadForm(form) {
    var kindInput = form.querySelector('input[name="kind"]');
    if (!kindInput) return;
    var kind = kindInput.value === "proposal" ? "proposal" : "contact";
    var submitButton = form.querySelector('button[type="submit"]');
    var submitting = false;

    form.setAttribute("novalidate", "");

    function field(name) {
      return (
        form.querySelector('[name="' + name + '"]') || null
      );
    }

    function fieldErrorId(key) {
      if (key === "serviceInterest") return kind + "-service-error";
      if (key === "existingSystems") return kind + "-existingSystems-error";
      if (key === "projectLinks") return kind + "-projectLinks-error";
      return kind + "-" + key + "-error";
    }

    function validate() {
      var errors = {};
      var name = trim(field("name") && field("name").value);
      var email = trim(field("email") && field("email").value);
      var company = trim(field("company") && field("company").value);
      var phone = trim(field("phone") && field("phone").value);
      var serviceInterest = trim(
        field("serviceInterest") && field("serviceInterest").value,
      );
      var budgetRange = trim(field("budgetRange") && field("budgetRange").value);
      var timeline = trim(field("timeline") && field("timeline").value);
      var preferredContact = trim(
        field("preferredContact") && field("preferredContact").value,
      );
      var functionality = trim(
        field("functionality") && field("functionality").value,
      );
      var existingSystems = trim(
        field("existingSystems") && field("existingSystems").value,
      );
      var projectLinks = trim(
        field("projectLinks") && field("projectLinks").value,
      );
      var message = trim(field("message") && field("message").value);

      if (name.length < 2) {
        errors.name = "Enter your name.";
      } else if (name.length > 120) {
        errors.name = "Keep the name under 120 characters.";
      }
      if (!email || !SCHEMA_EMAIL_RE.test(email)) {
        errors.email = "Enter a valid email address.";
      } else if (email.length > 254) {
        errors.email = "Keep the email under 254 characters.";
      }
      if (company.length > 160) {
        errors.company = "Keep the company name under 160 characters.";
      }
      if (phone.length > 40) {
        errors.phone = "Keep the phone number under 40 characters.";
      }
      if (serviceInterest.length > 160) {
        errors.serviceInterest = "Choose a valid service or project type.";
      }
      if (budgetRange.length > 80) {
        errors.budgetRange = "Choose a valid budget range.";
      }
      if (timeline.length > 80) {
        errors.timeline = "Choose a valid timeline.";
      }
      if (preferredContact.length > 40) {
        errors.preferredContact = "Choose a valid contact method.";
      }
      if (functionality.length > 4000) {
        errors.functionality =
          "Keep required functionality under 4,000 characters.";
      }
      if (existingSystems.length > 2000) {
        errors.existingSystems =
          "Keep existing systems under 2,000 characters.";
      }
      if (projectLinks.length > 1000) {
        errors.projectLinks = "Keep links under 1,000 characters.";
      }
      if (message.length < 10) {
        errors.message = "Describe the project in at least 10 characters.";
      } else if (message.length > 8000) {
        errors.message = "Keep the project description under 8,000 characters.";
      }
      return errors;
    }

    function resolveServiceInterest() {
      var value = trim(
        field("serviceInterest") && field("serviceInterest").value,
      );
      if (!value || value === "general") {
        if (kind === "proposal") {
          return {
            error: "Choose a project type so the proposal can be scoped.",
            label: "",
          };
        }
        return { error: "", label: "General inquiry / not sure yet" };
      }
      if (value.indexOf("service:") === 0) {
        var slug = value.slice("service:".length);
        for (var index = 0; index < PRIMARY_SERVICES.length; index += 1) {
          if (PRIMARY_SERVICES[index].slug === slug) {
            return { error: "", label: PRIMARY_SERVICES[index].label };
          }
        }
        return { error: "Choose a valid service.", label: "" };
      }
      if (value.indexOf("project:") === 0) {
        var key = value.slice("project:".length);
        for (var index = 0; index < PROPOSAL_PROJECT_TYPES.length; index += 1) {
          if (PROPOSAL_PROJECT_TYPES[index].key === key) {
            return { error: "", label: PROPOSAL_PROJECT_TYPES[index].label };
          }
        }
        return { error: "Choose a valid project type.", label: "" };
      }
      return {
        error: "Choose a valid service or project type.",
        label: "",
      };
    }

    // Mirrors lead-form.tsx: only these fields render inline error feedback.
    // Issues on the other optional fields still fail validation and show the
    // form-level "Please check the highlighted fields." message.
    var LEAD_ERROR_FIELDS = {
      name: true,
      email: true,
      serviceInterest: true,
      message: true,
      consent: true,
    };

    function renderErrors(errors, message) {
      clearFieldErrors(form);
      var consentInput = form.querySelector('input[name="consent"]');
      Object.keys(errors).forEach(function (key) {
        if (!LEAD_ERROR_FIELDS[key]) return;
        var errorText = errors[key];
        if (key === "consent") {
          var label = consentInput ? consentInput.closest(".form-consent") : null;
          renderFieldError(
            form,
            consentInput,
            kind + "-consent-error",
            errorText,
            label
              ? {
                  tagName: "span",
                  container: label.parentNode,
                  after: label,
                }
              : null,
          );
          return;
        }
        var input = field(key);
        renderFieldError(form, input, fieldErrorId(key), errorText);
      });

      renderFormMessage(form, message || "", submitButton);
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (submitting) return;

      renderFormMessage(form, "");

      var honeypot = field("website");
      if (honeypot && trim(honeypot.value).length > 0) {
        window.location.assign(THANK_YOU_PATH + "?kind=contact");
        return;
      }

      var errors = validate();
      var message = "";
      var resolvedService = "";
      if (Object.keys(errors).length > 0) {
        message = "Please check the highlighted fields.";
      } else {
        var consentInput = form.querySelector('input[name="consent"]');
        if (!consentInput || !consentInput.checked) {
          errors.consent = "Consent is required.";
          message =
            "Please confirm that you agree to be contacted about this inquiry.";
        } else {
          var resolution = resolveServiceInterest();
          if (resolution.error) {
            errors.serviceInterest = resolution.error;
            message = resolution.error;
          } else {
            resolvedService = resolution.label;
          }
        }
      }
      renderErrors(errors, message);
      if (Object.keys(errors).length > 0) return;

      submitting = true;
      setButtonBusy(submitButton, true, "Sending…");
      form.setAttribute("aria-busy", "true");

      var payload = collectFormPayload(form);
      if (resolvedService) payload.serviceInterest = resolvedService;
      postFormSubmit(payload)
        .then(function () {
          var reference = randomReference("INQ");
          window.location.assign(
            THANK_YOU_PATH +
              "?kind=" +
              encodeURIComponent(kind) +
              "&ref=" +
              encodeURIComponent(reference),
          );
        })
        .catch(function () {
          submitting = false;
          setButtonBusy(submitButton, false, "Sending…");
          form.setAttribute("aria-busy", "false");
          renderFormMessage(
            form,
            "The inquiry could not be submitted. Please try again, or email directly if the problem continues.",
            submitButton,
          );
        });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Pricing calculator                                                  */
  /* ------------------------------------------------------------------ */

  function initPricingCalculator() {
    var calculator = doc.querySelector(".pricing-calculator");
    if (!calculator) return;
    var data = parseJsonScript("pricing-data");
    if (!data) return;
    var select = calculator.querySelector(".pricing-field select");
    var result = calculator.querySelector(".pricing-calculator__result");
    if (!select || !result) return;

    var services = Array.isArray(data.services) ? data.services : [];
    var packages = Array.isArray(data.packages) ? data.packages : [];
    var addOns = Array.isArray(data.addOns) ? data.addOns : [];
    var checkboxes = Array.prototype.slice.call(
      calculator.querySelectorAll('.pricing-check input[type="checkbox"]'),
    );
    var disclaimer = data.disclaimer || "";
    var currencyFormat = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    });

    function nonNegative(value) {
      var number = Number(value);
      if (!Number.isFinite(number) || number < 0) return 0;
      return number;
    }

    function formatRange(minMinor, maxMinor) {
      var min = currencyFormat.format(minMinor / 100);
      var max = currencyFormat.format(maxMinor / 100);
      return min === max ? min : min + "–" + max;
    }

    function noteElement() {
      return result.querySelector(".pricing-calculator__note");
    }

    function addDynamicNode(node) {
      var reference =
        noteElement() || result.querySelector(".btn") || null;
      if (reference && reference.parentNode === result) {
        result.insertBefore(node, reference);
      } else {
        result.appendChild(node);
      }
    }

    function render() {
      result
        .querySelectorAll(
          ".pricing-calculator__placeholder, .pricing-calculator__range, .pricing-calculator__basis",
        )
        .forEach(function (node) {
          node.remove();
        });

      var note = noteElement();
      if (note && disclaimer && note.textContent !== disclaimer) {
        note.textContent = disclaimer;
      }

      var value = select.value || "";
      var pieces = value.split(":");
      var kind = pieces[0];
      var id = pieces.slice(1).join(":");
      var base = null;
      if (kind === "service") {
        base =
          services.find(function (item) {
            return item.id === id;
          }) || null;
      } else if (kind === "package") {
        base =
          packages.find(function (item) {
            return item.id === id;
          }) || null;
      }

      if (!base) {
        var placeholder = doc.createElement("p");
        placeholder.className = "pricing-calculator__placeholder";
        placeholder.textContent =
          "Choose a service or package to see an indicative range.";
        addDynamicNode(placeholder);
        return;
      }

      var selectedIds = new Set(
        checkboxes
          .filter(function (checkbox) {
            return checkbox.checked;
          })
          .map(function (checkbox) {
            return checkbox.value;
          }),
      );
      var selectedAddOns = addOns.filter(function (addOn) {
        return selectedIds.has(addOn.id);
      });

      var minMinor = nonNegative(base.minMinor);
      var maxMinor = nonNegative(
        base.maxMinor == null ? base.minMinor : base.maxMinor,
      );
      selectedAddOns.forEach(function (addOn) {
        var addOnMin = nonNegative(addOn.minMinor);
        var addOnMax = nonNegative(
          addOn.maxMinor == null ? addOn.minMinor : addOn.maxMinor,
        );
        minMinor += addOnMin;
        maxMinor += addOnMax;
      });
      if (maxMinor < minMinor) maxMinor = minMinor;

      var range = doc.createElement("p");
      range.className = "pricing-calculator__range";
      range.textContent = formatRange(minMinor, maxMinor);
      addDynamicNode(range);

      var basis = doc.createElement("p");
      basis.className = "pricing-calculator__basis";
      basis.textContent =
        base.name +
        (selectedAddOns.length > 0
          ? " + " +
            selectedAddOns
              .map(function (addOn) {
                return addOn.name;
              })
              .join(", ")
          : "");
      addDynamicNode(basis);
    }

    select.addEventListener("change", render);
    checkboxes.forEach(function (checkbox) {
      checkbox.addEventListener("change", render);
    });
    render();
  }

  /* ------------------------------------------------------------------ */
  /* Booking widget                                                      */
  /* ------------------------------------------------------------------ */

  var POPULAR_ZONES = [
    "Asia/Dhaka",
    "UTC",
    "Asia/Dubai",
    "Asia/Kolkata",
    "Asia/Singapore",
    "Europe/London",
    "Europe/Berlin",
    "America/New_York",
    "America/Chicago",
    "America/Los_Angeles",
    "Australia/Sydney",
  ];
  var TZ_MAX_RESULTS = 80;

  function normalizeZoneQuery(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/[_/]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function zoneLabel(zone) {
    return String(zone).replace(/_/g, " ");
  }

  function supportedTimeZones() {
    try {
      if (
        typeof Intl.supportedValuesOf === "function"
      ) {
        var zones = Intl.supportedValuesOf("timeZone");
        if (Array.isArray(zones) && zones.length > 0) return zones;
      }
    } catch (error) {
      /* fall through */
    }
    return ["UTC", "Asia/Dhaka", "Europe/London", "America/New_York"];
  }

  function prioritizeZones(zones, detectedZone) {
    var seen = new Set();
    var ordered = [];
    function push(zone) {
      if (!zone || seen.has(zone)) return;
      seen.add(zone);
      ordered.push(zone);
    }
    push(detectedZone);
    POPULAR_ZONES.forEach(push);
    zones.forEach(push);
    return ordered;
  }

  function createTimeZonePicker(options) {
    var input = options.input;
    var picker = options.picker;
    var getValue = options.getValue;
    var onChange = options.onChange;
    var detectedZone = options.detectedZone;
    var zones = options.zones;
    var listId = "booking-zone-listbox";

    var ordered = prioritizeZones(zones, detectedZone);
    var open = false;
    var typed = null;
    var active = 0;

    function currentValue() {
      return getValue() || "UTC";
    }

    function computeState() {
      var query = typed === null ? "" : typed;
      var normalizedQuery = normalizeZoneQuery(query);
      var matches = (normalizedQuery
        ? ordered.filter(function (zone) {
            var haystack = normalizeZoneQuery(zone);
            return normalizedQuery
              .split(" ")
              .every(function (token) {
                return haystack.indexOf(token) !== -1;
              });
          })
        : ordered
      ).slice(0, TZ_MAX_RESULTS);
      var value = currentValue();
      var showDetectedRow =
        !normalizeZoneQuery(query) &&
        Boolean(detectedZone) &&
        detectedZone !== value;
      var listOptions = showDetectedRow
        ? [{ zone: detectedZone, badge: "Detected" }].concat(
            matches.map(function (zone) {
              return {
                zone: zone,
                badge: zone === detectedZone ? "Detected" : "",
              };
            }),
          )
        : matches.map(function (zone) {
            return {
              zone: zone,
              badge: zone === detectedZone ? "Detected" : "",
            };
          });
      return {
        query: query,
        normalizedQuery: normalizeZoneQuery(query),
        matches: matches,
        options: listOptions,
        value: value,
      };
    }

    function activeDescendant() {
      var state = computeState();
      if (
        !open ||
        state.options.length === 0 ||
        !state.options[active]
      ) {
        return null;
      }
      return listId + "-option-" + active;
    }

    function updateActive() {
      var list = picker.querySelector(".tz-list");
      if (!list) return;
      list.querySelectorAll(".tz-option").forEach(function (button, index) {
        button.classList.toggle("is-active", index === active);
      });
      var descendant = activeDescendant();
      if (descendant) {
        input.setAttribute("aria-activedescendant", descendant);
      } else {
        input.removeAttribute("aria-activedescendant");
      }
    }

    function renderList() {
      var existing = picker.querySelector(".tz-list");
      if (!open) {
        if (existing) existing.remove();
        input.setAttribute("aria-expanded", "false");
        input.removeAttribute("aria-activedescendant");
        return;
      }
      if (existing) existing.remove();
      var state = computeState();
      var list = doc.createElement("div");
      list.className = "tz-list";
      list.addEventListener("mousedown", function (event) {
        event.preventDefault();
      });

      if (state.options.length > 0) {
        var box = doc.createElement("div");
        box.id = listId;
        box.setAttribute("role", "listbox");
        box.setAttribute("aria-label", "Time zones");
        state.options.forEach(function (option, index) {
          var button = doc.createElement("button");
          button.type = "button";
          button.setAttribute("role", "option");
          button.id = listId + "-option-" + index;
          button.tabIndex = -1;
          button.setAttribute(
            "aria-selected",
            option.zone === state.value ? "true" : "false",
          );
          button.className =
            "tz-option" + (index === active ? " is-active" : "");
          var label = doc.createElement("span");
          label.textContent = zoneLabel(option.zone);
          button.appendChild(label);
          if (option.badge) {
            var badge = doc.createElement("small");
            badge.textContent = option.badge;
            button.appendChild(badge);
          }
          button.addEventListener("mousedown", function (event) {
            event.preventDefault();
          });
          button.addEventListener("mouseenter", function () {
            active = index;
            updateActive();
          });
          button.addEventListener("click", function () {
            choose(option.zone);
          });
          box.appendChild(button);
        });
        list.appendChild(box);
      } else {
        var empty = doc.createElement("p");
        empty.className = "tz-empty";
        empty.setAttribute("role", "status");
        empty.textContent =
          "No matching time zone. Try a city such as Dhaka or London.";
        list.appendChild(empty);
      }

      if (
        !state.normalizedQuery &&
        ordered.length > state.matches.length
      ) {
        var more = doc.createElement("p");
        more.className = "tz-more";
        more.textContent =
          "Showing " +
          state.matches.length +
          " of " +
          ordered.length +
          " time zones — type to narrow the list.";
        list.appendChild(more);
      }

      picker.appendChild(list);
      input.setAttribute("aria-expanded", "true");
      var descendant = activeDescendant();
      if (descendant) {
        input.setAttribute("aria-activedescendant", descendant);
      } else {
        input.removeAttribute("aria-activedescendant");
      }
    }

    function choose(zone) {
      typed = null;
      open = false;
      onChange(zone);
      input.value = zoneLabel(currentValue());
      renderList();
    }

    function closeAndRevert() {
      open = false;
      typed = null;
      input.value = zoneLabel(currentValue());
      renderList();
    }

    input.value = zoneLabel(currentValue());
    input.setAttribute("aria-controls", listId);
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");

    input.addEventListener("input", function () {
      typed = input.value;
      open = true;
      active = 0;
      renderList();
    });

    input.addEventListener("focus", function () {
      open = true;
      active = 0;
      input.select();
      renderList();
    });

    input.addEventListener("blur", closeAndRevert);

    input.addEventListener("keydown", function (event) {
      var state = computeState();
      if (event.key === "ArrowDown") {
        event.preventDefault();
        var wasOpen = open;
        open = true;
        active = Math.min(
          active + 1,
          Math.max(state.options.length - 1, 0),
        );
        if (!wasOpen || !picker.querySelector(".tz-list")) {
          renderList();
        } else {
          updateActive();
        }
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        var wasOpenUp = open;
        open = true;
        active = Math.max(active - 1, 0);
        if (!wasOpenUp || !picker.querySelector(".tz-list")) {
          renderList();
        } else {
          updateActive();
        }
        return;
      }
      if (event.key === "Enter") {
        if (open && state.options.length > 0) {
          event.preventDefault();
          var option = state.options[active] || state.options[0];
          if (option) choose(option.zone);
          return;
        }
        if (
          typed !== null &&
          normalizeZoneQuery(typed) !==
            normalizeZoneQuery(zoneLabel(currentValue()))
        ) {
          event.preventDefault();
          closeAndRevert();
        }
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        closeAndRevert();
        return;
      }
      if (event.key === "Tab") {
        closeAndRevert();
      }
    });
  }

  function initBookingForm(form) {
    var data = parseJsonScript("booking-data");
    if (!data || !Array.isArray(data.types)) return;

    var types = data.types;
    var rules = (data.availability || []).map(function (rule) {
      return {
        dayOfWeek: Number(rule.dayOfWeek),
        startTime: String(rule.startTime),
        endTime: String(rule.endTime),
        timezone: String(rule.timezone || "Asia/Dhaka"),
      };
    });

    var typeSelect = form.querySelector("#booking-type");
    var dateInput = form.querySelector("#booking-date");
    var zoneInput = form.querySelector("#booking-zone");
    var zonePicker = zoneInput ? zoneInput.closest(".tz-picker") : null;
    var hiddenType = form.querySelector('input[name="typeSlug"]');
    var hiddenZone = form.querySelector('input[name="timeZone"]');
    var hiddenStarts = form.querySelector('input[name="startsAt"]');
    var panel = form.querySelector(".panel");
    var submitButton = form.querySelector('button[type="submit"]');
    var btnGroup = form.querySelector(".btn-group");
    if (!typeSelect || !dateInput || !panel) return;

    var detectedZone = "UTC";
    try {
      detectedZone =
        Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch (error) {
      detectedZone = "UTC";
    }
    if (!isValidTimeZone(detectedZone)) detectedZone = "UTC";

    var timeZone = detectedZone;
    var today = calendarDateInZone(timeZone);
    var dateOverride = null;
    var manualDate = false;
    var typeSlug = typeSelect.value || (types[0] && types[0].slug) || "";
    var notice = null;
    var scannedRef = null;
    var slotState = { key: "", slots: [], error: null };
    var selection = null;
    var clientErrors = {};
    var serverErrors = {};
    var serverMessage = "";
    var submitErrorMessage = "";
    var submitting = false;

    form.setAttribute("novalidate", "");

    function getType() {
      return (
        types.find(function (item) {
          return item.slug === typeSlug;
        }) || null
      );
    }

    function currentDate() {
      return dateOverride !== null ? dateOverride : today;
    }

    function requestKey() {
      return typeSlug + "|" + currentDate() + "|" + timeZone;
    }

    function selectedSlot() {
      if (!selection) return null;
      return selection.key === requestKey() ? selection.startsAt : null;
    }

    function mergedErrors() {
      var merged = {};
      Object.keys(serverErrors).forEach(function (key) {
        merged[key] = serverErrors[key];
      });
      Object.keys(clientErrors).forEach(function (key) {
        merged[key] = clientErrors[key];
      });
      return merged;
    }

    // Mirrors bookingSchema in src/modules/booking/public-actions.ts. The
    // browser checks in booking-widget.tsx run first; these server-style checks
    // cover cases the client checks do not (strict email format, max lengths,
    // tampered hidden fields, missing consent).
    function serverSchemaErrors(values) {
      var errors = {};
      function tooBig(max) {
        return "Too big: expected string to have <=" + max + " characters";
      }
      var typeSlugValue = trim(values.typeSlug);
      if (!typeSlugValue) {
        errors.typeSlug = "Choose a consultation type.";
      } else if (typeSlugValue.length > 100) {
        errors.typeSlug = tooBig(100);
      }
      var startsAtValue = trim(values.startsAt);
      if (!startsAtValue) {
        errors.startsAt = "Choose a time slot.";
      } else if (startsAtValue.length > 40) {
        errors.startsAt = tooBig(40);
      }
      var timeZoneValue = trim(values.timeZone);
      if (!timeZoneValue) {
        errors.timeZone = "Choose a time zone.";
      } else if (timeZoneValue.length > 64) {
        errors.timeZone = tooBig(64);
      }
      var name = trim(values.name);
      if (name.length < 2) {
        errors.name = "Enter your name.";
      } else if (name.length > 120) {
        errors.name = "Keep the name under 120 characters.";
      }
      var email = trim(values.email);
      if (!SCHEMA_EMAIL_RE.test(email)) {
        errors.email = "Enter a valid email address.";
      } else if (email.length > 254) {
        errors.email = "Keep the email under 254 characters.";
      }
      if (trim(values.phone).length > 40) {
        errors.phone = tooBig(40);
      }
      if (trim(values.company).length > 160) {
        errors.company = tooBig(160);
      }
      if (trim(values.notes).length > 4000) {
        errors.notes = tooBig(4000);
      }
      if (values.website.length > 200) {
        errors.website = tooBig(200);
      }
      return errors;
    }

    function locationLabel(type) {
      if (type.locationLabel) return type.locationLabel;
      var labels = {
        ONLINE: "Online",
        PHONE: "Phone",
        IN_PERSON: "In person",
      };
      return labels[type.locationType] || "Online";
    }

    function findNextAvailableDate(fromDate) {
      var type = getType();
      if (!type) return null;
      var days = 21;
      for (var offset = 0; offset < days; offset += 1) {
        var cursor = addDaysToDateKey(fromDate, offset);
        var slots;
        try {
          slots = generateSlots({
            date: cursor,
            timeZone: timeZone,
            rules: rules,
            durationMinutes: type.durationMinutes,
            minNoticeMinutes: type.minNoticeMinutes,
            maxAdvanceDays: type.maxAdvanceDays,
            now: new Date(),
          });
        } catch (error) {
          return null;
        }
        if (slots.length > 0) return cursor;
      }
      return null;
    }

    function requestNextAvailable(fromDate, mode) {
      var found = findNextAvailableDate(fromDate);
      if (!found) {
        notice =
          "No availability in the next three weeks from " +
          formatDayLabel(fromDate, timeZone) +
          ". Send an inquiry and a time can be arranged directly.";
        return false;
      }
      if (found === fromDate) {
        notice = null;
        return false;
      }
      dateOverride = found;
      notice =
        mode === "auto"
          ? "No times remain on " +
            formatDayLabel(fromDate, timeZone) +
            ". Showing the next available day: " +
            formatDayLabel(found, timeZone) +
            "."
          : "Showing the next available day: " +
            formatDayLabel(found, timeZone) +
            ".";
      return true;
    }

    function updateControls() {
      var date = currentDate();
      if (hiddenType) hiddenType.value = typeSlug;
      if (hiddenZone) hiddenZone.value = timeZone;
      if (hiddenStarts) hiddenStarts.value = selectedSlot() || "";
      if (typeSelect.value !== typeSlug) typeSelect.value = typeSlug;
      dateInput.min = today;
      if (dateInput.value !== date) dateInput.value = date;
    }

    function renderPanel() {
      var activeType = getType();
      if (!activeType) {
        panel.hidden = true;
        return;
      }
      panel.hidden = false;
      var errors = mergedErrors();

      var key = requestKey();
      var loading = slotState.key !== key;
      var slotError = loading ? null : slotState.error;
      var slots = loading ? [] : slotState.slots;
      var selected = selectedSlot();
      var date = currentDate();

      while (panel.firstChild) panel.removeChild(panel.firstChild);

      var summary = doc.createElement("div");
      summary.className = "booking-summary";
      var nameLine = doc.createElement("p");
      nameLine.textContent = activeType.name;
      var metaLine = doc.createElement("p");
      var metaText =
        activeType.durationMinutes +
        " minutes · " +
        locationLabel(activeType);
      if (activeType.priceLabel) metaText += " · " + activeType.priceLabel;
      metaLine.textContent = metaText;
      summary.appendChild(nameLine);
      summary.appendChild(metaLine);
      panel.appendChild(summary);

      if (activeType.description) {
        var description = doc.createElement("p");
        description.textContent = activeType.description;
        panel.appendChild(description);
      }

      var timesLabel = doc.createElement("p");
      timesLabel.className = "form-label";
      timesLabel.id = "booking-times-label";
      timesLabel.style.marginTop = "var(--space-4)";
      timesLabel.textContent = "Available times (" + timeZone + ")";
      panel.appendChild(timesLabel);

      if (loading) {
        var loadingText = doc.createElement("p");
        loadingText.className = "form-hint";
        loadingText.textContent = "Loading availability…";
        panel.appendChild(loadingText);
      } else if (slotError) {
        var errorText = doc.createElement("p");
        errorText.className = "form-error";
        errorText.textContent = slotError;
        panel.appendChild(errorText);
      } else if (slots.length === 0) {
        var empty = doc.createElement("div");
        empty.className = "slot-empty";
        var emptyHint = doc.createElement("p");
        emptyHint.className = "form-hint";
        emptyHint.textContent =
          "No slots on this date. Try another day, or let me find the next available one.";
        empty.appendChild(emptyHint);
        var nextButton = doc.createElement("button");
        nextButton.type = "button";
        nextButton.className = "btn btn--secondary";
        nextButton.textContent = "Show next available day";
        nextButton.addEventListener("click", function () {
          if (requestNextAvailable(date, "manual")) {
            refresh();
          } else {
            renderAll();
          }
        });
        empty.appendChild(nextButton);
        panel.appendChild(empty);
      } else {
        var grid = doc.createElement("div");
        grid.className = "slot-grid";
        grid.setAttribute("role", "group");
        grid.setAttribute("aria-labelledby", "booking-times-label");
        if (errors.startsAt) {
          grid.setAttribute("aria-describedby", "booking-startsAt-error");
        }
        slots.forEach(function (slot) {
          var chip = doc.createElement("button");
          chip.type = "button";
          chip.className =
            "slot-chip" + (selected === slot.startsAtIso ? " is-selected" : "");
          chip.textContent = slot.label;
          chip.addEventListener("click", function () {
            selection = { key: key, startsAt: slot.startsAtIso };
            delete clientErrors.startsAt;
            renderAll();
          });
          grid.appendChild(chip);
        });
        panel.appendChild(grid);
      }

      if (notice) {
        var noticeText = doc.createElement("p");
        noticeText.className = "form-hint";
        noticeText.setAttribute("role", "status");
        noticeText.textContent = notice;
        panel.appendChild(noticeText);
      }

      if (!loading && !slotError && slots.length > 0 && !selected) {
        var helper = doc.createElement("p");
        helper.className = "form-hint";
        helper.textContent = "Select a time above to continue.";
        panel.appendChild(helper);
      }

      if (errors.startsAt) {
        var startsError = doc.createElement("p");
        startsError.className = "form-error";
        startsError.id = "booking-startsAt-error";
        startsError.setAttribute("role", "alert");
        startsError.textContent = errors.startsAt;
        panel.appendChild(startsError);
      }
    }

    function renderBookingErrors() {
      var nameInput = form.querySelector("#booking-name");
      var emailInput = form.querySelector("#booking-email");
      var consentInput = form.querySelector('input[name="consent"]');
      var errors = mergedErrors();

      renderFieldError(
        form,
        nameInput,
        "booking-name-error",
        errors.name || "",
      );
      renderFieldError(
        form,
        emailInput,
        "booking-email-error",
        errors.email || "",
      );
      var consentLabel = consentInput
        ? consentInput.closest(".form-consent")
        : null;
      renderFieldError(
        form,
        consentInput,
        "booking-consent-error",
        errors.consent || "",
        consentLabel
          ? {
              tagName: "p",
              container: consentLabel.parentNode,
              after: consentLabel,
            }
          : null,
      );

      var summary = form.querySelector(".form-status");
      var hasErrors = Object.keys(clientErrors).length > 0;
      if (hasErrors) {
        if (!summary) {
          summary = doc.createElement("div");
          summary.className = "form-status form-status--error";
          summary.setAttribute("role", "alert");
          summary.tabIndex = -1;
          var line1 = doc.createElement("p");
          var strong = doc.createElement("strong");
          strong.textContent = "Please complete the required fields below.";
          line1.appendChild(strong);
          var line2 = doc.createElement("p");
          line2.textContent =
            "Add your name, email, choose an available time, and confirm you agree to be contacted. Nothing has been submitted yet.";
          summary.appendChild(line1);
          summary.appendChild(line2);
          var anchor =
            form.querySelector(".form-row--3") ||
            form.querySelector(".form-row");
          if (anchor && anchor.parentNode === form) {
            form.insertBefore(summary, anchor);
          } else {
            form.insertBefore(summary, form.firstChild);
          }
        }
      } else if (summary) {
        summary.remove();
      }
    }

    function renderAll() {
      updateControls();
      renderBookingErrors();
      renderPanel();
    }

    function clearClientError(field) {
      if (!(field in clientErrors)) return;
      delete clientErrors[field];
      renderBookingErrors();
      if (field === "startsAt") renderPanel();
    }

    function refresh() {
      updateControls();
      var key = requestKey();
      var type = getType();
      var date = currentDate();
      if (!typeSlug || !date || !type) {
        slotState = { key: "", slots: [], error: null };
        renderAll();
        return;
      }
      var slots = [];
      var error = null;
      try {
        slots = generateSlots({
          date: date,
          timeZone: timeZone,
          rules: rules,
          durationMinutes: type.durationMinutes,
          minNoticeMinutes: type.minNoticeMinutes,
          maxAdvanceDays: type.maxAdvanceDays,
          now: new Date(),
        });
      } catch (caught) {
        error =
          caught instanceof Error
            ? caught.message
            : "Availability could not be loaded.";
      }
      slotState = { key: key, slots: slots, error: error };

      if (!error && slots.length === 0 && !manualDate) {
        var scanKey = key;
        if (scannedRef !== scanKey) {
          scannedRef = scanKey;
          if (requestNextAvailable(date, "auto")) {
            refresh();
            return;
          }
        }
      }
      renderAll();
    }

    function clearSubmitError() {
      form.querySelectorAll("[data-submit-error]").forEach(function (node) {
        node.remove();
      });
    }

    function renderBookingMessage() {
      clearSubmitError();
      var text = serverMessage || submitErrorMessage;
      if (!text) return;
      var node = doc.createElement("p");
      node.className = "form-error";
      node.setAttribute("role", "alert");
      node.dataset.submitError = "true";
      node.textContent = text;
      if (btnGroup && btnGroup.parentNode === form) {
        form.insertBefore(node, btnGroup);
      } else if (submitButton) {
        form.insertBefore(node, submitButton);
      } else {
        form.appendChild(node);
      }
    }

    if (typeSelect) {
      typeSelect.addEventListener("change", function () {
        typeSlug = typeSelect.value;
        clearClientError("startsAt");
        refresh();
      });
    }

    if (dateInput) {
      var lastDateInputValue = null;
      var handleDateChange = function () {
        var nextValue = dateInput.value;
        if (lastDateInputValue === nextValue) return;
        lastDateInputValue = nextValue;
        manualDate = true;
        notice = null;
        dateOverride = nextValue;
        clearClientError("startsAt");
        refresh();
      };
      dateInput.addEventListener("input", handleDateChange);
      dateInput.addEventListener("change", handleDateChange);
    }

    if (zoneInput && zonePicker) {
      createTimeZonePicker({
        input: zoneInput,
        picker: zonePicker,
        detectedZone: detectedZone,
        zones: supportedTimeZones(),
        getValue: function () {
          return timeZone;
        },
        onChange: function (zone) {
          timeZone = zone;
          today = calendarDateInZone(timeZone);
          clearClientError("startsAt");
          refresh();
        },
      });
    }

    var nameInput = form.querySelector("#booking-name");
    var emailInput = form.querySelector("#booking-email");
    var consentInput = form.querySelector('input[name="consent"]');
    if (nameInput) {
      nameInput.addEventListener("input", function () {
        clearClientError("name");
      });
    }
    if (emailInput) {
      emailInput.addEventListener("input", function () {
        clearClientError("email");
      });
    }
    if (consentInput) {
      consentInput.addEventListener("change", function () {
        clearClientError("consent");
      });
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (submitting) return;

      var selected = selectedSlot();
      var name = trim(nameInput ? nameInput.value : "");
      var email = trim(emailInput ? emailInput.value : "");
      var consent = consentInput && consentInput.checked;
      var problems = {};

      if (name.length < 2) {
        problems.name = "Enter your name.";
      }
      if (!email) {
        problems.email = "Enter your email address.";
      } else if (!EMAIL_RE.test(email)) {
        problems.email = "Enter a valid email address.";
      }
      if (!selected) {
        problems.startsAt = "Choose an available time above.";
      }
      if (!consent) {
        problems.consent =
          "Please confirm that you agree to be contacted about this appointment.";
      }

      var problemKeys = Object.keys(problems);
      if (problemKeys.length > 0) {
        clientErrors = problems;
        renderAll();
        if (problemKeys.length > 1) {
          var summary = form.querySelector(".form-status");
          if (summary && typeof summary.focus === "function") summary.focus();
        } else if (problemKeys[0] === "startsAt") {
          var chip = form.querySelector(".slot-chip");
          if (chip && typeof chip.focus === "function") chip.focus();
        } else {
          var field = form.elements.namedItem(problemKeys[0]);
          if (field && typeof field.focus === "function") field.focus();
        }
        return;
      }

      var honeypot = form.querySelector('input[name="website"]');
      if (honeypot && trim(honeypot.value).length > 0) {
        window.location.assign(BOOKING_CONFIRMED_PATH);
        return;
      }

      clientErrors = {};
      serverErrors = {};
      serverMessage = "";
      submitErrorMessage = "";
      var rawValues = {
        typeSlug: hiddenType ? hiddenType.value : typeSlug,
        startsAt: hiddenStarts ? hiddenStarts.value : selected || "",
        timeZone: hiddenZone ? hiddenZone.value : timeZone,
        name: nameInput ? nameInput.value : "",
        email: emailInput ? emailInput.value : "",
        phone: (form.querySelector('[name="phone"]') || {}).value || "",
        company: (form.querySelector('[name="company"]') || {}).value || "",
        notes: (form.querySelector('[name="notes"]') || {}).value || "",
        consent: consentInput && consentInput.checked ? "on" : "",
        website: honeypot ? honeypot.value : "",
      };
      var schemaErrors = serverSchemaErrors(rawValues);
      if (Object.keys(schemaErrors).length > 0) {
        serverErrors = schemaErrors;
        serverMessage = "Please check the highlighted fields.";
        renderAll();
        renderBookingMessage();
        return;
      }
      if (rawValues.consent !== "on") {
        serverErrors = { consent: "Consent is required." };
        serverMessage =
          "Please confirm that you agree to be contacted about this appointment.";
        renderAll();
        renderBookingMessage();
        return;
      }
      renderAll();
      renderBookingMessage();
      submitting = true;
      setButtonBusy(submitButton, true, "Sending request…");

      postFormSubmit(collectFormPayload(form))
        .then(function () {
          var reference = randomReference("APT");
          window.location.assign(
            BOOKING_CONFIRMED_PATH +
              "?ref=" +
              encodeURIComponent(reference),
          );
        })
        .catch(function () {
          submitting = false;
          setButtonBusy(submitButton, false, "Sending request…");
          submitErrorMessage =
            "The appointment request could not be submitted. Please try again, or email directly if the problem continues.";
          renderBookingMessage();
        });
    });

    refresh();
  }

  /* ------------------------------------------------------------------ */
  /* Thank-you and booking-confirmed pages                               */
  /* ------------------------------------------------------------------ */

  function trackConversion(name, properties) {
    var detail = Object.assign({ name: name }, properties || {});
    try {
      window.dispatchEvent(
        new CustomEvent("aminsharif:conversion", { detail: detail }),
      );
    } catch (error) {
      /* never break the page */
    }
    try {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push(Object.assign({ event: name }, properties || {}));
    } catch (error) {
      /* never break the page */
    }
  }

  function referenceNotice(reference, marginStyle) {
    var notice = doc.createElement("p");
    notice.className = "notice";
    if (marginStyle) notice.setAttribute("style", marginStyle);
    var icon = doc.createElement("i");
    icon.className = "fas fa-file-lines";
    icon.setAttribute("aria-hidden", "true");
    notice.appendChild(icon);
    var span = doc.createElement("span");
    span.appendChild(doc.createTextNode("Your reference is "));
    var strong = doc.createElement("strong");
    strong.textContent = reference;
    span.appendChild(strong);
    span.appendChild(doc.createTextNode(". Keep it for follow-up."));
    notice.appendChild(span);
    return notice;
  }

  function initConversionPages() {
    var path = window.location.pathname.replace(/\/+$/, "") || "/";
    var eventPath = path;
    var params = new URLSearchParams(window.location.search);

    if (path === THANK_YOU_PATH.replace(/\/+$/, "")) {
      var rawKind = params.get("kind");
      var kind = trim(rawKind) === "proposal" ? "proposal" : "contact";
      var rawRef = params.get("ref");
      var reference = trim(rawRef) || null;

      if (kind === "proposal") {
        var eyebrow = doc.querySelector(".section-head .eyebrow");
        if (eyebrow) eyebrow.textContent = "Proposal request received";
      }

      if (reference) {
        var head = doc.querySelector(".section-head");
        var lead = head ? head.querySelector(".section-lead") : null;
        if (head && lead && !head.querySelector(".notice")) {
          var notice = referenceNotice(reference, "margin-top:var(--space-6)");
          head.insertBefore(notice, lead.nextSibling);
        }
      }

      trackConversion("lead_submitted", {
        path: eventPath,
        kind: kind,
      });
      return;
    }

    if (path === BOOKING_CONFIRMED_PATH.replace(/\/+$/, "")) {
      var rawRefBooking = params.get("ref");
      var bookingRef = trim(rawRefBooking) || null;
      var panel = doc.querySelector("main .panel");
      if (bookingRef && panel && !panel.querySelector(".notice")) {
        var bookingNotice = referenceNotice(
          bookingRef,
          "margin-bottom:var(--space-5)",
        );
        panel.insertBefore(bookingNotice, panel.firstChild);
      }
      trackConversion("booking_requested", {
        path: eventPath,
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Boot                                                                */
  /* ------------------------------------------------------------------ */

  function init() {
    initHeader();
    initReveal();
    initVideoFacades();

    doc.querySelectorAll("form.form").forEach(function (form) {
      if (form.dataset.enhanced === "true") return;
      form.dataset.enhanced = "true";
      if (form.querySelector("#booking-type")) {
        initBookingForm(form);
      } else if (form.querySelector('input[name="kind"]')) {
        initLeadForm(form);
      }
    });

    initPricingCalculator();
    initConversionPages();
  }

  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
