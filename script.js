/* ═══════════════════════════════════════════════
   PetroLogis — Dashboard · GSAP + Chart.js
   ═══════════════════════════════════════════════ */

gsap.registerPlugin(ScrollTrigger);

const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const isDesktop = () => window.innerWidth >= 900;

const loader = document.getElementById("loader");
const dashboardHome = document.getElementById("dashboardHome");
const topbar = document.getElementById("topbar");
const fab = document.querySelector(".chatbot-fab");
const progressBar = document.getElementById("progressBar");
const dots = Array.from(document.querySelectorAll(".dot"));

let hScroll = null; // ScrollTrigger du défilement horizontal
let chartsBuilt = false;
let countersDone = false;
let suspendedDashboardTriggers = [];

/* Prépare les titres de panneaux pour une révélation de couleur mot par mot. */
function prepareScrollColorText() {
  if (prefersReduced) return [];

  return gsap.utils.toArray(".panel__head").map((header) => {
    const elements = header.querySelectorAll(".panel__title, .panel__sub");

    elements.forEach((element) => {
      const text = element.textContent.trim();
      element.setAttribute("aria-label", text);
      element.textContent = "";

      text.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) {
          element.append(document.createTextNode(part));
          return;
        }

        const word = document.createElement("span");
        word.className = "scroll-word";
        word.setAttribute("aria-hidden", "true");
        word.textContent = part;
        element.append(word);
      });

      element.classList.add("scroll-color-text");
    });

    return {
      header,
      words: Array.from(header.querySelectorAll(".scroll-word")),
    };
  });
}

const scrollColorGroups = prepareScrollColorText();

function getWordTargetColor(word) {
  return word.closest(".panel__title") ? "#f1f5f9" : "#94a3b8";
}

/* ───────────────────────────────
   1. PRELOADER
   ─────────────────────────────── */
(function initLoader() {
  const logo = document.getElementById("loaderLogo");
  logo.innerHTML = logo.textContent
    .split("")
    .map((c) => `<span class="ch">${c}</span>`)
    .join("");

  if (prefersReduced) {
    loader.style.display = "none";
    document.body.classList.remove("dashboard-entry-pending");
    dashboardHome.classList.remove("dashboard-home--waiting");
    dashboardHome.removeAttribute("inert");
    dashboardHome.removeAttribute("aria-hidden");
    topbar.classList.add("is-visible");
    fab.classList.add("is-visible");
    buildCharts();
    animateCounters();
    return;
  }

  const count = { v: 0 };
  const countEl = document.getElementById("loaderCount");

  const tl = gsap.timeline();
  tl.from(".loader__logo .ch", {
    yPercent: 110,
    opacity: 0,
    duration: 0.8,
    stagger: 0.05,
    ease: "power4.out",
  })
    .from(".loader__sub", { opacity: 0, y: 12, duration: 0.5, ease: "power2.out" }, "-=0.4")
    .from(".loader__meter", { opacity: 0, duration: 0.4 }, "-=0.3")
    .to(count, {
      v: 100,
      duration: 1.9,
      ease: "power2.inOut",
      onUpdate: () => (countEl.textContent = Math.round(count.v) + "%"),
    })
    .to("#loaderBar", { scaleX: 1, duration: 1.9, ease: "power2.inOut" }, "<")
    .call(() => loader.classList.add("is-complete"))
    .call(enableDashboardEntry);
})();

function enableDashboardEntry() {
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  window.scrollTo(0, 0);

  suspendedDashboardTriggers = ScrollTrigger.getAll();
  suspendedDashboardTriggers.forEach((trigger) => trigger.disable(false));

  loader.classList.add("is-ready");
  document.body.classList.add("dashboard-entry-active");

  let entryComplete = false;
  const entryTimeline = gsap.timeline({
    scrollTrigger: {
      trigger: dashboardHome,
      start: "top bottom",
      end: "top top",
      scrub: 0.55,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        if (!entryComplete && self.progress >= 0.995) {
          entryComplete = true;
          finishDashboardEntry(entryTimeline);
        }
      },
    },
  });

  entryTimeline
    .to(".loader__inner", { opacity: 0, y: -48, ease: "none" }, 0)
    .to(dashboardHome, {
      borderTopLeftRadius: 0,
      borderTopRightRadius: 0,
      ease: "none",
    }, 0);

  ScrollTrigger.refresh();
}

