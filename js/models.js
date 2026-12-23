// Fabryka grafiki SVG i Canvas 2D dla Kronik Turniejowych Królestwa (wzorzec analogiczny do HPModels)
window.KTModels = (function () {

  function buildShieldSVG(heraldry, width = 62, height = 74) {
    const { field, charge, chargeColor } = heraldry;
    let chargeSvg = "";
    if (charge === "rose") {
      chargeSvg = `<circle cx="31" cy="37" r="10" fill="${chargeColor}" stroke="#231912" stroke-width="1.5"/><circle cx="31" cy="37" r="4" fill="none" stroke="#231912" stroke-width="1.3"/>`;
    } else if (charge === "star") {
      chargeSvg = `<polygon points="31,23 34.5,33 45,33 36.5,39 39.8,49 31,43 22.2,49 25.5,39 17,33 27.5,33" fill="${chargeColor}" stroke="#231912" stroke-width="1.2"/>`;
    } else if (charge === "cross") {
      chargeSvg = `<rect x="27.8" y="21" width="6.4" height="32" fill="${chargeColor}" stroke="#231912" stroke-width="1.2"/><rect x="19" y="32" width="24" height="6.4" fill="${chargeColor}" stroke="#231912" stroke-width="1.2"/>`;
    } else {
      chargeSvg = `<polyline points="18,45 31,25 44,45" fill="none" stroke="${chargeColor}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    }

    return `
      <svg viewBox="0 0 62 74" width="${width}" height="${height}">
        <path d="M7 5 H55 V35 C55 54 31 69 31 69 C31 69 7 54 7 35 Z" fill="${field}" stroke="#2b1e16" stroke-width="3"/>
        ${chargeSvg}
      </svg>
    `;
  }

  function drawCanvasCharge(ctx, x, y, r, heraldry) {
    ctx.fillStyle = heraldry.chargeColor;
    ctx.strokeStyle = heraldry.chargeColor;
    if (heraldry.charge === "rose") {
      ctx.beginPath();
      ctx.arc(x, y, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    } else if (heraldry.charge === "cross") {
      ctx.fillRect(x - r * 0.14, y - r * 0.55, r * 0.28, r * 1.1);
      ctx.fillRect(x - r * 0.5, y - r * 0.14, r * 1.0, r * 0.28);
    } else if (heraldry.charge === "chevron") {
      ctx.lineWidth = Math.max(2, r * 0.22);
      ctx.beginPath();
      ctx.moveTo(x - r * 0.48, y + r * 0.25);
      ctx.lineTo(x, y - r * 0.3);
      ctx.lineTo(x + r * 0.48, y + r * 0.25);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, r * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHelmVisor(ctx, w, h, visibility) {
    const marginX = Math.round((1 - visibility) * 230) + 22;
    const marginY = Math.round((1 - visibility) * 130) + 18;

    ctx.fillStyle = "rgba(18, 12, 8, 0.9)";
    ctx.fillRect(0, 0, w, marginY);
    ctx.fillRect(0, h - marginY, w, marginY);
    ctx.fillRect(0, 0, marginX, h);
    ctx.fillRect(w - marginX, 0, marginX, h);

    ctx.fillStyle = "#2b1e16";
    ctx.fillRect(w / 2 - 4, marginY - 4, 8, h - marginY * 2 + 8);
  }

  function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = text.split(" ");
    let line = "";
    let curY = y;
    for (let n = 0; n < words.length; n++) {
      const testLine = line + words[n] + " ";
      if (ctx.measureText(testLine).width > maxWidth && n > 0) {
        ctx.fillText(line.trim(), x, curY);
        line = words[n] + " ";
        curY += lineHeight;
      } else {
        line = testLine;
      }
    }
    ctx.fillText(line.trim(), x, curY);
  }

  function renderJoustScene(ctx, canvas, joust, state, derived, rival, targetBounds, tipPos) {
    const w = canvas.width;
    const h = canvas.height;

    ctx.save();
    if (joust.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * joust.shake, (Math.random() - 0.5) * joust.shake);
    }

    // Niebo i murawa szranków
    const gradSky = ctx.createLinearGradient(0, 0, 0, 215);
    gradSky.addColorStop(0, "#3b4d6b");
    gradSky.addColorStop(1, "#c8b28c");
    ctx.fillStyle = gradSky;
    ctx.fillRect(0, 0, w, 215);

    ctx.fillStyle = "#5c6e3b";
    ctx.fillRect(0, 215, w, h - 215);

    // Bariera szranków (tilt)
    ctx.strokeStyle = "#3d2817";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 250);
    ctx.lineTo(w, 250);
    ctx.stroke();

    if (joust.phase === "idle") {
      ctx.fillStyle = "rgba(29, 20, 14, 0.78)";
      ctx.fillRect(75, 130, w - 150, 160);
      ctx.strokeStyle = "#dfb04a";
      ctx.lineWidth = 2;
      ctx.strokeRect(75, 130, w - 150, 160);

      ctx.fillStyle = "#efe3c8";
      ctx.font = "bold 22px Cinzel, serif";
      ctx.textAlign = "center";
      ctx.fillText(state.seasonFinished ? "SEZON ZAKOŃCZONY W KRONIKACH" : "POCZET GOTOWY DO SZARŻY", w / 2, 182);
      ctx.font = "italic 17px Crimson Pro, serif";
      ctx.fillText(
        state.seasonFinished
          ? "Rozpocznij nowy sezon, aby ponownie stanąć w szranki."
          : `Następny przeciwnik: ${rival.name} (${rival.title})`,
        w / 2,
        220
      );
      ctx.font = "15px Crimson Pro, serif";
      ctx.fillStyle = "#dfb04a";
      ctx.fillText(`Obrona rywala: ${rival.defense} • Nagroda: ${rival.reward} zł i +${rival.fame} Sławy`, w / 2, 252);
    } else if (joust.phase === "gallop") {
      const bob = Math.sin(joust.animClock * 16) * (4 + joust.speedPct * 0.06);
      const horseItem = window.KTData.findItem(state.equipped.horse);
      ctx.fillStyle = horseItem?.coat || "#4a2e19";
      ctx.beginPath();
      ctx.ellipse(w / 2, 365 + bob, 130, 80, 0, 0, Math.PI * 2);
      ctx.fill();

      const secsLeft = Math.max(0.1, joust.phaseTimer).toFixed(1);
      ctx.fillStyle = "#efe3c8";
      ctx.font = "bold 18px Cinzel, serif";
      ctx.textAlign = "center";
      ctx.fillText(`ROZPĘDZASZ KONIA (${secsLeft}s do opuszczenia kopii) — SPACJA / LPM!`, w / 2, 50);
    } else if (joust.phase === "fpp_aim") {
      const b = targetBounds;
      const bobY = Math.sin(joust.animClock * 14) * 5;
      const cy = b.cy + bobY;

      ctx.save();
      ctx.translate(b.cx, cy);
      ctx.scale(b.scale, b.scale);

      // Koń rywala
      ctx.fillStyle = "#4b301c";
      ctx.fillRect(-48, 35, 96, 75);

      // Pancerz rywala
      ctx.fillStyle = "#5c6878";
      ctx.fillRect(-34, -35, 68, 72);

      // Hełm rywala
      ctx.fillStyle = "#9aa7b8";
      ctx.beginPath();
      ctx.arc(0, -50, 22, 0, Math.PI * 2);
      ctx.fill();

      // Tarcza z prawdziwym herbem RYWALA (a nie gracza!)
      ctx.fillStyle = rival.heraldry.field;
      ctx.beginPath();
      ctx.arc(-16, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#dfb04a";
      ctx.lineWidth = 3;
      ctx.stroke();
      drawCanvasCharge(ctx, -16, 0, 24, rival.heraldry);

      // Ramki stref trafienia (w Etapie B zastąpimy je pełną sylwetką rycerza)
      ctx.strokeStyle = "rgba(223, 176, 74, 0.48)";
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-42, -68, 84, 36);
      ctx.strokeRect(-44, -32, 88, 64);

      ctx.restore();

      // Kopia gracza i celownik
      ctx.strokeStyle = derived.lanceDur < 35 ? "#9c5a3c" : "#d8a43b";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(80, 405);
      ctx.lineTo(tipPos.x, tipPos.y);
      ctx.stroke();

      const optimalDist = joust.fppProgress >= 0.45 && joust.fppProgress <= 0.98;
      ctx.strokeStyle = optimalDist ? "#4ade80" : "#dfb04a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tipPos.x, tipPos.y, 14, 0, Math.PI * 2);
      ctx.stroke();

      drawHelmVisor(ctx, w, h, derived.visibility);

      ctx.fillStyle = "#efe3c8";
      ctx.font = "bold 15px Cinzel, serif";
      ctx.textAlign = "center";
      ctx.fillText(`NAJAZD RYWALA: ${Math.round(joust.fppProgress * 100)}% — KLIKNIJ LUB SPACJA ABY UDERZYĆ`, w / 2, 42);
    } else if (joust.phase === "outcome") {
      ctx.fillStyle = "rgba(24, 16, 11, 0.88)";
      ctx.fillRect(50, 115, w - 100, 195);
      ctx.strokeStyle = "#dfb04a";
      ctx.lineWidth = 2;
      ctx.strokeRect(50, 115, w - 100, 195);

      ctx.fillStyle = "#dfb04a";
      ctx.font = "bold 20px Cinzel, serif";
      ctx.textAlign = "center";
      ctx.fillText(`ROZSTRZYGNIĘCIE SZARŻY (${joust.pass}/${joust.maxPasses})`, w / 2, 155);

      ctx.fillStyle = "#efe3c8";
      ctx.font = "18px Crimson Pro, serif";
      wrapCanvasText(ctx, joust.outcomeText, w / 2, 198, w - 150, 25);
    }

    // Cząsteczki
    for (const p of joust.particles) {
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }

    ctx.restore();
  }

  return {
    buildShieldSVG,
    renderJoustScene
  };
})();
