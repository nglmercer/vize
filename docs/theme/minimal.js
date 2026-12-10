(() => {
  function setup() {
    const main = document.querySelector("main");
    const search = document.querySelector(".search-modal-overlay");
    const input = search?.querySelector(".search-input");
    const close = search?.querySelector(".search-close");
    const header = document.querySelector(".header");
    if (!main || !header) return;

    const locale = document.documentElement.lang;
    const prompts = {
      en: ["Skip to content", "Close search", "Scrollable content", "Search results"],
      ja: ["本文へ移動", "検索を閉じる", "スクロールできるコンテンツ", "検索結果"],
      "zh-CN": ["跳到正文", "关闭搜索", "可滚动内容", "搜索结果"],
      "pt-BR": ["Pular para o conteúdo", "Fechar busca", "Conteúdo rolável", "Resultados da busca"],
      fr: ["Aller au contenu", "Fermer la recherche", "Contenu défilant", "Résultats de recherche"],
    };
    const [skipText, closeText, scrollText, resultsText] = prompts[locale] ?? prompts.en;
    main.id ||= "docs-main";
    main.tabIndex = -1;
    const skip = document.createElement("a");
    skip.className = "docs-skip";
    skip.href = `#${main.id}`;
    skip.textContent = skipText;
    skip.addEventListener("click", () => main.focus());
    document.body.prepend(skip);

    document.querySelector(".search-button kbd")?.setAttribute("aria-hidden", "true");
    const searchName = document.querySelector(".search-button")?.getAttribute("aria-label");
    if (input && searchName) {
      input.setAttribute("aria-label", searchName);
      search.setAttribute("aria-label", searchName);
    }
    if (close) close.textContent = closeText;
    const results = search?.querySelector(".search-results");
    if (results) {
      // Ox Content renders real links, not listbox options.
      results.setAttribute("role", "region");
      results.setAttribute("aria-label", resultsText);
      const status = document.createElement("p");
      status.className = "docs-search-status";
      status.setAttribute("role", "status");
      results.before(status);
      const counts = new Intl.NumberFormat(locale || "en");
      new MutationObserver(() => {
        if (!input?.value.trim()) {
          status.textContent = "";
          return;
        }
        const total = counts.format(results.querySelectorAll("a[href]").length);
        const active = results.querySelector(".selected .search-result-title")?.textContent;
        status.textContent = active
          ? `${resultsText}: ${total}. ${active}`
          : `${resultsText}: ${total}`;
      }).observe(results, { childList: true });
    }

    // Keep the provider's existing controls/listeners while dropping the duplicate mobile bar.
    const mobile = document.createElement("div");
    mobile.className = "minimal-mobile-actions";
    const home = document.body.classList.contains("entry-page");
    const mobileControls = [
      !home && document.querySelector(".mobile-footer [data-mobile-menu]"),
      document.querySelector(".mobile-footer [data-mobile-search]"),
      document.querySelector("[data-mobile-theme]"),
    ].filter(Boolean);
    mobile.append(...mobileControls);
    header.append(mobile);

    const scrollable = [...main.querySelectorAll(".content pre, .content table")];
    const updateScrollable = () => {
      for (const el of scrollable) {
        if (el.scrollWidth > el.clientWidth + 1) {
          el.tabIndex = 0;
          if (el.tagName === "PRE" && !el.hasAttribute("aria-label")) {
            el.setAttribute("aria-label", scrollText);
          }
        } else if (el.tabIndex === 0) {
          el.removeAttribute("tabindex");
        }
      }
    };
    updateScrollable();
    window.addEventListener("resize", updateScrollable, { passive: true });
    void document.fonts?.ready.then(updateScrollable);

    if (search && input) {
      let returnTo = null;
      let inDialog = false;
      const disabled = new Set();
      for (const el of document.querySelectorAll(".search-button, [data-mobile-search]")) {
        el.addEventListener(
          "click",
          () => {
            returnTo = el;
          },
          { capture: true },
        );
      }
      document.addEventListener(
        "keydown",
        (event) => {
          const shortcut = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
          const editable = event.target.closest?.("input, textarea, select, [contenteditable]");
          if (!inDialog && (shortcut || (event.key === "/" && !editable))) {
            returnTo = document.activeElement;
          }
        },
        { capture: true },
      );
      new MutationObserver(() => {
        const open = search.classList.contains("open");
        if (open === inDialog) return;
        inDialog = open;
        if (open) {
          for (const el of [
            header,
            main,
            skip,
            document.querySelector(".sidebar"),
            document.querySelector(".toc"),
          ]) {
            if (el && !el.inert) {
              disabled.add(el);
              el.inert = true;
            }
          }
        } else {
          for (const el of disabled) el.inert = false;
          disabled.clear();
          returnTo?.focus({ preventScroll: true });
          returnTo = null;
        }
      }).observe(search, { attributes: true, attributeFilter: ["class"] });
      search.addEventListener("keydown", (event) => {
        if (event.key !== "Tab") return;
        const controls = [...search.querySelectorAll("a[href], button, input, select")].filter(
          (el) => !el.disabled && el.getClientRects().length > 0,
        );
        const first = controls[0];
        const last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first && last) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last && first) {
          event.preventDefault();
          first.focus();
        }
      });
    }

    const mark = document.querySelector(".docs-flight-mark");
    if (!mark || !home) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    const paint = () => {
      frame = 0;
      const distance = Math.min(
        440,
        Math.max(1, document.documentElement.scrollHeight - innerHeight),
      );
      const progress = motion.matches ? 0 : Math.min(1, Math.max(0, scrollY / distance));
      mark.style.setProperty("--flight-progress", String(progress));
    };
    const schedule = () => {
      if (!motion.matches && !frame) frame = requestAnimationFrame(paint);
    };
    const syncMotion = () => {
      mark.classList.toggle("in-flight", !motion.matches);
      paint();
    };
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    motion.addEventListener("change", syncMotion);
    syncMotion();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup);
  else setup();
})();