function finishDashboardEntry(entryTimeline) {
  const entryTrigger = entryTimeline.scrollTrigger;
  if (entryTrigger) entryTrigger.kill(false);
  entryTimeline.kill();

  dashboardHome.classList.remove("dashboard-home--waiting");
  dashboardHome.removeAttribute("inert");
  dashboardHome.removeAttribute("aria-hidden");
  loader.remove();

  document.body.classList.remove("dashboard-entry-pending", "dashboard-entry-active");
  window.scrollTo(0, 0);
  gsap.set(dashboardHome, { clearProps: "border-radius" });

  suspendedDashboardTriggers.forEach((trigger) => trigger.enable(false, false));
  suspendedDashboardTriggers = [];
  ScrollTrigger.refresh();
}

/* ───────────────────────────────
   2. RIDEAU DU HERO
   Le hero reste épinglé pendant que le dashboard glisse par-dessus.
   ─────────────────────────────── */
if (!prefersReduced) {
  ScrollTrigger.create({
    trigger: ".hero",
    start: "top top",
    end: () => "+=" + document.querySelector(".hero-spacer").offsetHeight,
    pin: true,
    pinSpacing: false,
    invalidateOnRefresh: true,
  });
}

/* ───────────────────────────────
   3. PANNEAUX ALTERNÉS ET SUPERPOSÉS
   ─────────────────────────────── */
const mm = gsap.matchMedia();

mm.add("(min-width: 900px) and (prefers-reduced-motion: no-preference)", () => {
  const panels = gsap.utils.toArray(".panel");
  const panelTimeline = gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: {
      id: "hscroll",
      trigger: "#hWrap",
      start: "top top",
      end: () => "+=" + window.innerHeight * (panels.length - 1) * 1.15,
      scrub: 1.15,
      pin: true,
      anticipatePin: 1,
      invalidateOnRefresh: true,
      onUpdate: (self) => updateActiveDot(self.progress),
    },
  });
  hScroll = panelTimeline.scrollTrigger;

  panels.forEach((panel, index) => {
    gsap.set(panel, { zIndex: index + 1, clipPath: "inset(0 0% 0 0%)" });
    gsap.set(panel.querySelectorAll("[data-animate]:not(.panel__head)"), {
      y: 42,
      opacity: 0,
    });
  });

  // Le premier panneau est déjà en place et se révèle normalement.
  const firstPanel = panels[0];
  const firstItems = firstPanel.querySelectorAll("[data-animate]:not(.panel__head)");
  const firstColorGroup = scrollColorGroups.find((group) => group.header.closest(".panel") === firstPanel);
  gsap.set(firstItems, { y: 0, opacity: 1 });

  ScrollTrigger.create({
    trigger: "#hWrap",
    start: "top 78%",
    once: true,
    onEnter: () => onPanelEnter(firstPanel.id),
  });

  if (firstColorGroup?.words.length) {
    gsap.to(firstColorGroup.words, {
      color: (_, word) => getWordTargetColor(word),
      stagger: 0.045,
      ease: "none",
      scrollTrigger: {
        trigger: "#hWrap",
        start: "top 90%",
        end: "top 28%",
        scrub: 0.6,
      },
    });
  }

  panels.slice(1).forEach((panel, index) => {
    const slideDuration = 1;
    const centeredPause = 0.45;
    const position = centeredPause + index * (slideDuration + centeredPause);
    const previousPanel = panels[index];
    const isLastPanel = index === panels.length - 2;
    const comesFromRight = index % 2 === 0;
    const initialState = isLastPanel
      ? { xPercent: 0, yPercent: 100 }
      : { xPercent: comesFromRight ? 100 : -100, yPercent: 0 };

    gsap.set(panel, initialState);

    const items = panel.querySelectorAll("[data-animate]:not(.panel__head)");
    const colorGroup = scrollColorGroups.find((group) => group.header.closest(".panel") === panel);
    const previousPanelMask = isLastPanel
      ? "inset(0 0% 100% 0%)"
      : comesFromRight
        ? "inset(0 100% 0% 0%)"
        : "inset(0 0% 0% 100%)";

    panelTimeline
      .to(panel, { xPercent: 0, yPercent: 0, duration: slideDuration }, position)
      .to(previousPanel, { clipPath: previousPanelMask, duration: slideDuration }, position)
      .call(() => onPanelEnter(panel.id), null, position + slideDuration * 0.52)
      .to(items, {
        y: 0,
        opacity: 1,
        duration: 0.34,
        stagger: 0.035,
      }, position + slideDuration * 0.5);

    if (colorGroup?.words.length) {
      panelTimeline.to(colorGroup.words, {
        color: (_, word) => getWordTargetColor(word),
        duration: 0.3,
        stagger: 0.03,
      }, position + slideDuration * 0.48);
    }
  });

  return () => { hScroll = null; };
});

