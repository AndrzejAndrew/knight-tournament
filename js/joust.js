// Silnik 3-fazowego kruszenia kopii FPP oparty o deltaTime (dt)
window.KTJoust = (function () {
  const GALLOP_DURATION_SEC = 4.3;
  const OUTCOME_DURATION_SEC = 3.3;
  const AIM_DURATION_MULT = 1.45; // Wyważone tempo do celowania

  let canvas = null;
  let ctx = null;

  const stateJoust = {
    phase: "idle",
    pass: 0,
    maxPasses: 3,
    speedPct: 0,
    fatiguePct: 0,
    phaseTimer: 0, // teraz w sekundach!
    fppProgress: 0,
    animClock: 0,
    aimX: 360,
    aimY: 225,
    struck: false,
    outcomeText: "",
    particles: [],
    shake: 0,
    lastSpurTimeMs: 0,
    playerPts: 0,
    rivalPts: 0
  };

  function init(canvasEl) {
    canvas = canvasEl;
    ctx = canvas.getContext("2d");

    canvas.addEventListener("mousemove", (e) => {
      const rect = canvas.getBoundingClientRect();
      stateJoust.aimX = ((e.clientX - rect.left) / rect.width) * canvas.width;
      stateJoust.aimY = ((e.clientY - rect.top) / rect.height) * canvas.height;
    });

    canvas.addEventListener("pointerdown", (e) => {
      if (window.KTGame.isPaused()) return;
      e.preventDefault();
      if (stateJoust.phase === "gallop") spurHorse();
      else if (stateJoust.phase === "fpp_aim") resolveStrike();
    });
  }

  function handleSpaceKey() {
    if (window.KTGame.isPaused()) return false;
    if (stateJoust.phase === "gallop") {
      spurHorse();
      return true;
    }
    if (stateJoust.phase === "fpp_aim") {
      resolveStrike();
      return true;
    }
    return false;
  }

  function spurHorse() {
    if (stateJoust.phase !== "gallop") return;
    const gs = window.KTGame.getState();
    const now = performance.now();
    const dtMs = now - stateJoust.lastSpurTimeMs;
    stateJoust.lastSpurTimeMs = now;

    const ridBonus = 1 + gs.stats.rid * 0.05;
    const gain = (9.5 + Math.random() * 3.5) * ridBonus;
    stateJoust.speedPct = Math.min(100, stateJoust.speedPct + gain);

    const fatigueGain = dtMs < 200 ? 6.5 : 2.5;
    stateJoust.fatiguePct = Math.min(100, stateJoust.fatiguePct + fatigueGain);
  }

  function beginMatch() {
    const gs = window.KTGame.getState();
    if (stateJoust.phase !== "idle" || gs.seasonFinished || gs.gold < 20) return;

    gs.gold -= 20;
    stateJoust.pass = 1;
    stateJoust.playerPts = 0;
    stateJoust.rivalPts = 0;

    const rival = window.KTData.getCurrentRival(gs.week);
    window.KTGame.addLog(`Wpłacono 20 zł wpisowego. Wjeżdżasz w szranki przeciwko: ${rival.name}.`);
    startGallopPhase();
    window.KTGame.renderAll();
  }

  function startGallopPhase() {
    stateJoust.phase = "gallop";
    stateJoust.speedPct = 22;
    stateJoust.fatiguePct = 5;
    stateJoust.phaseTimer = GALLOP_DURATION_SEC;
    stateJoust.fppProgress = 0;
    stateJoust.struck = false;
    syncHudLabels("1. Rozpędzanie konia", "Klikaj LPM lub naciskaj SPACJĘ w równym rytmie, aby rozpędzić wierzchowca!");
  }

  function startFppAimPhase() {
    stateJoust.phase = "fpp_aim";
    stateJoust.fppProgress = 0;
    stateJoust.struck = false;
    syncHudLabels("2. Celowanie FPP", "Celuj myszą w Hełm lub Tarczę (zielony celownik = idealny dystans) i uderz LPM / SPACJĄ!");
  }

  function syncHudLabels(phaseText, hintText) {
    document.getElementById("joust-pass-label").textContent = `${stateJoust.pass} / ${stateJoust.maxPasses}`;
    document.getElementById("joust-score-label").textContent = `Ty ${stateJoust.playerPts} : ${stateJoust.rivalPts} Rywal`;
    document.getElementById("joust-phase-label").textContent = phaseText;
    if (hintText) document.getElementById("joust-hint-text").textContent = hintText;
  }

  function getTargetBounds() {
    const scale = 0.35 + stateJoust.fppProgress * 1.05;
    const cx = 360;
    const cy = 230;
    return {
      cx,
      cy,
      scale,
      helmYMin: cy - 68 * scale,
      helmYMax: cy - 32 * scale,
      shieldYMin: cy - 32 * scale,
      shieldYMax: cy + 32 * scale,
      horseYMin: cy + 32 * scale,
      horseYMax: cy + 95 * scale,
      halfW: 52 * scale
    };
  }

  function getCurrentTipPos(derived) {
    const wobble = derived.wobble + stateJoust.fatiguePct * 0.09;
    return {
      x: stateJoust.aimX + Math.sin(stateJoust.animClock * 22) * wobble * 0.6,
      y: stateJoust.aimY + Math.cos(stateJoust.animClock * 28) * wobble * 0.85
    };
  }

  function spawnParticles(x, y, count, color) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 110 + Math.random() * 260;
      stateJoust.particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        life: 0.6 + Math.random() * 0.35,
        color,
        size: 3 + Math.random() * 4
      });
    }
  }

  function resolveStrike() {
    if (stateJoust.phase !== "fpp_aim" || stateJoust.struck) return;
    stateJoust.struck = true;

    const gs = window.KTGame.getState();
    const d = window.KTData.getDerivedStats(gs);
    const rival = window.KTData.getCurrentRival(gs.week);
    const tip = getCurrentTipPos(d);
    const b = getTargetBounds();

    let zone = "miss";
    if (Math.abs(tip.x - b.cx) <= b.halfW + 18) {
      if (tip.y >= b.helmYMin && tip.y < b.helmYMax) zone = "helm";
      else if (tip.y >= b.shieldYMin && tip.y <= b.shieldYMax) zone = "shield";
      else if (tip.y > b.horseYMin && tip.y <= b.horseYMax) zone = "horse";
    }

    // Zużycie sprzętu (kopia, zbroja oraz hełm)
    const lanceId = gs.equipped.lance;
    const armorId = gs.equipped.armor;
    const helmId = gs.equipped.helm;
    const prevLanceDur = gs.durability[lanceId] ?? 100;

    gs.durability[lanceId] = Math.max(0, prevLanceDur - (zone === "miss" ? 3 : 9));
    gs.durability[armorId] = Math.max(0, (gs.durability[armorId] ?? 100) - 6);
    gs.durability[helmId] = Math.max(0, (gs.durability[helmId] ?? 100) - 4);

    // Ryzyko pęknięcia skrajnie zużytej kopii (< 25%) przy kontakcie
    const lanceSnapped = (zone === "helm" || zone === "shield") && prevLanceDur < 25 && Math.random() < 0.45;

    const speedFactor = 0.75 + (stateJoust.speedPct / 100) * 0.55;
    const distQuality = (stateJoust.fppProgress >= 0.45 && stateJoust.fppProgress <= 0.98) ? 1.15 : 0.82;
    const playerPower = lanceSnapped ? 0 : (d.impetus * speedFactor * distQuality);

    const rivalAttackPower = rival.str * 5.5 + Math.random() * 20;
    const playerDefense = d.armorTotal * 2.2 + gs.stats.rid * 4;

    if (zone === "horse") {
      gs.honor = Math.max(0, gs.honor - 12);
      stateJoust.outcomeText = "FAUL! Kopia zraniła wierzchowca rywala — utrata honoru (-12) i brak punktów.";
      window.KTGame.addLog("Sędziowie karzą Cię za uderzenie w konia rywala (-12 Honoru).");
    } else if (lanceSnapped) {
      stateJoust.rivalPts += 1;
      stateJoust.shake = 11;
      spawnParticles(tip.x, tip.y, 18, "#8c5d11");
      stateJoust.outcomeText = "TRZASK! Zaniedbana kopia pęka w dłoni przed przekazaniem impetu — rywal punktuje (+1 pkt rywala)!";
      window.KTGame.addLog("Twoja zużyta kopia rozpadła się przy uderzeniu! Odwiedź Kuźnię.");
    } else if (zone === "miss") {
      stateJoust.outcomeText = `PUDŁO! Grot minął cel (dystans ${Math.round(stateJoust.fppProgress * 100)}%) — brak punktów.`;
      window.KTGame.addLog("Kopia minęła cel podczas najazdu.");
    } else if (zone === "helm" && playerPower >= rival.defense * 1.08) {
      stateJoust.playerPts += 3;
      gs.fame += 6;
      stateJoust.outcomeText = `POTĘŻNY CIOS W HEŁM! ${rival.name} chwieje się w siodle (+3 pkt, +6 Sławy).`;
      spawnParticles(tip.x, tip.y, 28, "#dfb04a");
      stateJoust.shake = 15;
      window.KTGame.addLog(`Czyste trafienie w hełm (${rival.name}) — +3 pkt i +6 Sławy!`);
    } else if (zone === "shield" && playerPower >= rival.defense * 0.88) {
      stateJoust.playerPts += 2;
      stateJoust.outcomeText = `KRUSZENIE NA TARCZY! Mocny cios w tarczę rywala (+2 pkt).`;
      spawnParticles(tip.x, tip.y, 22, "#e2d1ae");
      stateJoust.shake = 10;
      window.KTGame.addLog("Celne kruszenie kopii na tarczy rywala (+2 pkt).");
    } else if (rivalAttackPower > playerDefense + 18 && Math.random() < 0.4) {
      stateJoust.rivalPts += 2;
      gs.durability[helmId] = Math.max(0, gs.durability[helmId] - 6);
      stateJoust.outcomeText = "CIĘŻKI UPADEK! Rywal przebija Twoją gardę i wysadza Cię z siodła (+2 pkt rywala).";
      stateJoust.shake = 17;
      if (gs.woundWeeks === 0 && Math.random() < Math.max(0.15, 0.55 - gs.stats.end * 0.05)) {
        gs.woundWeeks = 2;
        window.KTGame.addLog("Upadek w szrankach kończy się stłuczeniem żeber (-2 STR na 2 tyg.).");
      } else {
        window.KTGame.addLog("Zostajesz wysadzony z siodła, lecz unikasz kontuzji!");
      }
    } else if (rivalAttackPower > playerDefense + 6) {
      stateJoust.rivalPts += 1;
      stateJoust.outcomeText = "WIZURA DRŻY OD UDERZENIA! Rywal zdobywa przewagę (+1 pkt rywala), lecz utrzymujesz siodło.";
      stateJoust.shake = 11;
      window.KTGame.addLog("Rywal punktuje na Twojej tarczy (+1 pkt rywala).");
    } else {
      stateJoust.playerPts += 1;
      stateJoust.outcomeText = "ZWARCIE W SZRANKACH! Twój cios okazuje się pewniejszy (+1 pkt).";
      spawnParticles(tip.x, tip.y, 14, "#dfb04a");
      window.KTGame.addLog("Zyskujesz punkt przewagi w zwarciu (+1 pkt).");
    }

    stateJoust.phase = "outcome";
    stateJoust.phaseTimer = OUTCOME_DURATION_SEC;
    syncHudLabels("3. Rozstrzygnięcie", null);
    window.KTGame.renderAll();
  }

  function finishPassOrMatch() {
    if (stateJoust.pass < stateJoust.maxPasses) {
      stateJoust.pass += 1;
      startGallopPhase();
      return;
    }

    const gs = window.KTGame.getState();
    const rival = window.KTData.getCurrentRival(gs.week);
    const won = stateJoust.playerPts >= stateJoust.rivalPts;

    if (won) {
      gs.wins += 1;
      gs.gold += rival.reward;
      gs.fame += rival.fame;
      gs.honor = Math.min(100, gs.honor + 5);
      window.KTGame.addLog(`ZWYCIĘSTWO (${stateJoust.playerPts}:${stateJoust.rivalPts}) nad: ${rival.name}! Nagroda: +${rival.reward} zł, +${rival.fame} Sławy.`);
    } else {
      gs.losses += 1;
      gs.honor = Math.max(0, gs.honor - 8);
      window.KTGame.addLog(`Porażka (${stateJoust.playerPts}:${stateJoust.rivalPts}) z: ${rival.name}.`);
    }

    stateJoust.phase = "idle";
    stateJoust.fppProgress = 0;
    stateJoust.speedPct = 0;
    stateJoust.fatiguePct = 0;
    updateMetersUI();
    syncHudLabels("Pojedynek zakończony", "Wynik zapisano w kronice. Odwiedź Kuźnię, Cyrulika lub rozpocznij kolejny tydzień.");

    window.KTGame.advanceWeek();
  }

  function updateMetersUI() {
    const s = Math.round(stateJoust.speedPct);
    const f = Math.round(stateJoust.fatiguePct);
    const dist = Math.round(stateJoust.fppProgress * 100);
    document.getElementById("speed-pct").textContent = `${s}%`;
    document.getElementById("fatigue-pct").textContent = `${f}%`;
    document.getElementById("dist-pct").textContent = `${dist}%`;
    document.getElementById("meter-speed").style.width = `${s}%`;
    document.getElementById("meter-fatigue").style.width = `${f}%`;
    document.getElementById("meter-dist").style.width = `${dist}%`;
  }

  function update(dt) {
    stateJoust.animClock += dt;

    if (stateJoust.shake > 0.1) {
      stateJoust.shake *= Math.pow(0.0015, dt);
    } else {
      stateJoust.shake = 0;
    }

    for (let i = stateJoust.particles.length - 1; i >= 0; i--) {
      const p = stateJoust.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 480 * dt;
      p.life -= dt;
      if (p.life <= 0) stateJoust.particles.splice(i, 1);
    }

    if (stateJoust.phase === "gallop") {
      stateJoust.speedPct = Math.max(10, stateJoust.speedPct - 10.8 * dt);
      stateJoust.phaseTimer -= dt;
      updateMetersUI();
      if (stateJoust.phaseTimer <= 0) {
        startFppAimPhase();
      }
    } else if (stateJoust.phase === "fpp_aim") {
      // Przelicznik 60 FPS ze starego 0.0018 -> 0.108 postępu na sekundę, niezależnie od Hz monitora
      const basePacePerSec = 0.108 + (stateJoust.speedPct / 100) * 0.016;
      const pace = basePacePerSec / AIM_DURATION_MULT;

      stateJoust.fppProgress = Math.min(1, stateJoust.fppProgress + pace * dt);
      updateMetersUI();
      if (stateJoust.fppProgress >= 1 && !stateJoust.struck) {
        resolveStrike();
      }
    } else if (stateJoust.phase === "outcome") {
      stateJoust.phaseTimer -= dt;
      if (stateJoust.phaseTimer <= 0) {
        finishPassOrMatch();
      }
    }
  }

  function render() {
    if (!ctx || !canvas) return;
    const gs = window.KTGame.getState();
    const d = window.KTData.getDerivedStats(gs);
    const rival = window.KTData.getCurrentRival(gs.week);
    const bounds = getTargetBounds();
    const tip = getCurrentTipPos(d);

    window.KTModels.renderJoustScene(ctx, canvas, stateJoust, gs, d, rival, bounds, tip);
  }

  function resetToIdle() {
    stateJoust.phase = "idle";
    stateJoust.pass = 0;
    stateJoust.speedPct = 0;
    stateJoust.fatiguePct = 0;
    stateJoust.fppProgress = 0;
    stateJoust.particles = [];
    updateMetersUI();
    syncHudLabels("Gotowy w obozie", "Kliknij „Rozpocznij pojedynek” (20 zł), aby wjechać w szranki.");
  }

  return {
    init,
    beginMatch,
    handleSpaceKey,
    update,
    render,
    resetToIdle,
    getPhase: () => stateJoust.phase,
    getSnapshot: () => ({ ...stateJoust, particles: [] }),
    restoreSnapshot: (snap) => {
      if (!snap) return;
      Object.assign(stateJoust, snap, { particles: [] });
      updateMetersUI();
    }
  };
})();
