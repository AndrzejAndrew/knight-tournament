// Główny kontroler gry, obozu, cyklu 16 tygodni oraz mostka Andrew Hub
(function () {
  let state = loadState();
  let paused = false;
  let scoreSubmitted = false;
  let lastTs = performance.now();

  function loadState() {
    try {
      const raw = localStorage.getItem(window.KTData.STORAGE_KEY);
      if (!raw) return window.KTData.createDefaultState();
      const parsed = JSON.parse(raw);
      const def = window.KTData.createDefaultState();
      return {
        ...def,
        ...parsed,
        heraldry: { ...def.heraldry, ...(parsed.heraldry || {}) },
        stats: { ...def.stats, ...(parsed.stats || {}) },
        equipped: { ...def.equipped, ...(parsed.equipped || {}) },
        durability: { ...def.durability, ...(parsed.durability || {}) }
      };
    } catch (_) {
      return window.KTData.createDefaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(window.KTData.STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function getBestScore() {
    return Number(localStorage.getItem(window.KTData.BEST_KEY) || 0);
  }

  function addLog(text) {
    state.logs.unshift({ w: state.week, text });
    if (state.logs.length > 40) state.logs.pop();
    saveState();
    renderLogs();
  }

  function advanceWeek() {
    if (state.woundWeeks > 0) state.woundWeeks = Math.max(0, state.woundWeeks - 1);

    if (state.week >= state.maxWeeks) {
      finishSeason();
    } else {
      state.week += 1;
      renderAll();
    }
  }

  async function finishSeason() {
    state.seasonFinished = true;
    const finalScore = window.KTData.calculateSeasonScore(state);
    const prevBest = getBestScore();
    if (finalScore > prevBest) {
      localStorage.setItem(window.KTData.BEST_KEY, String(finalScore));
    }

    const rank = window.KTData.getRankTitle(state.fame);
    addLog(`KONIEC SEZONU (Tydzień 16)! Tytuł: ${rank} • Wynik kroniki: ${finalScore} pkt.`);
    renderAll();

    document.getElementById("season-end-rank").textContent = `${state.knightName} — ${rank}`;
    document.getElementById("season-end-desc").textContent =
      `Po 16 tygodniach zmagań zamykasz księgę turniejową z wynikiem ${finalScore.toLocaleString("pl-PL")} pkt!`;

    document.getElementById("season-summary-box").innerHTML = `
      <div>Zwycięstwa / Porażki: <strong>${state.wins} / ${state.losses}</strong></div>
      <div>Zgromadzona Sława: <strong>${state.fame}</strong></div>
      <div>Rycerski Honor: <strong>${state.honor} / 100</strong></div>
      <div>Złoto w szkatule: <strong>${state.gold} zł</strong></div>
      <div>Statystyki (STR/AGI/RID/END): <strong>${state.stats.str}/${state.stats.agi}/${state.stats.rid}/${state.stats.end}</strong></div>
      <div>Wynik Kroniki: <strong style="color:var(--crimson);">${finalScore.toLocaleString("pl-PL")} pkt</strong></div>
    `;
    document.getElementById("season-modal").classList.add("show");

    if (!scoreSubmitted && finalScore > 0 && window.parent && typeof window.parent.saveGameScore === "function") {
      scoreSubmitted = true;
      try {
        await window.parent.saveGameScore(
          "knight_tournament",
          "season_16w",
          state.wins > state.losses ? "win" : "finish",
          finalScore,
          {
            knightName: state.knightName,
            rank,
            fame: state.fame,
            honor: state.honor,
            wins: state.wins,
            losses: state.losses
          }
        );
      } catch (_) {}
    }
  }

  function applyHeraldry() {
    const nameVal = document.getElementById("inp-name").value.trim();
    const mottoVal = document.getElementById("inp-motto").value.trim();
    if (nameVal) state.knightName = nameVal;
    if (mottoVal) state.motto = mottoVal;
    state.heraldry.field = document.getElementById("sel-field").value;
    state.heraldry.charge = document.getElementById("sel-charge").value;
    state.heraldry.chargeColor = document.getElementById("sel-charge-color").value;
    addLog(`Zaktualizowano herb oraz dewizę rycerza (${state.knightName}).`);
    renderAll();
  }

  function trainAttribute(statKey, cost) {
    if (state.seasonFinished || state.gold < cost) return;
    state.gold -= cost;
    state.stats[statKey] += 1;
    addLog(`Trening w obozie: ${statKey.toUpperCase()} wzrasta do ${state.stats[statKey]}.`);
    renderAll();
  }

  function buyEquipment(itemId) {
    if (state.seasonFinished) return;
    const item = window.KTData.findItem(itemId);
    if (!item || state.gold < item.price || state.owned.includes(item.id)) return;
    state.gold -= item.price;
    state.owned.push(item.id);
    state.durability[item.id] = 100;
    state.equipped[window.KTData.resolveSlotKey(item.id)] = item.id;
    addLog(`Zakupiono i wyposażono: ${item.name}.`);
    renderAll();
  }

  function equipItem(itemId) {
    if (!state.owned.includes(itemId)) return;
    const item = window.KTData.findItem(itemId);
    state.equipped[window.KTData.resolveSlotKey(itemId)] = itemId;
    addLog(`Wyposażono: ${item.name}.`);
    renderAll();
  }

  function repairItem(itemId, cost) {
    if (state.gold < cost) return;
    const item = window.KTData.findItem(itemId);
    state.gold -= cost;
    state.durability[itemId] = 100;
    addLog(`Mistrz Kasper naprawił: ${item.name} (100%).`);
    renderAll();
  }

  function treatWound() {
    if (state.woundWeeks <= 0 || state.gold < 50) return;
    state.gold -= 50;
    state.woundWeeks = Math.max(0, state.woundWeeks - 2);
    addLog("Cyrulik opatrzył stłuczone żebra (-2 tyg. urazu).");
    renderAll();
  }

  function restCampWeek() {
    if (window.KTJoust.getPhase() !== "idle" || state.seasonFinished) return;
    state.fame += 5;
    addLog("Tydzień odpoczynku i pokazów w obozie (+5 Sławy).");
    advanceWeek();
  }

  function confirmNewSeason() {
    if (!state.seasonFinished && state.week > 1) {
      if (!confirm("Czy na pewno chcesz porzucić obecny sezon i rozpocząć nową kronikę?")) return;
    }
    startNewSeason();
  }

  function startNewSeason() {
    paused = false;
    scoreSubmitted = false;
    document.getElementById("season-modal").classList.remove("show");
    document.getElementById("pause-overlay").classList.add("hidden");
    document.getElementById("btn-pause").textContent = "⏸ Pauza (P)";

    const prevIdentity = {
      knightName: state.knightName,
      motto: state.motto,
      heraldry: { ...state.heraldry }
    };

    state = {
      ...window.KTData.createDefaultState(),
      ...prevIdentity
    };

    window.KTJoust.resetToIdle();
    syncCreatorInputs();
    saveState();
    renderAll();
    window.KTJoust.render();
  }

  function togglePause() {
    if (state.seasonFinished) return;
    paused = !paused;
    document.getElementById("btn-pause").textContent = paused ? "▶ Wznów (P)" : "⏸ Pauza (P)";
    document.getElementById("pause-overlay").classList.toggle("hidden", !paused);
    if (!paused) {
      lastTs = performance.now();
    }
  }

  function toggleRules(show) {
    document.getElementById("rules-modal").classList.toggle("show", !!show);
  }

  function renderShopCards(containerId, list, slotKey) {
    const container = document.getElementById(containerId);
    container.innerHTML = "";
    list.forEach(item => {
      const isOwned = state.owned.includes(item.id);
      const resolvedSlot = slotKey || window.KTData.resolveSlotKey(item.id);
      const isEquipped = state.equipped[resolvedSlot] === item.id;
      const dur = state.durability[item.id] ?? 100;
      const repairCost = Math.max(10, Math.round((100 - dur) * 0.65));

      const card = document.createElement("div");
      card.className = `item-card ${isEquipped ? "equipped" : ""}`;
      card.innerHTML = `
        <div>
          <div class="item-top">
            <div>
              <div class="item-slot">${isEquipped ? "★ Założone" : (isOwned ? "W sakwie" : "Dostępne")}</div>
              <div class="item-title">${item.name}</div>
            </div>
            <div style="font-family:'Cinzel',serif; font-weight:700;">${item.price > 0 ? item.price + " zł" : "Bazowy"}</div>
          </div>
          <p class="item-desc" style="margin-top:5px;">${item.desc}</p>
          <div class="item-specs" style="margin-top:7px;">
            Waga: <strong>${item.weight} kg</strong>
            ${item.bonusImpetus ? ` • Impet: <strong>+${item.bonusImpetus}</strong>` : ""}
            ${item.speedBonus ? ` • Pęd: <strong>+${item.speedBonus}</strong>` : ""}
            ${item.armor ? ` • Pancerz: <strong>+${item.armor}</strong>` : ""}
            ${item.visibility ? ` • Wizura: <strong>${Math.round(item.visibility * 100)}%</strong>` : ""}
            ${isOwned && resolvedSlot !== "horse" ? `
              <div style="margin-top:4px;">Stan: <strong>${dur}%</strong> ${dur < 35 ? '<span style="color:var(--crimson);">(Osłabiony!)</span>' : ""}</div>
              <div class="durability-bar"><div class="durability-fill ${dur < 35 ? "low" : ""}" style="width:${dur}%"></div></div>
            ` : ""}
          </div>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${!isOwned
            ? `<button class="btn-medieval btn-gold" style="flex:1;" ${state.gold < item.price || state.seasonFinished ? "disabled" : ""} onclick="KTGame.buyEquipment('${item.id}')">Kup (${item.price} zł)</button>`
            : `<button class="btn-medieval" style="flex:1;" ${isEquipped ? "disabled" : ""} onclick="KTGame.equipItem('${item.id}')">${isEquipped ? "W użyciu" : "Wyposaż"}</button>`
          }
          ${isOwned && resolvedSlot !== "horse" && dur < 100
            ? `<button class="btn-medieval" ${state.gold < repairCost || state.seasonFinished ? "disabled" : ""} onclick="KTGame.repairItem('${item.id}', ${repairCost})">Napraw (${repairCost} zł)</button>`
            : ""
          }
        </div>
      `;
      container.appendChild(card);
    });
  }

  function renderLogs() {
    const box = document.getElementById("chronicle-log");
    box.innerHTML = state.logs
      .map(l => `<div class="log-entry"><span class="log-time">[Tydz. ${l.w}]</span>${l.text}</div>`)
      .join("");
  }

  function renderAll() {
    const d = window.KTData.getDerivedStats(state);
    const rival = window.KTData.getCurrentRival(state.week);
    const isIdle = window.KTJoust.getPhase() === "idle";

    document.getElementById("hdr-best-score").textContent = getBestScore().toLocaleString("pl-PL");
    document.getElementById("hdr-week").textContent = `${state.week} / ${state.maxWeeks}`;
    document.getElementById("hdr-gold").textContent = state.gold;
    document.getElementById("hdr-fame").textContent = state.fame;
    document.getElementById("hdr-honor").textContent = state.honor;

    document.getElementById("knight-name-display").textContent = state.knightName;
    document.getElementById("knight-motto-display").textContent = `„${state.motto}”`;
    document.getElementById("rank-badge").textContent = window.KTData.getRankTitle(state.fame);
    document.getElementById("season-wl").textContent = `${state.wins}W - ${state.losses}P`;

    ["str", "agi", "rid", "end"].forEach(k => {
      const val = k === "str" ? d.effStr : state.stats[k];
      document.getElementById("stat-" + k).textContent =
        (k === "str" && state.woundWeeks > 0) ? `${val} (z ${state.stats.str})` : val;
      document.getElementById("bar-" + k).style.width = `${Math.min(100, val * 10)}%`;
    });

    document.querySelectorAll("[data-train]").forEach(btn => {
      btn.disabled = state.seasonFinished || state.gold < 40 || !isIdle;
    });

    const woundBox = document.getElementById("wound-box");
    if (state.woundWeeks > 0) {
      woundBox.style.display = "block";
      woundBox.textContent = `Uraz: Stłuczone żebra (-2 STR) — jeszcze ${state.woundWeeks} tyg.`;
    } else {
      woundBox.style.display = "none";
    }

    const gearWarn = document.getElementById("gear-warn-box");
    if (d.damagedItems.length > 0) {
      gearWarn.style.display = "block";
      gearWarn.textContent = `⚠️ Uszkodzony sprzęt (${d.damagedItems.join(", ")}) — napraw w Kuźni!`;
    } else {
      gearWarn.style.display = "none";
    }

    document.getElementById("der-weight").textContent = `${d.totalWeight} kg`;
    document.getElementById("der-impetus").textContent = d.impetus;
    document.getElementById("der-armor").textContent = d.armorTotal;
    document.getElementById("der-wobble").textContent = `${d.wobble} px`;
    document.getElementById("der-vis").textContent = `${Math.round(d.visibility * 100)}%`;

    document.getElementById("joust-rival-name").textContent = `${rival.name} (${rival.reward} zł)`;
    document.getElementById("btn-start-joust").disabled = !isIdle || state.gold < 20 || state.seasonFinished;
    document.getElementById("btn-rest-week").disabled = !isIdle || state.seasonFinished;
    document.getElementById("btn-treat-wound").disabled = state.woundWeeks <= 0 || state.gold < 50 || state.seasonFinished;

    document.getElementById("heraldry-preview").innerHTML = window.KTModels.buildShieldSVG(state.heraldry);
    renderShopCards("smithy-grid", [...window.KTData.CATALOG.lances, ...window.KTData.CATALOG.helms, ...window.KTData.CATALOG.armors], null);
    renderShopCards("stables-grid", window.KTData.CATALOG.horses, "horse");
    renderLogs();
    saveState();
  }

  function syncCreatorInputs() {
    document.getElementById("inp-name").value = state.knightName;
    document.getElementById("inp-motto").value = state.motto;
    document.getElementById("sel-field").value = state.heraldry.field;
    document.getElementById("sel-charge").value = state.heraldry.charge;
    document.getElementById("sel-charge-color").value = state.heraldry.chargeColor;
  }

  function bindTabsAndKeys() {
    document.querySelectorAll(".tab-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
        document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
        btn.classList.add("active");
        document.getElementById("tab-" + btn.dataset.tab).classList.add("active");
      });
    });

    window.addEventListener("keydown", (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;

      if (e.key.toLowerCase() === "p") {
        e.preventDefault();
        togglePause();
        return;
      }
      if (e.code === "Space") {
        if (window.KTJoust.handleSpaceKey()) {
          e.preventDefault();
        }
      }
    });
  }

  function loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;

    if (!paused) {
      window.KTJoust.update(dt);
      window.KTJoust.render();
    }

    requestAnimationFrame(loop);
  }

  // 1. NAJPIERW wystawiamy obiekt globalny window.KTGame (zanim KTJoust z niego skorzysta!)
  window.KTGame = {
    getState: () => state,
    isPaused: () => paused,
    addLog,
    advanceWeek,
    renderAll,
    applyHeraldry,
    trainAttribute,
    buyEquipment,
    equipItem,
    repairItem,
    treatWound,
    restCampWeek,
    confirmNewSeason,
    startNewSeason,
    togglePause,
    toggleRules
  };

  // 2. Mostek Andrew Hub
  window.__hubBridge = {
    read: function () {
      const curScore = window.KTData.calculateSeasonScore(state);
      return {
        finished: state.seasonFinished,
        active: !state.seasonFinished && (state.week > 1 || state.wins > 0 || state.losses > 0),
        summary: `${state.knightName} • Tydz. ${state.week}/${state.maxWeeks} • Sława: ${state.fame} (${curScore} pkt)`,
        payload: {
          state,
          joust: window.KTJoust.getSnapshot()
        }
      };
    },
    restore: function (_, data) {
      if (!data || !data.state) return false;
      const def = window.KTData.createDefaultState();
      state = { ...def, ...data.state };
      window.KTJoust.restoreSnapshot(data.joust);
      syncCreatorInputs();
      saveState();
      renderAll();

      if (!state.seasonFinished && window.KTJoust.getPhase() !== "idle") {
        paused = true;
        document.getElementById("btn-pause").textContent = "▶ Wznów (P)";
        document.getElementById("pause-overlay").classList.remove("hidden");
      }
      window.KTJoust.render();
      return true;
    }
  };

  // 3. DOPIERO TERAZ inicjalizujemy Canvas, UI i pętlę gry
  window.KTJoust.init(document.getElementById("joust-canvas"));
  bindTabsAndKeys();
  syncCreatorInputs();
  renderAll();
  window.KTJoust.render();
  requestAnimationFrame(loop);
})();