/* Mobile / reduced motion : révélations verticales classiques */
mm.add("(max-width: 899px), (prefers-reduced-motion: reduce)", () => {
  gsap.utils.toArray(".panel").forEach((panel) => {
    const items = panel.querySelectorAll("[data-animate]:not(.panel__head)");
    if (prefersReduced) {
      onPanelEnter(panel.id);
      return;
    }
    gsap.from(items, {
      y: 50,
      opacity: 0,
      duration: 0.8,
      stagger: 0.08,
      ease: "power3.out",
      scrollTrigger: {
        trigger: panel,
        start: "top 75%",
        once: true,
        onEnter: () => onPanelEnter(panel.id),
      },
    });

    const colorGroup = scrollColorGroups.find((group) => group.header.closest(".panel") === panel);
    if (colorGroup?.words.length) {
      gsap.to(colorGroup.words, {
        color: (_, word) => getWordTargetColor(word),
        stagger: 0.09,
        ease: "none",
        scrollTrigger: {
          trigger: colorGroup.header,
          start: "top 88%",
          end: "top 42%",
          scrub: 0.65,
        },
      });
    }
  });
});

function onPanelEnter(id) {
  if (id === "panel-kpi") animateCounters();
  if (id === "panel-charts") buildCharts();
}

/* ───────────────────────────────
   4. COMPTEURS KPI
   ─────────────────────────────── */
function animateCounters() {
  if (countersDone) return;
  countersDone = true;
  document.querySelectorAll(".kpi__value").forEach((el) => {
    const target = +el.dataset.value;
    if (prefersReduced) {
      el.textContent = target.toLocaleString("fr-FR");
      return;
    }
    const obj = { v: 0 };
    gsap.to(obj, {
      v: target,
      duration: 1.6,
      ease: "power3.out",
      onUpdate: () => (el.textContent = Math.round(obj.v).toLocaleString("fr-FR")),
    });
  });
}

/* ───────────────────────────────
   5. GRAPHIQUES (Chart.js)
   Palette validée (surface sombre) :
   bleu #3987e5 · vert #199e70 / #008300 · ambre #c98500 · rouge #e0405c
   ─────────────────────────────── */
