// The kit: the skills that the reader ticked. The install command follows it. Without this script the page still reads whole.
(() => {
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const repo = document.documentElement.dataset.repo;
  const names = $$(".question[data-skill]").map((card) => card.dataset.skill);
  // storage can be blocked; the page then works for this visit only
  const store = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { value ? localStorage.setItem(key, value) : localStorage.removeItem(key); } catch { /* blocked */ } },
  };

  const kit = new Set((store.get("fieldcraft.kit") ?? "").split(",").filter((name) => names.includes(name)));
  let tool = "skills", agent = "claude", view = "all";

  function command(picks) {
    const flags = picks.map((name) => ` --skill ${name}`).join("");
    if (tool === "skills") return `npx skills add ${repo}${flags}`;
    if (tool === "kasetto") return `test -f kasetto.yaml || echo "agent: claude-code" > kasetto.yaml\nkst add https://github.com/${repo}${flags} --project`;
    const folder = repo.split("/")[1];
    return [`git clone https://github.com/${repo}`, "# the skills folder of your agent: .claude/skills for Claude Code, .agents/skills for Codex", "SKILLS_DIR=.claude/skills", 'mkdir -p "$SKILLS_DIR"',
      ...(picks.length ? picks : ["*"]).map((name) => `cp -R ${folder}/skills/${name} "$SKILLS_DIR"`)].join("\n");
  }
  const hint = (count) => count ? ""
    : tool === "skills" ? "no picks: the CLI asks which skills to add" : tool === "kasetto" ? `no picks: adds all ${names.length} skills` : `no picks: copies all ${names.length} skills`;

  function render() {
    const picks = names.filter((name) => kit.has(name));
    for (const button of $$("[data-kit]")) button.setAttribute("aria-pressed", String(kit.has(button.dataset.kit)));
    for (const card of $$(".question[data-skill]")) {
      card.classList.toggle("picked", kit.has(card.dataset.skill));
      card.hidden = !(view === "all" || (view === "kit" ? kit.has(card.dataset.skill) : card.dataset.start === view));
    }
    for (const section of $$("[data-section]")) section.hidden = !$$(".question:not([hidden])", section).length;
    document.getElementById("filterEmpty").hidden = $$(".question:not([hidden])").length > 0;
    for (const link of $$("[data-nav]")) {
      link.classList.toggle("nav-picked", kit.has(link.dataset.nav));
      link.hidden = document.getElementById(link.dataset.nav).hidden;
    }
    for (const set of $$("[data-nav-set]")) set.hidden = !$$("[data-nav]:not([hidden])", set).length;
    for (const node of $$("[data-kit-count]")) node.textContent = picks.length;
    for (const node of $$("[data-kit-hint]")) node.textContent = hint(picks.length);
    for (const node of $$("[data-command]")) node.textContent = command(picks);
    for (const button of $$("[data-tool]")) button.setAttribute("aria-pressed", String(button.dataset.tool === tool));
    for (const button of $$("[data-agent]")) button.setAttribute("aria-pressed", String(button.dataset.agent === agent));
    for (const node of $$("[data-agent-command]")) node.hidden = node.dataset.agentCommand !== agent;
    for (const button of $$("[data-view]")) button.setAttribute("aria-pressed", String(button.dataset.view === view));
    store.set("fieldcraft.kit", picks.join(","));
  }

  let toastTimer;
  function toast(text) {
    const node = document.getElementById("toast");
    node.textContent = text;
    node.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove("show"), 1800);
  }

  const THEMES = ["", "light", "dark"], THEME_ICON = {"": "monitor", light: "sun", dark: "moon"};
  function theme(value) {
    if (value) document.documentElement.dataset.theme = value; else delete document.documentElement.dataset.theme;
    for (const button of $$("[data-theme-btn]")) button.setAttribute("aria-pressed", String(button.dataset.themeBtn === (value ?? "")));
    store.set("fieldcraft.theme", value);
    const now = THEMES.includes(value) ? value : "", next = THEMES[(THEMES.indexOf(now) + 1) % THEMES.length];
    const cycle = document.querySelector("[data-theme-cycle]");
    cycle.dataset.themeCycle = next;
    cycle.querySelector("use").setAttribute("href", `#i-${THEME_ICON[now]}`);
    cycle.setAttribute("aria-label", `Theme: ${now || "system"}. Switch to ${next || "system"}`);
  }

  document.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const data = button.dataset;
    if ("kit" in data) { kit.has(data.kit) ? kit.delete(data.kit) : kit.add(data.kit); render(); }
    else if ("tool" in data) { tool = data.tool; render(); }
    else if ("agent" in data) { agent = data.agent; render(); }
    else if ("view" in data) { view = data.view; render(); }
    else if ("themeBtn" in data) theme(data.themeBtn || null);
    else if ("themeCycle" in data) theme(data.themeCycle || null);
    else if ("navMore" in data) navList.scrollBy({left: data.navMore * navList.clientWidth * 0.8, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"});
    else if (button.id === "pickAll") { names.forEach((name) => kit.add(name)); render(); }
    else if (button.id === "pickNone") { kit.clear(); render(); }
    else if ("copy" in data) {
      const text = button.closest("section").querySelector(".command:not([hidden])").textContent;
      (navigator.clipboard?.writeText(text) ?? Promise.reject()).then(() => toast("Command copied"), () => toast("Copy failed: select the command and copy it"));
    }
    else if ("press" in data) {
      const pressed = button.getAttribute("aria-pressed") === "true";
      for (const other of $$("[data-press]", button.closest("[data-one]"))) other.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-pressed", String(!pressed));
    }
    const hiddenByItsOwnClick = button.closest("[hidden]");
    if (hiddenByItsOwnClick) document.querySelector(".question:not([hidden]) .kit-btn, #filterEmpty:not([hidden]) button")?.focus();
  });

  const bar = document.getElementById("topbar");
  new ResizeObserver(() => document.documentElement.style.setProperty("--header-height", `${bar.offsetHeight}px`)).observe(bar);

  const navList = document.querySelector(".nav-list"), side = navList.closest("aside");
  const edges = () => {
    const more = [];
    if (navList.scrollLeft > 1) more.push("start");
    if (navList.scrollLeft + navList.clientWidth < navList.scrollWidth - 1) more.push("end");
    side.dataset.more = more.join(" ");
  };
  navList.addEventListener("scroll", edges, {passive: true});
  new ResizeObserver(edges).observe(navList);

  const spy = new IntersectionObserver((entries) => {
    for (const entry of entries) if (entry.isIntersecting) for (const link of $$("[data-nav]")) link.classList.toggle("nav-now", link.dataset.nav === entry.target.id);
  }, {rootMargin: "-25% 0px -65% 0px"});
  for (const card of $$(".question[data-skill]")) spy.observe(card);

  theme(store.get("fieldcraft.theme"));
  render();
})();
