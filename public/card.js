/* Term Sheet 1080x1350 JPEG Generator */
(function () {
  function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawBrandMark(ctx, x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    const s = size / 40;
    ctx.scale(s, s);

    // Head
    ctx.fillStyle = '#151413';
    ctx.beginPath();
    ctx.moveTo(9, 17);
    ctx.bezierCurveTo(9, 9.5, 13.8, 5, 20, 5);
    ctx.bezierCurveTo(26.2, 5, 31, 9.5, 31, 17);
    ctx.lineTo(31, 23.5);
    ctx.bezierCurveTo(31, 30.7, 26.4, 36, 20, 36);
    ctx.bezierCurveTo(13.6, 36, 9, 30.7, 9, 23.5);
    ctx.closePath();
    ctx.fill();

    // Pink forehead card
    ctx.fillStyle = '#FF6FAE';
    ctx.strokeStyle = '#151413';
    ctx.lineWidth = 2.6;
    roundRect(ctx, 5, 6, 30, 14, 4.5);
    ctx.fill();
    ctx.stroke();

    // Dash on card
    ctx.strokeStyle = '#151413';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(13.5, 13);
    ctx.lineTo(26.5, 13);
    ctx.stroke();

    ctx.restore();
  }

  function wrapText(ctx, text, maxWidth) {
    const words = text.split(/\s+/);
    const lines = [];
    let current = '';
    for (const w of words) {
      const test = current ? current + ' ' + w : w;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  window.generateTermSheet = async function generateTermSheet(summary) {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const W = 1080;
    const H = 1350;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const DISPLAY = '"Bricolage Grotesque", system-ui, sans-serif';
    const MONO = '"JetBrains Mono", monospace';

    // Background paper
    ctx.fillStyle = '#F2EDE3';
    ctx.fillRect(0, 0, W, H);

    // Header: Brand mark + Forehead Capital
    const padX = 72;
    drawBrandMark(ctx, padX, 66, 62);
    ctx.fillStyle = '#151413';
    ctx.font = `800 36px ${DISPLAY}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('Forehead Capital', padX + 78, 97);

    // Header right: Fund pill
    const fundLabel = summary.fundTier || 'FUND I';
    ctx.font = `600 22px ${MONO}`;
    const pillW = Math.max(132, ctx.measureText(fundLabel).width + 52);
    const pillX = W - padX - pillW;
    ctx.strokeStyle = '#151413';
    ctx.lineWidth = 3;
    roundRect(ctx, pillX, 68, pillW, 54, 27);
    ctx.stroke();
    ctx.fillStyle = '#151413';
    ctx.textAlign = 'center';
    ctx.fillText(fundLabel, pillX + pillW / 2, 95);
    ctx.textAlign = 'left';

    // Kicker
    ctx.fillStyle = '#7A7368';
    ctx.font = `500 24px ${MONO}`;
    ctx.textBaseline = 'top';
    ctx.fillText(`TERM SHEET  ·  ${summary.runway}S RUNWAY`, padX, 206);

    // Headline with pink highlight on middle line
    const unitWord = summary.funded === 1 ? summary.deck.unit[0] : summary.deck.unit[1];
    const seenCount = Math.max(1, summary.seenCount);
    const line1 = 'I guessed';
    const line2 = `${summary.funded} out of ${seenCount}`;
    const line3 = unitWord;

    ctx.font = `800 112px ${DISPLAY}`;
    const line2Width = ctx.measureText(line2).width;

    // Pink highlighter stripe behind line2
    ctx.fillStyle = '#FF6FAE';
    ctx.fillRect(padX - 8, 424, line2Width + 16, 46);

    ctx.fillStyle = '#151413';
    ctx.fillText(line1, padX, 278);
    ctx.fillText(line2, padX, 380);
    ctx.fillText(line3, padX, 482);

    // Verdict subtitle
    ctx.fillStyle = '#3A3732';
    ctx.font = `700 38px ${DISPLAY}`;
    ctx.fillText(summary.verdict, padX, 646);

    // Deck Card with hard shadow
    const cardX = padX;
    const cardY = 742;
    const cardW = W - padX * 2;
    const cardH = 414;
    const cardR = 32;

    // Shadow
    ctx.fillStyle = '#151413';
    roundRect(ctx, cardX + 10, cardY + 14, cardW, cardH, cardR);
    ctx.fill();

    // Card fill
    ctx.fillStyle = summary.deck.c;
    ctx.strokeStyle = '#151413';
    ctx.lineWidth = 4.5;
    roundRect(ctx, cardX, cardY, cardW, cardH, cardR);
    ctx.fill();
    ctx.stroke();

    // Card deck label
    ctx.fillStyle = summary.deck.k;
    ctx.globalAlpha = 0.84;
    ctx.font = `600 23px ${MONO}`;
    ctx.fillText(`${summary.deck.name.toUpperCase()} DECK`, cardX + 46, cardY + 48);
    ctx.globalAlpha = 1;

    // Card content inside
    const fundedItems = summary.history.filter((h) => h.status === 'funded').map((h) => h.name);
    ctx.fillStyle = summary.deck.k;
    if (fundedItems.length === 0) {
      ctx.font = `800 72px ${DISPLAY}`;
      ctx.fillText('Passed on', cardX + 46, cardY + 178);
      ctx.fillText('every pitch.', cardX + 46, cardY + 256);
    } else {
      const preview = fundedItems.slice(0, 4).join(' · ') + (fundedItems.length > 4 ? ` +${fundedItems.length - 4} more` : '');
      ctx.font = `800 50px ${DISPLAY}`;
      const lines = wrapText(ctx, preview, cardW - 96).slice(0, 4);
      let ty = cardY + 132;
      for (const l of lines) {
        ctx.fillText(l, cardX + 46, ty);
        ty += 62;
      }
    }

    // Tilted stamp badge top-right of card
    ctx.save();
    const isPass = summary.funded === 0;
    const stampW = 240;
    const stampH = 86;
    const stampCx = cardX + cardW - 108;
    const stampCy = cardY + 8;
    ctx.translate(stampCx, stampCy);
    ctx.rotate(isPass ? 0.06 : -0.06);

    ctx.fillStyle = isPass ? '#FF4A2E' : '#19C37D';
    ctx.strokeStyle = '#151413';
    ctx.lineWidth = 4.5;
    roundRect(ctx, -stampW / 2, -stampH / 2, stampW, stampH, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isPass ? '#151413' : '#03170D';
    ctx.font = `800 44px ${DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isPass ? 'PASS' : 'FUNDED', 0, 2);
    ctx.restore();

    // Bottom horizontal rule
    ctx.strokeStyle = '#151413';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(padX, 1222);
    ctx.lineTo(W - padX, 1222);
    ctx.stroke();

    // Footer left
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#3A3732';
    ctx.font = `500 22px ${MONO}`;
    ctx.fillText('CAN YOU BEAT THAT?', padX, 1272);

    // Footer right with pink underline highlight
    const domain = 'foreheadcapital.com';
    ctx.font = `800 34px ${DISPLAY}`;
    const domW = ctx.measureText(domain).width;
    ctx.fillStyle = '#FF6FAE';
    ctx.fillRect(W - padX - domW - 4, 1274, domW + 8, 18);
    ctx.fillStyle = '#151413';
    ctx.textAlign = 'right';
    ctx.fillText(domain, W - padX, 1268);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    const url = URL.createObjectURL(blob);
    const filename = `forehead-capital-${summary.deck.id}-${summary.funded}-of-${seenCount}.jpg`;
    return { blob, url, filename };
  };
})();