function buildCharts() {
  if (chartsBuilt || typeof Chart === "undefined") return;
  chartsBuilt = true;

  Chart.defaults.font.family = "'Inter', sans-serif";
  Chart.defaults.font.size = 11.5;
  Chart.defaults.color = "#94a3b8";
  Chart.defaults.borderColor = "rgba(255,255,255,0.06)";
  Chart.defaults.animation.duration = prefersReduced ? 0 : 1100;
  Chart.defaults.animation.easing = "easeOutQuart";

  const tooltip = {
    backgroundColor: "#0b1120",
    borderColor: "rgba(255,255,255,0.14)",
    borderWidth: 1,
    titleColor: "#f1f5f9",
    bodyColor: "#94a3b8",
    padding: 12,
    cornerRadius: 10,
    displayColors: true,
    boxPadding: 4,
  };

  /* Demandes par service — une seule mesure → une seule teinte */
  new Chart(document.getElementById("chartServices"), {
    type: "bar",
    data: {
      labels: ["Production", "Maintenance", "Logistique", "HSE", "Admin."],
      datasets: [{
        label: "Demandes",
        data: [72, 58, 47, 39, 32],
        backgroundColor: "#3987e5",
        hoverBackgroundColor: "#5598e7",
        borderRadius: { topLeft: 4, topRight: 4 },
        barPercentage: 0.55,
        categoryPercentage: 0.75,
      }],
    },
    options: {
      maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip },
      scales: {
        x: { grid: { display: false } },
        y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: "rgba(255,255,255,0.05)" } },
      },
    },
  });

  /* Demandes par statut — anneau, ordre circulaire validé */
  new Chart(document.getElementById("chartStatuts"), {
    type: "doughnut",
    data: {
      labels: ["Validées", "En attente", "Rejetées", "En cours"],
      datasets: [{
        data: [176, 32, 18, 22],
        backgroundColor: ["#008300", "#c98500", "#e0405c", "#3987e5"],
        borderColor: "#0b1120",
        borderWidth: 3,
        hoverOffset: 8,
      }],
    },
    options: {
      maintainAspectRatio: false,
      cutout: "68%",
      layout: { padding: 8 },
      plugins: {
        legend: {
          position: "right",
          labels: {
            usePointStyle: true,
            pointStyle: "circle",
            boxWidth: 8,
            padding: 14,
            generateLabels(chart) {
              const d = chart.data;
              return d.labels.map((label, i) => ({
                text: `${label} — ${d.datasets[0].data[i]}`,
                fillStyle: d.datasets[0].backgroundColor[i],
                strokeStyle: "transparent",
                fontColor: "#94a3b8",
                index: i,
              }));
            },
          },
        },
        tooltip,
      },
    },
  });

  /* Commandes par fournisseur — barres horizontales, une teinte */
  new Chart(document.getElementById("chartFournisseurs"), {
    type: "bar",
    data: {
      labels: ["SahelPetro Équip.", "TechnoForage SA", "Africa Drilling", "Mauritanie Oil", "GlobalPipe Ind."],
      datasets: [{
        label: "Commandes",
        data: [34, 28, 22, 17, 11],
        backgroundColor: "#3987e5",
        hoverBackgroundColor: "#5598e7",
        borderRadius: { topRight: 4, bottomRight: 4 },
        barPercentage: 0.55,
        categoryPercentage: 0.75,
      }],
    },
    options: {
      indexAxis: "y",
      maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip },
      scales: {
        x: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: "rgba(255,255,255,0.05)" } },
        y: { grid: { display: false } },
      },
    },
  });

  /* Évolution mensuelle — 2 séries (paire bleu/vert validée) */
  const evoCtx = document.getElementById("chartEvolution");
  const grad = evoCtx.getContext("2d").createLinearGradient(0, 0, 0, 200);
  grad.addColorStop(0, "rgba(57,135,229,0.22)");
  grad.addColorStop(1, "rgba(57,135,229,0)");

  new Chart(evoCtx, {
    type: "line",
    data: {
      labels: ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin"],
      datasets: [
        {
          label: "Émises",
          data: [28, 35, 41, 38, 52, 54],
          borderColor: "#3987e5",
          backgroundColor: grad,
          fill: true,
          tension: 0.4,
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 5,
          pointHoverBackgroundColor: "#3987e5",
          pointHoverBorderColor: "#0b1120",
          pointHoverBorderWidth: 2,
        },
        {
          label: "Validées",
          data: [21, 27, 33, 30, 41, 24],
          borderColor: "#199e70",
          borderDash: [6, 4],
          fill: false,
          tension: 0.4,
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 5,
          pointHoverBackgroundColor: "#199e70",
          pointHoverBorderColor: "#0b1120",
          pointHoverBorderWidth: 2,
        },
      ],
    },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          position: "top",
          align: "end",
          labels: { usePointStyle: true, pointStyle: "circle", boxWidth: 8, padding: 16 },
        },
        tooltip,
      },
      scales: {
        x: { grid: { display: false } },
        y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: "rgba(255,255,255,0.05)" } },
      },
    },
  });
}

/* ───────────────────────────────
   6. TOPBAR / FAB / PROGRESSION / DOTS
   ─────────────────────────────── */
ScrollTrigger.create({
  trigger: ".hero-spacer",
  start: "30% top",
  onEnter: () => { topbar.classList.add("is-visible"); fab.classList.add("is-visible"); },
  onLeaveBack: () => { topbar.classList.remove("is-visible"); fab.classList.remove("is-visible"); },
});

