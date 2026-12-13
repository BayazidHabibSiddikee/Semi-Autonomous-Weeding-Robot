(() => {
  "use strict";
  if (window.__SWORD_GUIDE_LOADED__) return;
  window.__SWORD_GUIDE_LOADED__ = true;

  const projects = {
    swordhall: { label: "SwordHall", url: "https://swordhall.tech/" },
    mechasim: { label: "MechaSim", url: "https://sim.swordhall.tech/" },
    swordcli: { label: "SwordCLI", url: "https://swordcli.swordhall.tech/" },
    rover: { label: "RoboFarma", url: "https://rover.swordhall.tech/" },
    kathchorki: { label: "Kathchorki", url: "https://kathchorki.swordhall.tech/" },
    support: { label: "Support portal", url: "https://swordhall.tech/support/" },
    mechasimSource: { label: "MechaSim source", url: "https://github.com/BayazidHabibSiddikee/MechaSim" },
    mechasimReleases: { label: "MechaSim releases", url: "https://github.com/BayazidHabibSiddikee/MechaSim/releases" },
    swordcliSource: { label: "SwordCLI source", url: "https://github.com/BayazidHabibSiddikee/Sword-CLI" },
    swordcliReleases: { label: "SwordCLI releases", url: "https://github.com/BayazidHabibSiddikee/Sword-CLI/releases" },
    roverSource: { label: "RoboFarma source", url: "https://github.com/BayazidHabibSiddikee/Semi-Autonomous-Weeding-Robot" },
    swordnoteSource: { label: "SwordNote source", url: "https://github.com/BayazidHabibSiddikee/SwordNote" },
    contact: { label: "Contact SwordHall", url: "mailto:hello@swordhall.tech" }
  };

  const answers = [
    { id: "projects", question: "Show me all projects", answer: "Here are the places across the Hall. Each project has its own site or source repository.", links: ["swordhall","mechasim","swordcli","rover","kathchorki"] },
    { id: "mechasim", question: "What is MechaSim?", answer: "MechaSim is an engineering workbench for fluid-power, electrical, control, PCB/ECAD and 3D Digital Twin workflows. Its product page explains current capabilities and the development roadmap. The interactive workbench is being hosted separately, so this guide does not pretend that it is already live at this address.", links: ["mechasim","mechasimSource"] },
    { id: "design", question: "Where can I design and simulate?", answer: "MechaSim is the engineering project for circuit design and multi-domain simulation. Open its product page to see what is available, or inspect the source. The public workbench address will be added when its separate hosting is ready.", links: ["mechasim","mechasimSource"] },
    { id: "swordcli", question: "What is SwordCLI?", answer: "SwordCLI is a terminal-first coding agent and engineering toolset. Its website explains the project, while GitHub contains the source and release information.", links: ["swordcli","swordcliSource","swordcliReleases"] },
    { id: "rover", question: "Show me the robotics project", answer: "RoboFarma is an interactive AgriTech robotics lab featuring a simulated weeding rover, field experiments, crop vision and navigation work.", links: ["rover","roverSource"] },
    { id: "kathchorki", question: "Where is Kathchorki?", answer: "Kathchorki is the creative shop for stories and wooden products. The shop is hosted separately; this guide only takes you there.", links: ["kathchorki"] },
    { id: "downloads", question: "Where can I download software?", answer: "Use each project's release page to see what has actually been published. A roadmap may describe planned builds; only assets listed in Releases should be treated as downloadable releases.", links: ["mechasimReleases","swordcliReleases"] },
    { id: "support", question: "How can I support the work?", answer: "The SwordHall support portal collects the available support routes, including RedotPay and SupportKori. You can also help by trying projects, reporting issues and sharing them with other builders.", links: ["support"] },
    { id: "chatbot", question: "Are you a chatbot?", answer: "No. I am a small navigation guide with predefined questions and written answers. I do not call an AI model, accept free-form prompts, store a conversation, or send messages anywhere. I just help you find the right project or page.", links: ["swordhall"] },
    { id: "contact", question: "How do I contact SwordHall?", answer: "For general enquiries, collaborations and questions, use the SwordHall contact address or open the support portal.", links: ["contact","support"] }
  ];

  const locationLabel = () => {
    const host = window.location.hostname.toLowerCase();
    const path = window.location.pathname.toLowerCase();
    if (host === "kathchorki.swordhall.tech") return "Kathchorki";
    if (host.includes("swordcli") || host === "cli.swordhall.tech") return "SwordCLI";
    if (host === "rover.swordhall.tech" || host.includes("weeding-robot")) return "RoboFarma";
    if (host === "sim.swordhall.tech") return "MechaSim";
    if (host === "workbench.swordhall.tech") return "MechaSim Workbench";
    if (host === "swordhall.tech" || host === "www.swordhall.tech") return path.startsWith("/support") ? "SwordHall Support" : "SwordHall";
    return "SwordHall projects";
  };

  const host = document.createElement("div");
  host.id = "sword-guide-widget";
  host.style.cssText = "position:fixed;right:0;bottom:0;z-index:2147483000;width:0;height:0;overflow:visible;";
  const shadow = host.attachShadow({ mode: "open" });

  shadow.innerHTML = `
    <style>
      :host { all: initial; } * { box-sizing: border-box; } [hidden] { display: none !important; }
      .sg-launcher {
        position: fixed; right: 22px; bottom: 22px; z-index: 2; width: 54px; height: 54px;
        display: grid; place-items: center; border: 1px solid rgba(239,162,27,.56); border-radius: 50%;
        background: radial-gradient(circle at 32% 24%, #252b35, #0b0e13 72%); color: #f5b13c;
        cursor: pointer; box-shadow: 0 8px 28px rgba(0,0,0,.36), 0 0 24px rgba(239,162,27,.13);
        transition: transform .22s ease, border-color .22s ease, box-shadow .22s ease; -webkit-tap-highlight-color: transparent;
      }
      .sg-launcher:hover { transform: translateY(-3px) scale(1.04); border-color: #ffc45f; box-shadow: 0 10px 34px rgba(0,0,0,.42), 0 0 30px rgba(239,162,27,.22); }
      .sg-launcher:focus-visible, .sg-panel button:focus-visible, .sg-panel a:focus-visible { outline: 2px solid #f4b442; outline-offset: 3px; }
      .sg-launcher svg { width: 31px; height: 31px; overflow: visible; animation: sg-drift 4.8s ease-in-out infinite; }
      .sg-launcher .sg-blade { animation: sg-shimmer 5.8s ease-in-out infinite; }
      .sg-launcher .sg-ping { position: absolute; inset: -5px; border: 1px solid rgba(239,162,27,.22); border-radius: 50%; animation: sg-pulse 3.2s ease-out infinite; pointer-events: none; }
      @keyframes sg-drift { 0%,100% { transform: rotate(-10deg) translateY(0); } 50% { transform: rotate(-4deg) translateY(-3px); } }
      @keyframes sg-shimmer { 0%,20%,100% { opacity: .75; } 34% { opacity: 1; } 48% { opacity: .5; } }
      @keyframes sg-pulse { 0% { transform: scale(.88); opacity: .5; } 85%,100% { transform: scale(1.22); opacity: 0; } }
      .sg-panel {
        position: fixed; right: 22px; bottom: 88px; z-index: 1; width: min(366px, calc(100vw - 28px));
        max-height: min(590px, calc(100dvh - 120px)); display: flex; flex-direction: column; overflow: hidden;
        border: 1px solid rgba(173,185,202,.24); border-radius: 17px;
        background: linear-gradient(152deg, #151a22 0%, #0d1016 72%); color: #edf0f3;
        font: 13px/1.5 ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        box-shadow: 0 22px 70px rgba(0,0,0,.58), 0 0 38px rgba(239,162,27,.08); transform-origin: bottom right;
        animation: sg-panel-in .18s ease-out;
      }
      @keyframes sg-panel-in { from { opacity: 0; transform: translateY(9px) scale(.97); } to { opacity: 1; transform: none; } }
      .sg-head { display: flex; align-items: center; gap: 11px; padding: 14px 15px; border-bottom: 1px solid rgba(190,200,214,.12); background: linear-gradient(90deg, rgba(239,162,27,.08), transparent 72%); }
      .sg-brand-mark { width: 33px; height: 33px; display: grid; place-items: center; flex: 0 0 auto; border: 1px solid rgba(239,162,27,.34); border-radius: 10px; color: #f4b342; background: rgba(239,162,27,.07); }
      .sg-brand-mark svg { width: 21px; height: 21px; }
      .sg-head-copy { min-width: 0; flex: 1; } .sg-title { color: #f4f3ef; font-size: 12px; font-weight: 750; letter-spacing: .13em; }
      .sg-context { margin-top: 2px; color: #929aa6; font-size: 10px; }
      .sg-close { width: 30px; height: 30px; border: 1px solid rgba(190,200,214,.16); border-radius: 9px; background: transparent; color: #c1c7cf; font-size: 18px; cursor: pointer; }
      .sg-close:hover { border-color: rgba(239,162,27,.5); color: #ffc45f; }
      .sg-body { min-height: 0; display: flex; flex-direction: column; gap: 12px; padding: 14px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: rgba(239,162,27,.35) transparent; }
      .sg-message { max-width: 94%; padding: 11px 12px; border: 1px solid rgba(184,195,210,.12); border-radius: 12px 12px 12px 4px; background: rgba(255,255,255,.045); color: #d6dbe1; font-size: 12px; line-height: 1.65; }
      .sg-user { align-self: flex-end; max-width: 88%; border-color: rgba(239,162,27,.21); border-radius: 12px 12px 4px 12px; background: rgba(239,162,27,.09); color: #f5e9d1; }
      .sg-answer { align-self: flex-start; } .sg-kicker { margin: 3px 0 -5px; color: #818b98; font-size: 9px; font-weight: 700; letter-spacing: .13em; text-transform: uppercase; }
      .sg-questions { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
      .sg-question { min-height: 37px; padding: 8px 10px; border: 1px solid rgba(180,192,208,.15); border-radius: 9px; background: rgba(255,255,255,.025); color: #cbd2da; text-align: left; font: 600 10px/1.35 ui-sans-serif, system-ui, sans-serif; cursor: pointer; transition: border-color .18s ease, background .18s ease, color .18s ease; }
      .sg-question:hover { border-color: rgba(239,162,27,.48); background: rgba(239,162,27,.07); color: #fff2d8; }
      .sg-shortcuts { display: flex; flex-wrap: wrap; gap: 7px; padding-top: 2px; }
      .sg-shortcut { display: inline-flex; align-items: center; gap: 6px; min-height: 30px; padding: 6px 9px; border: 1px solid rgba(239,162,27,.22); border-radius: 999px; color: #f2c16d; background: rgba(239,162,27,.055); text-decoration: none; font-size: 10px; font-weight: 650; }
      .sg-shortcut:hover { background: rgba(239,162,27,.12); border-color: rgba(239,162,27,.48); }
      .sg-shortcut span { color: #9ea7b1; font-size: 9px; }
      .sg-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 14px; border-top: 1px solid rgba(190,200,214,.12); color: #747e8b; font-size: 9px; }
      .sg-foot-mark { color: #dca03d; font-weight: 750; letter-spacing: .12em; }
      @media (max-width: 480px) {
        .sg-launcher { right: 15px; bottom: 15px; width: 49px; height: 49px; }
        .sg-panel { right: 10px; bottom: 74px; width: calc(100vw - 20px); max-height: min(570px, calc(100dvh - 92px)); border-radius: 15px; }
        .sg-body { padding: 12px; }
      }
      @media (prefers-reduced-motion: reduce) {
        .sg-launcher svg, .sg-launcher .sg-ping, .sg-panel { animation: none !important; }
        *, *::before, *::after { scroll-behavior: auto !important; transition-duration: .01ms !important; }
      }
    </style>
    <button class="sg-launcher" type="button" aria-label="Open SwordGuide" aria-expanded="false" aria-controls="sg-panel">
      <span class="sg-ping" aria-hidden="true"></span>
      <svg viewBox="0 0 40 40" role="presentation" aria-hidden="true">
        <path d="M27.5 4.5 33 10 15.2 29.2 10.5 24.5Z" fill="#e9ad43" stroke="#ffd17e" stroke-width="1.1" class="sg-blade"/>
        <path d="m10.5 24.5 4.7 4.7-2.5 2.6-4.8-4.8Z" fill="#d3dce7" stroke="#8695a7" stroke-width=".8"/>
        <path d="m7.9 27 5.1 5.1-1.2 1.2-5.1-5.1Z" fill="#e6ad4a"/>
        <path d="m15.3 20.1 6.3 6.3" stroke="#d9e0e9" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="10.1" cy="31.6" r="1.6" fill="#f1b44d"/>
      </svg>
    </button>
    <section class="sg-panel" id="sg-panel" role="dialog" aria-label="SwordGuide navigation" hidden>
      <header class="sg-head">
        <div class="sg-brand-mark" aria-hidden="true">
          <svg viewBox="0 0 40 40"><path d="M27.5 4.5 33 10 15.2 29.2 10.5 24.5Z" fill="#e9ad43" stroke="#ffd17e" stroke-width="1.1"/><path d="m10.5 24.5 4.7 4.7-2.5 2.6-4.8-4.8Z" fill="#d3dce7"/><path d="m15.3 20.1 6.3 6.3" stroke="#d9e0e9" stroke-width="2.2" stroke-linecap="round"/></svg>
        </div>
        <div class="sg-head-copy"><div class="sg-title">SWORDGUIDE</div><div class="sg-context">A little direction from the Hall · <span id="sg-context"></span></div></div>
        <button class="sg-close" type="button" aria-label="Close SwordGuide">×</button>
      </header>
      <div class="sg-body" id="sg-body" aria-live="polite" aria-relevant="additions text">
        <div class="sg-message sg-answer">I’m a small navigation guide, not a live chatbot. Pick a question and I’ll point you to the right place.</div>
        <div class="sg-kicker">ASK A PREDEFINED QUESTION</div>
        <div class="sg-questions" id="sg-questions"></div>
        <div class="sg-kicker">QUICK SHORTCUTS</div>
        <div class="sg-shortcuts" id="sg-shortcuts"></div>
      </div>
      <footer class="sg-foot"><span>PREWRITTEN ANSWERS · NO AI CHAT</span><span class="sg-foot-mark">SWORDHALL / GUIDE</span></footer>
    </section>
  `;

  const launcher = shadow.querySelector(".sg-launcher");
  const panel = shadow.querySelector(".sg-panel");
  const closeButton = shadow.querySelector(".sg-close");
  const body = shadow.querySelector("#sg-body");
  const questionBox = shadow.querySelector("#sg-questions");
  const shortcutBox = shadow.querySelector("#sg-shortcuts");
  shadow.querySelector("#sg-context").textContent = locationLabel();

  const makeLink = (key) => {
    const item = projects[key];
    if (!item) return null;
    const link = document.createElement("a");
    link.className = "sg-shortcut";
    link.href = item.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = item.label;
    const arrow = document.createElement("span");
    arrow.textContent = "↗";
    link.appendChild(arrow);
    return link;
  };

  const appendBubble = (message, className) => {
    const bubble = document.createElement("div");
    bubble.className = "sg-message " + className;
    bubble.textContent = message;
    body.appendChild(bubble);
  };

  const appendAnswer = (item) => {
    appendBubble(item.question, "sg-user");
    appendBubble(item.answer, "sg-answer");
    if (item.links && item.links.length) {
      const actions = document.createElement("div");
      actions.className = "sg-shortcuts";
      item.links.forEach((key) => {
        const link = makeLink(key);
        if (link) actions.appendChild(link);
      });
      body.appendChild(actions);
    }
    body.scrollTop = body.scrollHeight;
  };

  answers.forEach((item) => {
    const button = document.createElement("button");
    button.className = "sg-question";
    button.type = "button";
    button.textContent = item.question;
    button.addEventListener("click", () => appendAnswer(item));
    questionBox.appendChild(button);
  });

  ["swordhall", "mechasim", "swordcli", "rover", "kathchorki", "support"].forEach((key) => {
    const link = makeLink(key);
    if (link) shortcutBox.appendChild(link);
  });

  const toggle = (open) => {
    panel.hidden = !open;
    launcher.setAttribute("aria-expanded", String(open));
    launcher.setAttribute("aria-label", open ? "Close SwordGuide" : "Open SwordGuide");
    if (open) closeButton.focus();
    else launcher.focus();
  };

  launcher.addEventListener("click", () => toggle(panel.hidden));
  closeButton.addEventListener("click", () => toggle(false));
  shadow.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) toggle(false);
  });

  document.body.appendChild(host);
})();