(() => {
  "use strict";
  if (window.__SWORD_GUIDE_LOADED__) return;
  window.__SWORD_GUIDE_LOADED__ = true;

  const projects = {
    swordhall: { label: "SwordHall", url: "https://swordhall.tech/" },
    mechasim: { label: "MechaSim", url: "https://sim.swordhall.tech/" },
    mechasimWorkbench: { label: "Enter MechaSim LAB", url: "https://workbench.sim.swordhall.tech/" },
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
    mechasimDocs: { label: "MechaSim documentation", url: "https://github.com/BayazidHabibSiddikee/MechaSim/tree/main/docs" },
    swordcliDocs: { label: "SwordCLI documentation", url: "https://github.com/BayazidHabibSiddikee/Sword-CLI/tree/main/docs" },
    mechasimIssues: { label: "MechaSim issues", url: "https://github.com/BayazidHabibSiddikee/MechaSim/issues" },
    swordcliIssues: { label: "SwordCLI issues", url: "https://github.com/BayazidHabibSiddikee/Sword-CLI/issues" },
    roverIssues: { label: "RoboFarma issues", url: "https://github.com/BayazidHabibSiddikee/Semi-Autonomous-Weeding-Robot/issues" },
    swordnoteIssues: { label: "SwordNote issues", url: "https://github.com/BayazidHabibSiddikee/SwordNote/issues" },
    projects: { label: "Project directory", url: "https://swordhall.tech/#projects" },
    contact: { label: "Contact SwordHall", url: "mailto:hello@swordhall.tech" }
  };

  const questionGroups = [
    {
      id: "explore",
      label: "Explore",
      questions: [
        { id: "swordhall", question: "What is SwordHall?", answer: "SwordHall is an independent digital studio building software, engineering tools, creative projects and experimental products. Each project has its own identity and home.", links: ["swordhall","projects"] },
        { id: "all-projects", question: "Show me all projects", answer: "Explore the studio, engineering tools, robotics work and creative shop. Each destination has its own details and source information.", links: ["swordhall","mechasim","swordcli","rover","kathchorki","swordnoteSource"] },
        { id: "kathchorki", question: "What is Kathchorki?", answer: "Kathchorki is the creative shop for stories and wooden products. Visit its own live website to explore what is available.", links: ["kathchorki"] },
        { id: "buy-kathchorki", question: "Where can I buy stories or wooden products?", answer: "Kathchorki is the place for the stories and wood-based products. The shop runs separately from SwordHall.", links: ["kathchorki"] },
        { id: "start", question: "Which project should I try first?", answer: "Choose by interest: MechaSim for mechatronics simulation, SwordCLI for terminal-based coding workflows, RoboFarma for agricultural robotics, SwordNote for STEM note-taking, or Kathchorki for stories and wooden products.", links: ["mechasim","swordcli","rover","swordnoteSource","kathchorki"] },
        { id: "ecosystem", question: "Are these projects connected?", answer: "They are part of the SwordHall ecosystem, but each product has its own codebase and deployment. They are connected through the studio, not one shared application.", links: ["swordhall","support"] },
        { id: "collaborate", question: "Can my team collaborate with SwordHall?", answer: "For partnerships, institutional use, engineering collaboration or a project discussion, contact SwordHall through the support portal.", links: ["support","contact"] }
      ]
    },
    {
      id: "products",
      label: "Products",
      questions: [
        { id: "mechasim", question: "What is MechaSim?", answer: "MechaSim is a multi-domain engineering workbench for hydraulic and pneumatic systems, electrical and digital circuits, SPICE and power-electronics workflows, PLC/MCU work, FFT analysis, PCB/ECAD and 3D digital-twin foundations.", links: ["mechasim","mechasimSource"] },
        { id: "mecha-domains", question: "What can I simulate in MechaSim?", answer: "The project README documents fluid-network and mechanical-dynamics solvers, closed-loop electrical and digital logic, live pressure/flow telemetry, circuit editing, playback, and SVG export. Check the product roadmap for features still in development.", links: ["mechasim","mechasimSource","mechasimDocs"] },
        { id: "mecha-workbench", question: "Where is the MechaSim Workbench?", answer: "The browser-based MechaSim LAB is live now at its dedicated workbench address. The product and documentation page stays at sim.swordhall.tech; choose Enter MechaSim LAB to open the actual application.", links: ["mechasimWorkbench","mechasim"] },
        { id: "mecha-desktop", question: "Can I download MechaSim?", answer: "Check the GitHub Releases page for published packages. Desktop qualification and packaging work may appear in the source before signed, production-ready installers are released.", links: ["mechasimReleases","mechasimSource"] },
        { id: "swordcli", question: "What is SwordCLI?", answer: "SwordCLI is a local-first coding and engineering agent with terminal/TUI workflows and a companion web workspace. Its project includes developer, security and engineering tools.", links: ["swordcli","swordcliSource","swordcliReleases"] },
        { id: "swordcli-local", question: "Does SwordCLI run locally?", answer: "Yes. The project documents a native Linux installation and an optional Docker deployment. It recommends keeping the companion API bound to localhost and protecting credentials and local data.", links: ["swordcli","swordcliSource","swordcliDocs"] },
        { id: "robofarma", question: "What is RoboFarma?", answer: "RoboFarma is an interactive agricultural robotics lab around a weeding rover. The repository documents a React web control console, simulation and field experiments, as well as hardware-oriented navigation and safety systems.", links: ["rover","roverSource"] },
        { id: "swordnote", question: "What is SwordNote?", answer: "SwordNote is a STEM smart notebook project. Its README describes an infinite canvas, handwriting recognition, equations-to-graphs, chemistry visualisation and sketch-to-CAD workflows.", links: ["swordnoteSource"] },
        { id: "swordnote-web", question: "Can I use SwordNote in a browser?", answer: "The repository contains a Flutter web entry point, but a public SwordNote web deployment is not currently linked here. Follow the repository for the current build status.", links: ["swordnoteSource"] },
        { id: "project-status", question: "Are all the projects finished?", answer: "No. These are actively evolving projects. The source repositories and product roadmaps are the best places to distinguish working features from experiments and planned work.", links: ["mechasimSource","swordcliSource","roverSource","swordnoteSource"] },
        { id: "mecha-demo", question: "Can I watch a MechaSim demo?", answer: "Yes. The MechaSim repository includes demo videos and workbench screenshots. Open its documentation and README to see the current demonstrations.", links: ["mechasimDocs","mechasimSource"] },
        { id: "mecha-education", question: "Is MechaSim useful for engineering students?", answer: "MechaSim brings several mechatronics domains into one workbench, including fluid power, electrical and digital systems, control and visualisation. Check the current roadmap before relying on a specific feature for coursework.", links: ["mechasim","mechasimDocs"] },
        { id: "rover-hardware", question: "Is RoboFarma connected to real robotics hardware?", answer: "The repository documents a hardware-oriented rover architecture using a Raspberry Pi, ESP32 controller, sensors and ROS 2, alongside its web console and simulation work. Hardware operation requires the documented equipment and safety setup.", links: ["rover","roverSource"] },
        { id: "swordnote-offline", question: "Does SwordNote work offline?", answer: "SwordNote's README describes an offline-by-default design philosophy. Actual offline availability can vary by feature, model and platform, so check the current app documentation.", links: ["swordnoteSource"] }
      ]
    },
    {
      id: "getting-started",
      label: "Getting started",
      questions: [
        { id: "try", question: "How do I try a project?", answer: "Open the project's website first. For source-based software, check its README for requirements and setup steps before installing anything.", links: ["mechasim","swordcli","rover","swordhall"] },
        { id: "docs", question: "Where can I find documentation?", answer: "Each project keeps its own documentation with its source. Start with the repository README, then open the docs folder or release notes for deeper setup and technical details.", links: ["mechasimDocs","swordcliDocs","roverSource","swordnoteSource"] },
        { id: "downloads", question: "Where can I download software?", answer: "Use the project's Releases page and download only assets that have actually been published there. Source code and roadmap entries are not the same as ready-to-install packages.", links: ["mechasimReleases","swordcliReleases"] },
        { id: "install-swordcli", question: "How do I install SwordCLI?", answer: "SwordCLI's website includes its installation route and the repository documents requirements and optional Docker setup. Read the current instructions before running the installer.", links: ["swordcli","swordcliDocs","swordcliSource"] },
        { id: "contribute", question: "Can I contribute to a project?", answer: "Yes. Visit the relevant repository, read its contribution guidance and open an issue or pull request that follows the project's process.", links: ["mechasimSource","swordcliSource","roverSource","swordnoteSource"] },
        { id: "bug-report", question: "How do I report a bug?", answer: "Open the relevant GitHub repository and create an issue with the project name, steps to reproduce, expected behaviour, actual behaviour, and screenshots or logs when safe to share.", links: ["mechasimIssues","swordcliIssues","roverIssues","swordnoteIssues"] },
        { id: "privacy", question: "Do I need an account to browse these sites?", answer: "The public project pages can generally be browsed without creating an account. Individual application features may have their own setup or account requirements; check that project's instructions.", links: ["swordhall","mechasim","swordcli","rover"] },
        { id: "licensing", question: "Are the projects open source?", answer: "Several engineering projects publish their source on GitHub. Licences and reuse conditions are defined per repository, so check the LICENSE file before using or redistributing code.", links: ["mechasimSource","swordcliSource","roverSource","swordnoteSource"] },
        { id: "feature-request", question: "How can I request a new feature?", answer: "Open an issue in the repository for the project you mean. Describe the use case, the problem it solves and an example of the expected behaviour.", links: ["mechasimIssues","swordcliIssues","roverIssues","swordnoteIssues"] }
      ]
    },
    {
      id: "support",
      label: "Support & contact",
      questions: [
        { id: "support", question: "How can I support SwordHall?", answer: "Open the SwordHall support portal to see the available support routes, including RedotPay and SupportKori. You can also help by testing projects, reporting bugs and sharing them with other builders.", links: ["support"] },
        { id: "supportkori", question: "Can I support through SupportKori?", answer: "Yes. The support portal links to SupportKori. Open it to see the available support options and the current destination.", links: ["support"] },
        { id: "redotpay", question: "Is RedotPay available?", answer: "RedotPay is listed as a support option in the SwordHall support portal. Open the portal to use the current payment link.", links: ["support"] },
        { id: "contact", question: "How do I contact SwordHall?", answer: "For general enquiries, collaborations and questions, use the contact details on the SwordHall support page.", links: ["support","contact"] },
        { id: "chatbot", question: "Are you a real chatbot?", answer: "No. I am SwordGuide, a small navigation guide with predefined questions and written answers. I do not run an AI model or hold a free-form conversation.", links: ["swordhall","support"] },
        { id: "data", question: "Do you save my questions?", answer: "No. SwordGuide has no free-text input, conversation database or message analytics. Selecting a question only displays its built-in answer in your browser.", links: ["swordhall"] },
        { id: "free-text", question: "Can I type my own question?", answer: "Not in this version. To keep the guide lightweight and predictable, it offers a curated set of questions. For something outside those topics, use the SwordHall support page.", links: ["support"] },
        { id: "specific-support", question: "Where do I get help with a specific product?", answer: "Open that project's GitHub issue tracker for technical bugs and feature requests, or use the central SwordHall support portal for general enquiries.", links: ["mechasimIssues","swordcliIssues","roverIssues","swordnoteIssues","support"] },
        { id: "sponsor", question: "Can I support one particular project?", answer: "The central support portal lists current contribution methods. For a project-specific sponsorship or collaboration, contact SwordHall and describe which project you want to support.", links: ["support","contact"] }
      ]
    }
  ];

  const answers = questionGroups.flatMap((group) =>
    group.questions.map((item) => ({ ...item, category: group.id }))
  );

  const locationLabel = () => {
    const host = window.location.hostname.toLowerCase();
    const path = window.location.pathname.toLowerCase();
    if (host === "kathchorki.swordhall.tech") return "Kathchorki";
    if (host.includes("swordcli") || host === "cli.swordhall.tech") return "SwordCLI";
    if (host === "rover.swordhall.tech" || host.includes("weeding-robot")) return "RoboFarma";
    if (host === "sim.swordhall.tech") return "MechaSim";
    if (host === "workbench.sim.swordhall.tech" || host === "workbench.swordhall.tech" || host === "mechasim.vercel.app") return "MechaSim Workbench";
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
      .sg-categories { display: flex; gap: 6px; overflow-x: auto; padding: 1px 0 3px; scrollbar-width: none; }
      .sg-categories::-webkit-scrollbar { display: none; }
      .sg-category { flex: 0 0 auto; min-height: 29px; padding: 6px 10px; border: 1px solid rgba(180,192,208,.15); border-radius: 999px; background: rgba(255,255,255,.025); color: #aeb8c4; font: 650 9px/1 ui-sans-serif, system-ui, sans-serif; cursor: pointer; white-space: nowrap; }
      .sg-category[aria-pressed="true"] { border-color: rgba(239,162,27,.46); background: rgba(239,162,27,.11); color: #ffd17e; }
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
        <div class="sg-kicker">CHOOSE A TOPIC · 39 QUICK ANSWERS</div>
        <div class="sg-categories" id="sg-categories" aria-label="Question topics"></div>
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
  const categoryBox = shadow.querySelector("#sg-categories");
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

  questionGroups.forEach((group, index) => {
    const button = document.createElement("button");
    button.className = "sg-category";
    button.type = "button";
    button.textContent = group.label;
    button.setAttribute("aria-pressed", String(index === 0));
    button.addEventListener("click", () => renderQuestions(group.id));
    categoryBox.appendChild(button);
  });

  function renderQuestions(categoryId) {
    questionBox.replaceChildren();
    categoryBox.querySelectorAll(".sg-category").forEach((button, index) => {
      const active = questionGroups[index].id === categoryId;
      button.setAttribute("aria-pressed", String(active));
    });
    const group = questionGroups.find((item) => item.id === categoryId) || questionGroups[0];
    group.questions.forEach((item) => {
      const button = document.createElement("button");
      button.className = "sg-question";
      button.type = "button";
      button.textContent = item.question;
      button.addEventListener("click", () => appendAnswer(item));
      questionBox.appendChild(button);
    });
  }

  renderQuestions(questionGroups[0].id);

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