const setProgress = gsap.quickSetter(progressBar, "scaleX");
ScrollTrigger.create({
  start: 0,
  end: "max",
  invalidateOnRefresh: true,
  onUpdate: (self) => setProgress(self.progress),
});

function updateActiveDot(hProgress) {
  const idx = 1 + Math.round(hProgress * 3);
  setActiveDot(Math.min(idx, 4));
}
function setActiveDot(i) {
  dots.forEach((d, k) => d.classList.toggle("is-active", k === i));
  document.querySelectorAll(".topbar__nav button").forEach((b) => {
    b.classList.toggle("is-active", +b.dataset.goto === i);
  });
}
ScrollTrigger.create({
  trigger: ".hero",
  start: "top top",
  end: () => "+=" + document.querySelector(".hero-spacer").offsetHeight * 0.9,
  onToggle: (self) => { if (self.isActive) setActiveDot(0); },
});

/* Navigation (dots, topbar, CTA hero) */
document.querySelectorAll("[data-goto]").forEach((el) => {
  el.addEventListener("click", (e) => {
    e.preventDefault();
    const i = +el.dataset.goto;
    let y = 0;
    if (i > 0) {
      if (hScroll) {
        y = hScroll.start + ((hScroll.end - hScroll.start) * (i - 1)) / 3 + 2;
      } else {
        const panel = document.querySelectorAll(".panel")[i - 1];
        y = panel.getBoundingClientRect().top + window.scrollY;
      }
    }
    window.scrollTo({ top: y, behavior: prefersReduced ? "auto" : "smooth" });
  });
});

/* ───────────────────────────────
   7. ONGLETS DES TABLEAUX
   ─────────────────────────────── */
document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => {
      t.classList.remove("is-active");
      t.setAttribute("aria-selected", "false");
    });
    tab.classList.add("is-active");
    tab.setAttribute("aria-selected", "true");

    const target = document.getElementById("t-" + tab.dataset.tab);
    document.querySelectorAll(".table").forEach((t) => t.classList.remove("is-active"));
    target.classList.add("is-active");
    if (!prefersReduced) {
      gsap.fromTo(target, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.45, ease: "power2.out" });
    }
    applyFilters();
  });
});

/* ───────────────────────────────
   8. FILTRES
   ─────────────────────────────── */
const selService = document.getElementById("fService");
const selStatut = document.getElementById("fStatut");
const selPeriode = document.getElementById("fPeriode");
const selFournisseur = document.getElementById("fFournisseur");

function applyFilters() {
  const f = {
    service: selService.value,
    statut: selStatut.value,
    mois: selPeriode.value,
    fournisseur: selFournisseur.value,
  };
  document.querySelectorAll(".table").forEach((table) => {
    let visible = 0;
    table.querySelectorAll("tbody tr:not(.table-empty)").forEach((tr) => {
      const ok =
        (!f.service || !tr.dataset.service || tr.dataset.service === f.service) &&
        (!f.statut || !tr.dataset.statut || tr.dataset.statut === f.statut) &&
        (!f.mois || !tr.dataset.mois || tr.dataset.mois === f.mois) &&
        (!f.fournisseur || !tr.dataset.fournisseur || tr.dataset.fournisseur === f.fournisseur);
      tr.style.display = ok ? "" : "none";
      if (ok) visible++;
    });
    table.classList.toggle("is-filtered-empty", visible === 0);
  });
}
[selService, selStatut, selPeriode, selFournisseur].forEach((s) => s.addEventListener("change", applyFilters));
document.getElementById("fReset").addEventListener("click", () => {
  [selService, selStatut, selPeriode, selFournisseur].forEach((s) => (s.value = ""));
  applyFilters();
});

/* ───────────────────────────────
   9. EFFET SPOTLIGHT (cartes actions)
   ─────────────────────────────── */
document.querySelectorAll(".action").forEach((card) => {
  card.addEventListener("mousemove", (e) => {
    const r = card.getBoundingClientRect();
    card.style.setProperty("--mx", ((e.clientX - r.left) / r.width) * 100 + "%");
    card.style.setProperty("--my", ((e.clientY - r.top) / r.height) * 100 + "%");
  });
});

/* Recalcule les positions après chargement complet (polices, vidéo) */
window.addEventListener("load", () => ScrollTrigger.refresh());
