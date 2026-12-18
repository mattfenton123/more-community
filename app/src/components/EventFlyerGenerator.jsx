"use client";
import QRCode from 'qrcode';
import { getEventUrl } from '../lib/eventLinks';
import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { jsPDF } from 'jspdf';
import { X, DownloadSimple as Download, Printer, Copy, Check, Image as ImageIcon, TextT as Type, Palette, Layout, CaretDown as ChevronDown, MapPin, Clock, CalendarBlank as Calendar, ShareNetwork as Share2 } from '@phosphor-icons/react';
import { formatShareLocation } from '../lib/location';

const FLYER_FORMATS = {
  story: {
    id: 'story',
    label: 'Story 9:16',
    subtitle: 'Instagram & WhatsApp Status',
    width: 1080,
    height: 1920,
    maxPreviewPx: 264,
    maxTitleCanvasPx: 76,
    maxTitleLines: 3,
    maxDescLines: 5,
  },
  portrait: {
    id: 'portrait',
    label: 'Poster 4:5',
    subtitle: 'Instagram Feed & Print',
    width: 1080,
    height: 1350,
    maxPreviewPx: 320,
    maxTitleCanvasPx: 70,
    maxTitleLines: 3,
    maxDescLines: 4,
  },
  square: {
    id: 'square',
    label: 'WhatsApp 1:1',
    subtitle: 'WhatsApp & Facebook Chats',
    width: 1080,
    height: 1080,
    maxPreviewPx: 330,
    maxTitleCanvasPx: 62,
    maxTitleLines: 3,
    maxDescLines: 3,
  },
};

// ─── 20 Curated Google Fonts ────────────────────────────────────
const FONT_OPTIONS = [
  { name: 'Syne', category: 'Display' },
  { name: 'Instrument Serif', category: 'Serif' },
  { name: 'Plus Jakarta Sans', category: 'Sans' },
  { name: 'Inter', category: 'Sans' },
  { name: 'Fraunces', category: 'Sans' },
  { name: 'Space Grotesk', category: 'Sans' },
  { name: 'DM Sans', category: 'Sans' },
  { name: 'Poppins', category: 'Sans' },
  { name: 'Montserrat', category: 'Sans' },
  { name: 'Raleway', category: 'Sans' },
  { name: 'Playfair Display', category: 'Serif' },
  { name: 'Lora', category: 'Serif' },
  { name: 'Merriweather', category: 'Serif' },
  { name: 'Crimson Text', category: 'Serif' },
  { name: 'Bebas Neue', category: 'Display' },
  { name: 'Righteous', category: 'Display' },
  { name: 'Archivo Black', category: 'Display' },
  { name: 'Oswald', category: 'Sans' },
  { name: 'Bitter', category: 'Serif' },
  { name: 'Space Mono', category: 'Mono' },
];

function loadFont(fontName) {
  if (typeof document === 'undefined') return;
  const id = `font-${fontName.replace(/\s+/g, '-').toLowerCase()}`;
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fontName)}:wght@400;600;700;800&display=swap`;
  document.head.appendChild(link);
}

const COLOUR_PRESETS = [
  { name: 'Terracotta', value: '#EB5738' },
  { name: 'Blue', value: '#3b82f6' },
  { name: 'Purple', value: '#8b5cf6' },
  { name: 'Rose', value: '#f43f5e' },
  { name: 'Amber', value: '#f59e0b' },
  { name: 'Emerald', value: '#10b981' },
  { name: 'Indigo', value: '#6366f1' },
  { name: 'Coral', value: '#fb7185' },
  { name: 'Slate', value: '#475569' },
  { name: 'White', value: '#ffffff' },
];

function parseHexRgb(hex, fallback = { r: 235, g: 87, b: 56 }) {
  const raw = String(hex || '').replace('#', '').trim();
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return fallback;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function hexToRgba(hex, alpha = 1) {
  const { r, g, b } = parseHexRgb(hex, { r: 255, g: 255, b: 255 });
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isDarkHex(hex) {
  const { r, g, b } = parseHexRgb(hex, { r: 255, g: 255, b: 255 });
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.42;
}

const TEMPLATES = {
  bold: {
    name: 'Bold',
    description: 'Vivid gradient, bold title',
    overlay: (accent) => `linear-gradient(160deg, ${hexToRgba(accent, 0.88)} 0%, rgba(12,12,14,0.58) 52%, rgba(0,0,0,0.92) 100%)`,
    baseCanvasSize: 72,
    basePreviewPx: 22,
    titleWeight: 800,
    bodyOpacity: 0.92,
    infoBg: (accent, darkText) => (darkText ? 'rgba(255,255,255,0.84)' : 'rgba(255,255,255,0.16)'),
    infoBorder: (accent, darkText) => (darkText ? hexToRgba(accent, 0.35) : hexToRgba(accent, 0.4)),
  },
  minimal: {
    name: 'Minimal',
    description: 'Clean, typography-focused',
    overlay: (accent) => {
      const { r, g, b } = parseHexRgb(accent);
      const deepR = Math.round(r * 0.12 + 16);
      const deepG = Math.round(g * 0.12 + 16);
      const deepB = Math.round(b * 0.12 + 18);
      return `radial-gradient(circle at 92% 10%, ${hexToRgba(accent, 0.32)} 0%, transparent 56%), linear-gradient(180deg, rgba(${deepR},${deepG},${deepB},0.94) 0%, rgba(18,18,20,0.98) 100%)`;
    },
    baseCanvasSize: 68,
    basePreviewPx: 21,
    titleWeight: 700,
    bodyOpacity: 0.86,
    infoBg: (accent, darkText) => (darkText ? 'rgba(255,255,255,0.86)' : hexToRgba(accent, 0.22)),
    infoBorder: (accent) => hexToRgba(accent, 0.52),
  },
  photo: {
    name: 'Photo',
    description: 'Full-bleed image, colour scrim',
    overlay: (accent) => {
      const { r, g, b } = parseHexRgb(accent);
      const midR = Math.round(r * 0.24);
      const midG = Math.round(g * 0.24);
      const midB = Math.round(b * 0.24);
      const botR = Math.round(r * 0.32);
      const botG = Math.round(g * 0.32);
      const botB = Math.round(b * 0.32);
      return `linear-gradient(180deg, rgba(0,0,0,0.14) 0%, rgba(${midR},${midG},${midB},0.46) 46%, rgba(${botR},${botG},${botB},0.94) 100%)`;
    },
    baseCanvasSize: 64,
    basePreviewPx: 20,
    titleWeight: 700,
    bodyOpacity: 0.9,
    infoBg: (accent, darkText) => (darkText ? 'rgba(255,255,255,0.84)' : hexToRgba(accent, 0.24)),
    infoBorder: (accent) => hexToRgba(accent, 0.55),
  },
};

function computeFittedTitle(ctx, { text, font, weight, startSize, minSize = 34, maxWidth, maxLines = 3 }) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return { fontSize: startSize, lines: [] };
  const words = clean.split(' ');
  let size = Math.max(minSize, Math.round(startSize));

  while (size > minSize) {
    ctx.font = `${weight} ${size}px "${font}", sans-serif`;
    const wordOverflows = words.some((w) => ctx.measureText(w).width > maxWidth);
    const allLines = wrapCanvasLines(ctx, clean, maxWidth, 20);
    if (!wordOverflows && allLines.length <= maxLines) {
      return { fontSize: size, lines: allLines };
    }
    size -= 2;
  }

  ctx.font = `${weight} ${minSize}px "${font}", sans-serif`;
  return { fontSize: minSize, lines: wrapCanvasLines(ctx, clean, maxWidth, maxLines) };
}

function wrapCanvasLines(ctx, text, maxWidth, maxLines = 4) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (!current) {
      // Single very long word: slice cleanly to fit maxWidth
      let slice = word;
      while (slice.length > 1 && ctx.measureText(`${slice}…`).width > maxWidth) {
        slice = slice.slice(0, -1);
      }
      lines.push(`${slice}…`);
      if (lines.length >= maxLines) return lines;
    } else {
      lines.push(current);
      if (lines.length >= maxLines) {
        // Add ellipsis to last line if words remain
        let last = lines[lines.length - 1];
        while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
          last = last.slice(0, -1);
        }
        lines[lines.length - 1] = `${last}…`;
        return lines;
      }
      current = word;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

function truncateCanvasText(ctx, text, maxWidth) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let out = clean;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out.trim()}…`;
}

export default function EventFlyerGenerator({ event, community, onClose, uploadImage }) {
  const flyerRef = useRef(null);
  const fileInputRef = useRef(null);

  const [template, setTemplate] = useState('bold');
  const [formatId, setFormatId] = useState('story');
  const [font, setFont] = useState('Syne');
  const [accent, setAccent] = useState('#EB5738');
  const [customColour, setCustomColour] = useState('#EB5738');
  const [titleText, setTitleText] = useState(event?.title || 'Event Title');
  const [subtitleText, setSubtitleText] = useState(community?.name || 'Community Name');
  const [bodyText, setBodyText] = useState(event?.description || '');
  const [bgImage, setBgImage] = useState(event?.image || community?.image || community?.cover_image || '');
  const [bgSource, setBgSource] = useState(event?.image ? 'event' : 'community');
  const [isUploading, setIsUploading] = useState(false);
  const [exportStatus, setExportStatus] = useState(null);
  const [titleColor, setTitleColor] = useState('#ffffff');
  const [bodyColor, setBodyColor] = useState('#ffffff');
  const [titleSizeMultiplier, setTitleSizeMultiplier] = useState(1);
  const [overlayOpacity, setOverlayOpacity] = useState(0.85);
  const [activePanel, setActivePanel] = useState('template');
  const [showFontDropdown, setShowFontDropdown] = useState(false);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState('');
  const [fontReadyTick, setFontReadyTick] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined' || !event) return;
    const url = getEventUrl(event, { origin: window.location.origin });
    QRCode.toDataURL(url, {
      width: 360,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#111111', light: '#ffffff' },
    })
      .then((res) => setQrCodeDataUrl(res))
      .catch((err) => console.error('QR code generation failed:', err));
  }, [event]);

  useEffect(() => {
    loadFont(font);
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      let cancelled = false;
      document.fonts.ready.then(() => {
        if (!cancelled) setFontReadyTick((t) => t + 1);
      }).catch(() => {});
      return () => {
        cancelled = true;
      };
    }
  }, [font]);

  useEffect(() => {
    ['Syne', 'Instrument Serif', 'Plus Jakarta Sans'].forEach(loadFont);
  }, []);

  const tmpl = TEMPLATES[template] || TEMPLATES.bold;
  const activeFormat = FLYER_FORMATS[formatId] || FLYER_FORMATS.story;
  const previewScale = activeFormat.maxPreviewPx / activeFormat.width;

  // Deterministic canvas-matched title sizing so Bold, Minimal & Photo ALWAYS fit without overflow
  const fittedTitle = useMemo(() => {
    const startSize = Math.round(
      Math.min(tmpl.baseCanvasSize, activeFormat.maxTitleCanvasPx || tmpl.baseCanvasSize) * titleSizeMultiplier
    );
    if (typeof document === 'undefined') {
      return { fontSize: Math.max(34, Math.min(startSize, 60)), lines: [] };
    }
    const canvasMeasure = document.createElement('canvas');
    const ctxMeasure = canvasMeasure.getContext('2d');
    if (!ctxMeasure) {
      return { fontSize: Math.max(34, Math.min(startSize, 60)), lines: [] };
    }
    const maxW = activeFormat.width - 88 * 2;
    return computeFittedTitle(ctxMeasure, {
      text: titleText,
      font,
      weight: tmpl.titleWeight,
      startSize,
      minSize: 34,
      maxWidth: maxW,
      maxLines: activeFormat.maxTitleLines || 3,
    });
  }, [titleText, font, tmpl, activeFormat, titleSizeMultiplier, fontReadyTick]);

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const url = await uploadImage(file);
      setBgImage(url);
      setBgSource('custom');
    } catch (err) {
      console.error('Upload failed:', err);
    }
    setIsUploading(false);
  };

  const handleBgSourceChange = (source) => {
    setBgSource(source);
    if (source === 'event') setBgImage(event?.image || '');
    else if (source === 'community') setBgImage(community?.image || community?.cover_image || '');
  };

  // ─── Multi-Format Canvas Export (9:16 Story, 4:5 Poster, 1:1 WhatsApp) ───
  const generateCanvas = async () => {
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      await document.fonts.ready.catch(() => {});
    }
    const canvas = document.createElement('canvas');
    const width = activeFormat.width;
    const height = activeFormat.height;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    // Solid base fallback
    ctx.fillStyle = '#1B1B1B';
    ctx.fillRect(0, 0, width, height);

    // Draw background cover
    if (bgImage) {
      await new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const scale = Math.max(width / img.width, height / img.height);
          const w = img.width * scale;
          const h = img.height * scale;
          ctx.drawImage(img, (width - w) / 2, (height - h) / 2, w, h);
          resolve();
        };
        img.onerror = () => resolve();
        img.src = bgImage;
      });
    }

    // Draw overlay gradient + layout-specific accent styling
    const accentRgb = parseHexRgb(accent);
    const bodyIsDark = isDarkHex(bodyColor);

    ctx.save();
    ctx.globalAlpha = overlayOpacity;
    if (template === 'bold') {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, `rgba(${accentRgb.r},${accentRgb.g},${accentRgb.b},0.88)`);
      grad.addColorStop(0.52, 'rgba(12,12,14,0.62)');
      grad.addColorStop(1, 'rgba(0,0,0,0.93)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    } else if (template === 'minimal') {
      const deepR = Math.round(accentRgb.r * 0.12 + 16);
      const deepG = Math.round(accentRgb.g * 0.12 + 16);
      const deepB = Math.round(accentRgb.b * 0.12 + 18);
      const baseGrad = ctx.createLinearGradient(0, 0, 0, height);
      baseGrad.addColorStop(0, `rgba(${deepR},${deepG},${deepB},0.94)`);
      baseGrad.addColorStop(1, 'rgba(18,18,20,0.98)');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, width, height);

      const glow = ctx.createRadialGradient(width * 0.92, height * 0.1, 10, width * 0.92, height * 0.1, width * 0.72);
      glow.addColorStop(0, `rgba(${accentRgb.r},${accentRgb.g},${accentRgb.b},0.34)`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
    } else {
      const midR = Math.round(accentRgb.r * 0.24);
      const midG = Math.round(accentRgb.g * 0.24);
      const midB = Math.round(accentRgb.b * 0.24);
      const botR = Math.round(accentRgb.r * 0.32);
      const botG = Math.round(accentRgb.g * 0.32);
      const botB = Math.round(accentRgb.b * 0.32);
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, 'rgba(0,0,0,0.14)');
      grad.addColorStop(0.46, `rgba(${midR},${midG},${midB},0.46)`);
      grad.addColorStop(1, `rgba(${botR},${botG},${botB},0.94)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();

    // Crisp top accent bar for Minimal & Photo layouts
    if (template === 'minimal' || template === 'photo') {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, width, template === 'minimal' ? 14 : 10);
    }

    const marginX = 88;
    const maxW = width - marginX * 2; // 904px safe inner width

    // Top Community Subtitle Badge
    ctx.font = `700 28px "${font}", sans-serif`;
    ctx.fillStyle = template === 'minimal' ? accent : hexToRgba(bodyColor, 0.88);
    ctx.textAlign = 'left';
    const safeSub = truncateCanvasText(ctx, String(subtitleText || '').toUpperCase(), maxW);
    if (template === 'minimal') {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(marginX, 92, 10, 32, 5);
      ctx.fill();
      ctx.fillStyle = hexToRgba(bodyColor, 0.9);
      ctx.fillText(safeSub, marginX + 24, 118);
    } else {
      ctx.fillText(safeSub, marginX, 118);
    }

    // Measure Title, Info Pills & Description first so the full stack fits cleanly inside [topSafeY, footerSafeY]
    const topSafeY = 178;
    const qrBoxSize = qrCodeDataUrl ? 156 : 0;
    const footerSafeY = qrCodeDataUrl ? height - 238 : height - 150;
    const availableH = Math.max(320, footerSafeY - topSafeY);

    const startTitleSize = Math.round(
      Math.min(tmpl.baseCanvasSize, activeFormat.maxTitleCanvasPx || tmpl.baseCanvasSize) * titleSizeMultiplier
    );
    const { fontSize: titleFontSize, lines: titleLines } = computeFittedTitle(ctx, {
      text: titleText,
      font,
      weight: tmpl.titleWeight,
      startSize: startTitleSize,
      minSize: 34,
      maxWidth: maxW,
      maxLines: activeFormat.maxTitleLines || 3,
    });
    const lineH = Math.round(titleFontSize * 1.14);
    const totalTitleH = titleLines.length * lineH;

    // Pre-measure pills layout
    ctx.font = `600 25px "${font}", sans-serif`;
    const pillHeight = 46;
    const pillPadX = 22;
    const dateText = truncateCanvasText(ctx, formatDate(event?.date), maxW - pillPadX * 2);
    const timeText = truncateCanvasText(ctx, event?.time || '', 240);
    const flyerLoc = truncateCanvasText(ctx, formatShareLocation(event?.location, 'Local Venue'), maxW - pillPadX * 2);

    const dateW = dateText ? Math.min(maxW, ctx.measureText(dateText).width + pillPadX * 2) : 0;
    const timeW = timeText ? Math.min(maxW, ctx.measureText(timeText).width + pillPadX * 2) : 0;
    const timeOnSameRow = Boolean(dateText && timeText && dateW + 14 + timeW <= maxW);
    let pillRows = 0;
    if (dateText) pillRows += 1;
    if (timeText && !timeOnSameRow) pillRows += 1;
    if (flyerLoc) pillRows += 1;
    const pillsBlockH = pillRows > 0 ? pillRows * pillHeight + Math.max(0, pillRows - 1) * 12 : 0;

    // Pre-measure description lines that fit in remaining vertical budget
    const gapTitleToPills = 28;
    const gapPillsToDesc = 24;
    const descLineH = 36;
    const usedBeforeDesc = totalTitleH + (pillsBlockH > 0 ? gapTitleToPills + pillsBlockH : 0);
    const remainingForDesc = availableH - usedBeforeDesc - gapPillsToDesc;
    let descLines = [];
    if (bodyText && remainingForDesc >= descLineH) {
      ctx.font = `400 25px "${font}", sans-serif`;
      const maxDescLines = Math.min(
        activeFormat.maxDescLines || 4,
        Math.max(1, Math.floor(remainingForDesc / descLineH))
      );
      descLines = wrapCanvasLines(ctx, bodyText.replace(/[*#_`]/g, ''), maxW, maxDescLines);
    }
    const descBlockH = descLines.length > 0 ? gapPillsToDesc + descLines.length * descLineH : 0;
    const totalBlockH = usedBeforeDesc + descBlockH;

    let blockTopY = topSafeY;
    if (template === 'photo') {
      blockTopY = Math.max(topSafeY, footerSafeY - totalBlockH - 18);
    } else {
      blockTopY = Math.max(topSafeY, topSafeY + Math.round((availableH - totalBlockH) / 2));
    }

    // Draw Title
    ctx.font = `${tmpl.titleWeight} ${titleFontSize}px "${font}", sans-serif`;
    ctx.fillStyle = titleColor;
    ctx.textAlign = 'left';
    let cursorY = blockTopY + Math.round(titleFontSize * 0.88);
    for (const ln of titleLines) {
      ctx.fillText(ln, marginX, cursorY);
      cursorY += lineH;
    }

    // Draw Info Pills (guaranteed inside maxW)
    cursorY = blockTopY + totalTitleH + gapTitleToPills;
    ctx.font = `600 25px "${font}", sans-serif`;

    const drawPill = (text, x, y) => {
      const textW = ctx.measureText(text).width;
      const boxW = Math.min(maxW, textW + pillPadX * 2);
      ctx.fillStyle = tmpl.infoBg(accent, bodyIsDark);
      ctx.strokeStyle = tmpl.infoBorder(accent, bodyIsDark);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, boxW, pillHeight, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = bodyColor;
      ctx.fillText(text, x + pillPadX, y + 31);
      return boxW;
    };

    if (dateText) {
      const drawnDateW = drawPill(dateText, marginX, cursorY);
      if (timeText) {
        if (timeOnSameRow) {
          drawPill(timeText, marginX + drawnDateW + 14, cursorY);
          cursorY += pillHeight + 12;
        } else {
          cursorY += pillHeight + 12;
          drawPill(timeText, marginX, cursorY);
          cursorY += pillHeight + 12;
        }
      } else {
        cursorY += pillHeight + 12;
      }
    } else if (timeText) {
      drawPill(timeText, marginX, cursorY);
      cursorY += pillHeight + 12;
    }

    if (flyerLoc) {
      drawPill(flyerLoc, marginX, cursorY);
      cursorY += pillHeight + 12;
    }

    // Draw Description
    if (descLines.length > 0) {
      ctx.font = `400 25px "${font}", sans-serif`;
      ctx.fillStyle = hexToRgba(bodyColor, tmpl.bodyOpacity);
      let descY = cursorY + gapPillsToDesc + 14;
      for (const dLine of descLines) {
        if (descY > footerSafeY) break;
        ctx.fillText(dLine, marginX, descY);
        descY += descLineH;
      }
    }

    // Crisp scannable QR Code badge in bottom-left + Watermark in bottom-right
    if (qrCodeDataUrl) {
      await new Promise((resolve) => {
        const qrImg = new Image();
        qrImg.onload = () => {
          const boxY = height - qrBoxSize - 56;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.roundRect(marginX, boxY, qrBoxSize, qrBoxSize, 14);
          ctx.fill();
          ctx.drawImage(qrImg, marginX + 6, boxY + 6, qrBoxSize - 12, qrBoxSize - 12);
          ctx.font = `700 22px "${font}", sans-serif`;
          ctx.fillStyle = hexToRgba(bodyColor, 0.9);
          ctx.textAlign = 'left';
          ctx.fillText('Scan to RSVP', marginX + qrBoxSize + 20, boxY + qrBoxSize - 42);
          ctx.font = `500 18px "${font}", sans-serif`;
          ctx.fillStyle = hexToRgba(bodyColor, 0.58);
          ctx.fillText('morecommunity.app', marginX + qrBoxSize + 20, boxY + qrBoxSize - 14);
          resolve();
        };
        qrImg.onerror = () => resolve();
        qrImg.src = qrCodeDataUrl;
      });
    } else {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(marginX, height - 110, 64, 4, 2);
      ctx.fill();
    }

    ctx.font = `700 28px "${font}", sans-serif`;
    ctx.fillStyle = hexToRgba(bodyColor, 0.48);
    ctx.textAlign = 'right';
    ctx.fillText('More Community', width - marginX, height - 66);

    return canvas;
  };

  const exportAsPng = useCallback(async () => {
    setExportStatus('png');
    try {
      const canvas = await generateCanvas();
      canvas.toBlob((blob) => {
        if (!blob) {
          setExportStatus(null);
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${String(titleText || 'event').replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}-${formatId}.png`;
        a.click();
        URL.revokeObjectURL(url);
        setExportStatus(null);
      }, 'image/png');
    } catch (err) {
      console.error('PNG export failed:', err);
      setExportStatus(null);
    }
  }, [titleText, subtitleText, bodyText, accent, font, bgImage, template, formatId, activeFormat, event, tmpl, titleSizeMultiplier, titleColor, bodyColor, overlayOpacity, qrCodeDataUrl]);

  const shareNativeImage = useCallback(async () => {
    setExportStatus('share');
    try {
      const canvas = await generateCanvas();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) {
        setExportStatus(null);
        return;
      }
      const filename = `${String(titleText || 'event').replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}-${formatId}.png`;
      const file = new File([blob], filename, { type: 'image/png' });
      const eventUrl = typeof window !== 'undefined' ? getEventUrl(event, { origin: window.location.origin }) : '';
      if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: titleText || 'Community Event',
          text: `${titleText} — RSVP here: ${eventUrl}`,
        });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        console.error('Native share failed:', err);
      }
    } finally {
      setExportStatus(null);
    }
  }, [titleText, subtitleText, bodyText, accent, font, bgImage, template, formatId, activeFormat, event, tmpl, titleSizeMultiplier, titleColor, bodyColor, overlayOpacity, qrCodeDataUrl]);

  const exportAsPdf = useCallback(async () => {
    setExportStatus('pdf');
    try {
      const canvas = await generateCanvas();
      const imgData = canvas.toDataURL('image/jpeg', 0.96);
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'px',
        format: [activeFormat.width, activeFormat.height],
      });
      pdf.addImage(imgData, 'JPEG', 0, 0, activeFormat.width, activeFormat.height);
      pdf.save(`${String(titleText || 'event').replace(/[^a-zA-Z0-9]/g, '-').toLowerCase()}-${formatId}.pdf`);
      setExportStatus(null);
    } catch (err) {
      console.error('PDF export failed:', err);
      setExportStatus(null);
    }
  }, [titleText, subtitleText, bodyText, accent, font, bgImage, template, formatId, activeFormat, event, tmpl, titleSizeMultiplier, titleColor, bodyColor, overlayOpacity, qrCodeDataUrl]);

  const copyToClipboard = useCallback(async () => {
    setExportStatus('copy');
    try {
      const canvas = await generateCanvas();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (blob) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      }
      setTimeout(() => setExportStatus(null), 2000);
    } catch (err) {
      console.error('Copy failed:', err);
      setExportStatus(null);
    }
  }, [titleText, subtitleText, bodyText, accent, font, bgImage, template, formatId, activeFormat, event, tmpl, titleSizeMultiplier, titleColor, bodyColor, overlayOpacity, qrCodeDataUrl]);

  const previewTitlePx = Math.max(12, Math.round(fittedTitle.fontSize * previewScale));
  const previewPadPx = Math.max(16, Math.round(88 * previewScale));
  const previewPillPx = Math.max(9.5, +(25 * previewScale).toFixed(1));
  const previewBodyPx = Math.max(9.5, +(25 * previewScale).toFixed(1));
  const previewQrPx = Math.max(36, Math.round(144 * previewScale));
  const previewBodyIsDark = isDarkHex(bodyColor);
  const previewPillBg = tmpl.infoBg(accent, previewBodyIsDark);
  const previewPillBorder = tmpl.infoBorder(accent, previewBodyIsDark);

  const PanelButton = ({ id, icon: Icon, label }) => (
    <button
      type="button"
      onClick={() => setActivePanel(activePanel === id ? null : id)}
      className="interactive-press"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        padding: '9px 10px',
        background: activePanel === id ? 'rgba(235, 87, 56, 0.14)' : 'var(--surface-elevated)',
        border: activePanel === id ? '1px solid rgba(235, 87, 56, 0.45)' : '1px solid var(--hairline-border)',
        borderRadius: '10px',
        color: activePanel === id ? 'var(--brand-accent)' : 'var(--ink-secondary)',
        cursor: 'pointer',
        fontSize: '0.78rem',
        fontWeight: 700,
        flex: 1,
        justifyContent: 'center',
        minWidth: 0,
        whiteSpace: 'nowrap',
      }}
    >
      <Icon size={13} /> <span>{label}</span>
    </button>
  );

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100050,
        background: 'rgba(10, 12, 18, 0.84)',
        backdropFilter: 'blur(12px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0',
      }}
    >
      <style
        dangerouslySetInnerHTML={{
          __html: `
            .flyer-studio-shell {
              width: 100%;
              height: 100dvh;
              background: var(--surface-card);
              color: var(--ink-primary);
              display: flex;
              flex-direction: column;
              overflow: hidden;
            }
            .flyer-studio-body {
              flex: 1;
              min-height: 0;
              overflow-y: auto;
              display: flex;
              flex-direction: column;
              gap: 16px;
              padding: 16px 16px max(24px, env(safe-area-inset-bottom));
            }
            .flyer-preview-col {
              display: flex;
              justify-content: center;
              align-items: flex-start;
              flex-shrink: 0;
            }
            .flyer-controls-col {
              display: flex;
              flex-direction: column;
              gap: 14px;
              min-width: 0;
            }
            @media (min-width: 860px) {
              .flyer-studio-shell {
                max-width: 960px;
                height: min(90dvh, 820px);
                border-radius: 22px;
                border: 1px solid var(--hairline-border-strong);
                box-shadow: 0 28px 80px rgba(0, 0, 0, 0.55);
              }
              .flyer-studio-body {
                display: grid;
                grid-template-columns: minmax(300px, 390px) minmax(0, 1fr);
                gap: 24px;
                padding: 22px 24px;
                overflow: hidden;
              }
              .flyer-preview-col {
                align-items: center;
                height: 100%;
                overflow-y: auto;
              }
              .flyer-controls-col {
                height: 100%;
                overflow-y: auto;
                padding-right: 4px;
              }
            }
          `,
        }}
      />

      <div className="flyer-studio-shell" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 'max(14px, env(safe-area-inset-top)) 18px 14px',
            borderBottom: '1px solid var(--hairline-border)',
            background: 'var(--surface-elevated)',
            flexShrink: 0,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <h2 style={{ margin: 0, fontSize: '1.06rem', fontFamily: 'var(--font-heading)', fontWeight: 800, color: 'var(--ink-primary)' }}>
              Story &amp; Event Flyer Studio
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: '0.74rem', color: 'var(--ink-secondary)' }}>
              Zero-cost 9:16 Stories, 1:1 WhatsApp cards &amp; 4:5 posters with scannable QR code
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Flyer Creator"
            className="interactive-press"
            style={{
              background: 'var(--surface-card)',
              border: '1px solid var(--hairline-border)',
              color: 'var(--ink-primary)',
              cursor: 'pointer',
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <X size={17} />
          </button>
        </div>

        {/* Body (Stacked on Mobile, 2-Column on Desktop) */}
        <div className="flyer-studio-body">
          {/* Flyer Preview */}
          <div className="flyer-preview-col" style={{ flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
            {/* Format Switcher Pills */}
            <div style={{ display: 'flex', gap: '6px', width: '100%', maxWidth: '340px', justifyContent: 'center' }}>
              {Object.values(FLYER_FORMATS).map((fmt) => {
                const isActive = formatId === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setFormatId(fmt.id)}
                    className="interactive-press"
                    style={{
                      flex: 1,
                      padding: '7px 8px',
                      borderRadius: '10px',
                      border: isActive ? '1px solid rgba(235, 87, 56, 0.5)' : '1px solid var(--hairline-border)',
                      background: isActive ? 'rgba(235, 87, 56, 0.14)' : 'var(--surface-elevated)',
                      color: isActive ? 'var(--brand-accent)' : 'var(--ink-secondary)',
                      fontSize: '0.73rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {fmt.label}
                  </button>
                );
              })}
            </div>
            <div
              id="flyer-preview"
              ref={flyerRef}
              style={{
                width: '100%',
                maxWidth: `${activeFormat.maxPreviewPx}px`,
                aspectRatio: `${activeFormat.width} / ${activeFormat.height}`,
                borderRadius: '16px',
                overflow: 'hidden',
                position: 'relative',
                background: '#1B1B1B',
                boxShadow: `0 18px 48px rgba(0,0,0,0.35), 0 0 0 1px rgba(255,255,255,0.1)`,
              }}
            >
              {/* Background */}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: bgImage ? `url(${bgImage})` : `linear-gradient(135deg, ${accent}40 0%, #1B1B1B 100%)`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              />

              {/* Overlay */}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: tmpl.overlay(accent),
                  opacity: overlayOpacity,
                  transition: 'opacity 0.15s ease',
                }}
              />

              {/* Top Accent Bar for Minimal & Photo */}
              {(template === 'minimal' || template === 'photo') && (
                <div
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: template === 'minimal' ? '4px' : '3px',
                    background: accent,
                    zIndex: 2,
                  }}
                />
              )}

              {/* Content inside strict flex column scaled 1:1 with canvas export so NOTHING ever overlaps or spills */}
              <div
                style={{
                  position: 'relative',
                  zIndex: 1,
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  padding: `${previewPadPx}px`,
                  boxSizing: 'border-box',
                  overflow: 'hidden',
                }}
              >
                {/* Top Community Badge */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0, maxWidth: '100%', flexShrink: 0 }}>
                  {template === 'minimal' && (
                    <span
                      style={{
                        width: '3px',
                        height: '14px',
                        borderRadius: '99px',
                        background: accent,
                        flexShrink: 0,
                      }}
                    />
                  )}
                  {(community?.image || community?.cover_image) && (
                    <img
                      src={community.image || community.cover_image}
                      alt=""
                      style={{
                        width: '22px',
                        height: '22px',
                        borderRadius: '6px',
                        objectFit: 'cover',
                        border: `1px solid ${hexToRgba(accent, 0.55)}`,
                        flexShrink: 0,
                      }}
                    />
                  )}
                  <span
                    style={{
                      fontFamily: `"${font}", sans-serif`,
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      color: hexToRgba(bodyColor, 0.9),
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {subtitleText}
                  </span>
                </div>

                {/* Middle/Lower Main Block */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: template === 'photo' ? 'flex-end' : 'center',
                    flex: 1,
                    minHeight: 0,
                    padding: '8px 0',
                    overflow: 'hidden',
                  }}
                >
                  {/* Title */}
                  <h1
                    style={{
                      fontFamily: `"${font}", sans-serif`,
                      fontSize: `${previewTitlePx}px`,
                      fontWeight: tmpl.titleWeight,
                      color: titleColor,
                      margin: '0 0 9px 0',
                      lineHeight: 1.14,
                      wordBreak: 'break-word',
                      overflowWrap: 'anywhere',
                      display: '-webkit-box',
                      WebkitLineClamp: activeFormat.maxTitleLines || 3,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                      textShadow: template === 'photo' ? '0 2px 14px rgba(0,0,0,0.55)' : 'none',
                    }}
                  >
                    {titleText}
                  </h1>

                  {/* Info Pills */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginBottom: '8px', maxWidth: '100%' }}>
                    <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', maxWidth: '100%' }}>
                      {event?.date && (
                        <div
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            background: previewPillBg,
                            border: `1px solid ${previewPillBorder}`,
                            backdropFilter: 'blur(8px)',
                            padding: '4px 8px',
                            borderRadius: '7px',
                            fontFamily: `"${font}", sans-serif`,
                            fontSize: `${previewPillPx}px`,
                            fontWeight: 600,
                            color: bodyColor,
                            maxWidth: '100%',
                          }}
                        >
                          <Calendar size={10} style={{ color: template === 'bold' ? bodyColor : accent, opacity: 0.9, flexShrink: 0 }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {formatDate(event.date)}
                          </span>
                        </div>
                      )}
                      {event?.time && (
                        <div
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            background: previewPillBg,
                            border: `1px solid ${previewPillBorder}`,
                            backdropFilter: 'blur(8px)',
                            padding: '4px 8px',
                            borderRadius: '7px',
                            fontFamily: `"${font}", sans-serif`,
                            fontSize: `${previewPillPx}px`,
                            fontWeight: 600,
                            color: bodyColor,
                          }}
                        >
                          <Clock size={10} style={{ color: template === 'bold' ? bodyColor : accent, opacity: 0.9, flexShrink: 0 }} />
                          <span>{event.time}</span>
                        </div>
                      )}
                    </div>
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        background: previewPillBg,
                        border: `1px solid ${previewPillBorder}`,
                        backdropFilter: 'blur(8px)',
                        padding: '4px 8px',
                        borderRadius: '7px',
                        fontFamily: `"${font}", sans-serif`,
                        fontSize: `${previewPillPx}px`,
                        fontWeight: 600,
                        color: bodyColor,
                        maxWidth: '100%',
                        alignSelf: 'flex-start',
                      }}
                    >
                      <MapPin size={10} style={{ color: template === 'bold' ? bodyColor : accent, opacity: 0.9, flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {formatShareLocation(event?.location, 'Local Venue')}
                      </span>
                    </div>
                  </div>

                  {/* Clamped Description */}
                  {bodyText && (
                    <p
                      style={{
                        fontFamily: `"${font}", sans-serif`,
                        fontSize: `${previewBodyPx}px`,
                        color: hexToRgba(bodyColor, tmpl.bodyOpacity),
                        lineHeight: 1.42,
                        margin: 0,
                        display: '-webkit-box',
                        WebkitLineClamp: activeFormat.maxDescLines || 3,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        wordBreak: 'break-word',
                      }}
                    >
                      {bodyText.replace(/[*#_`]/g, '')}
                    </p>
                  )}
                </div>

                {/* Bottom Footer (Scannable QR + Watermark) */}
                <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '8px', flexShrink: 0, paddingTop: '6px' }}>
                  {qrCodeDataUrl ? (
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', minWidth: 0 }}>
                      <div style={{ background: '#ffffff', padding: '3px', borderRadius: '6px', lineHeight: 0, flexShrink: 0 }}>
                        <img src={qrCodeDataUrl} alt="Event QR" style={{ width: `${previewQrPx}px`, height: `${previewQrPx}px`, display: 'block' }} />
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', paddingBottom: '2px', minWidth: 0 }}>
                        <span style={{ fontFamily: `"${font}", sans-serif`, fontSize: '0.56rem', fontWeight: 700, color: hexToRgba(bodyColor, 0.9), whiteSpace: 'nowrap' }}>
                          Scan to RSVP
                        </span>
                        <span style={{ fontFamily: `"${font}", sans-serif`, fontSize: '0.48rem', fontWeight: 500, color: hexToRgba(bodyColor, 0.58), whiteSpace: 'nowrap' }}>
                          morecommunity.app
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div style={{ width: '40px', height: '3px', borderRadius: '99px', background: accent }} />
                  )}
                  <div
                    style={{
                      fontFamily: `"${font}", sans-serif`,
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      color: hexToRgba(bodyColor, 0.5),
                      letterSpacing: '0.02em',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                    }}
                  >
                    More Community
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Controls Column */}
          <div className="flyer-controls-col">
            {/* Panel Tabs */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '6px' }}>
              <PanelButton id="template" icon={Layout} label="Layout" />
              <PanelButton id="font" icon={Type} label="Font" />
              <PanelButton id="colour" icon={Palette} label="Colour" />
              <PanelButton id="image" icon={ImageIcon} label="Image" />
            </div>

            {/* Template Panel */}
            {activePanel === 'template' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
                {Object.entries(TEMPLATES).map(([key, t]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTemplate(key)}
                    className="interactive-press"
                    style={{
                      padding: '11px 8px',
                      borderRadius: '12px',
                      background: template === key ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                      border: template === key ? '1.5px solid var(--brand-accent)' : '1px solid var(--hairline-border)',
                      color: template === key ? 'var(--brand-accent)' : 'var(--ink-secondary)',
                      cursor: 'pointer',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: '0.82rem', marginBottom: '2px', color: template === key ? 'var(--brand-accent)' : 'var(--ink-primary)' }}>{t.name}</div>
                    <div style={{ fontSize: '0.64rem', color: 'var(--ink-muted)', lineHeight: 1.25 }}>{t.description}</div>
                  </button>
                ))}
              </div>
            )}

            {/* Font Panel */}
            {activePanel === 'font' && (
              <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <button
                  type="button"
                  onClick={() => setShowFontDropdown(!showFontDropdown)}
                  className="interactive-press"
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    cursor: 'pointer',
                    fontSize: '0.88rem',
                    fontWeight: 600,
                    fontFamily: `"${font}", sans-serif`,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  {font}
                  <ChevronDown size={16} style={{ transform: showFontDropdown ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
                </button>
                {showFontDropdown && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '46px',
                      left: 0,
                      right: 0,
                      zIndex: 100,
                      maxHeight: '220px',
                      overflowY: 'auto',
                      background: 'var(--surface-card)',
                      border: '1px solid var(--hairline-border-strong)',
                      borderRadius: '12px',
                      boxShadow: '0 12px 36px rgba(0,0,0,0.4)',
                    }}
                  >
                    {FONT_OPTIONS.map((f) => (
                      <button
                        key={f.name}
                        type="button"
                        onMouseEnter={() => loadFont(f.name)}
                        onClick={() => {
                          setFont(f.name);
                          setShowFontDropdown(false);
                        }}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          width: '100%',
                          padding: '9px 14px',
                          border: 'none',
                          background: font === f.name ? 'var(--brand-accent-soft)' : 'transparent',
                          color: font === f.name ? 'var(--brand-accent)' : 'var(--ink-primary)',
                          cursor: 'pointer',
                          fontSize: '0.84rem',
                          fontWeight: 600,
                          fontFamily: `"${f.name}", sans-serif`,
                        }}
                      >
                        <span>{f.name}</span>
                        <span style={{ fontSize: '0.62rem', color: 'var(--ink-muted)', textTransform: 'uppercase' }}>{f.category}</span>
                      </button>
                    ))}
                  </div>
                )}

                <div>
                  <label style={{ fontSize: '0.74rem', color: 'var(--ink-secondary)', fontWeight: 700, display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <span>Title Font Size</span>
                    <span>{Math.round(titleSizeMultiplier * 100)}%</span>
                  </label>
                  <input
                    type="range"
                    min="0.6"
                    max="1.35"
                    step="0.05"
                    value={titleSizeMultiplier}
                    onChange={(e) => setTitleSizeMultiplier(parseFloat(e.target.value))}
                    style={{ width: '100%', accentColor: 'var(--brand-accent)', cursor: 'pointer' }}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--surface-elevated)', padding: '6px 9px', borderRadius: '9px', border: '1px solid var(--hairline-border)' }}>
                    <label style={{ fontSize: '0.72rem', color: 'var(--ink-secondary)', fontWeight: 700 }}>Title</label>
                    <input
                      type="color"
                      value={titleColor}
                      onChange={(e) => setTitleColor(e.target.value)}
                      title="Title text colour"
                      style={{ width: '26px', height: '26px', padding: 0, border: 'none', borderRadius: '6px', cursor: 'pointer', background: 'transparent' }}
                    />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--surface-elevated)', padding: '6px 9px', borderRadius: '9px', border: '1px solid var(--hairline-border)' }}>
                    <label style={{ fontSize: '0.72rem', color: 'var(--ink-secondary)', fontWeight: 700 }}>Body &amp; Details</label>
                    <input
                      type="color"
                      value={bodyColor}
                      onChange={(e) => setBodyColor(e.target.value)}
                      title="Group, pills & description colour"
                      style={{ width: '26px', height: '26px', padding: 0, border: 'none', borderRadius: '6px', cursor: 'pointer', background: 'transparent' }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Colour Panel */}
            {activePanel === 'colour' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div>
                  <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                    Theme &amp; Accent Colour
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {COLOUR_PRESETS.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => {
                          setAccent(c.value);
                          setCustomColour(c.value);
                        }}
                        className="interactive-press"
                        title={c.name}
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '9px',
                          background: c.value,
                          border: accent === c.value ? '2px solid var(--ink-primary)' : '1px solid var(--hairline-border-strong)',
                          cursor: 'pointer',
                        }}
                      />
                    ))}
                    <input
                      type="color"
                      value={customColour}
                      title="Custom accent colour"
                      onChange={(e) => {
                        setCustomColour(e.target.value);
                        setAccent(e.target.value);
                      }}
                      style={{ width: '32px', height: '32px', border: 'none', borderRadius: '9px', cursor: 'pointer', background: 'none' }}
                    />
                  </div>
                </div>

                {/* Title & Body Text Colours */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <div style={{ background: 'var(--surface-elevated)', padding: '8px 10px', borderRadius: '10px', border: '1px solid var(--hairline-border)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>Title Text</span>
                      <input
                        type="color"
                        value={titleColor}
                        onChange={(e) => setTitleColor(e.target.value)}
                        style={{ width: '24px', height: '24px', padding: 0, border: 'none', borderRadius: '6px', cursor: 'pointer', background: 'transparent' }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                      {['#ffffff', '#F4EFE6', '#FDE68A', accent, '#18181B'].map((sw, i) => (
                        <button
                          key={`tc-${i}-${sw}`}
                          type="button"
                          onClick={() => setTitleColor(sw)}
                          title={`Set title colour ${sw}`}
                          style={{
                            width: '18px',
                            height: '18px',
                            borderRadius: '5px',
                            background: sw,
                            border: titleColor.toLowerCase() === sw.toLowerCase() ? '2px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        />
                      ))}
                    </div>
                  </div>

                  <div style={{ background: 'var(--surface-elevated)', padding: '8px 10px', borderRadius: '10px', border: '1px solid var(--hairline-border)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>Body &amp; Details</span>
                      <input
                        type="color"
                        value={bodyColor}
                        onChange={(e) => setBodyColor(e.target.value)}
                        style={{ width: '24px', height: '24px', padding: 0, border: 'none', borderRadius: '6px', cursor: 'pointer', background: 'transparent' }}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                      {['#ffffff', '#F4EFE6', '#FDE68A', accent, '#18181B'].map((sw, i) => (
                        <button
                          key={`bc-${i}-${sw}`}
                          type="button"
                          onClick={() => setBodyColor(sw)}
                          title={`Set body & details colour ${sw}`}
                          style={{
                            width: '18px',
                            height: '18px',
                            borderRadius: '5px',
                            background: sw,
                            border: bodyColor.toLowerCase() === sw.toLowerCase() ? '2px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                            cursor: 'pointer',
                            padding: 0,
                          }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div style={{ background: 'var(--surface-elevated)', padding: '10px 12px', borderRadius: '11px', border: '1px solid var(--hairline-border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', fontWeight: 700 }}>Overlay Strength</label>
                    <span style={{ fontSize: '0.73rem', color: 'var(--brand-accent)', fontWeight: 800, fontFamily: 'monospace' }}>
                      {Math.round(overlayOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="1"
                    step="0.05"
                    value={overlayOpacity}
                    onChange={(e) => setOverlayOpacity(parseFloat(e.target.value))}
                    style={{ width: '100%', accentColor: 'var(--brand-accent)', cursor: 'pointer' }}
                  />
                </div>
              </div>
            )}

            {/* Image Panel */}
            {activePanel === 'image' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {[
                    { key: 'event', label: 'Event Cover', available: !!event?.image },
                    { key: 'community', label: 'Group Cover', available: !!(community?.image || community?.cover_image) },
                    { key: 'custom', label: 'Upload', available: true },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => (opt.key === 'custom' ? fileInputRef.current?.click() : handleBgSourceChange(opt.key))}
                      disabled={!opt.available && opt.key !== 'custom'}
                      className="interactive-press"
                      style={{
                        flex: 1,
                        padding: '9px 8px',
                        borderRadius: '10px',
                        background: bgSource === opt.key ? 'var(--brand-accent-soft)' : 'var(--surface-elevated)',
                        border: bgSource === opt.key ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border)',
                        color: bgSource === opt.key ? 'var(--brand-accent)' : opt.available ? 'var(--ink-primary)' : 'var(--ink-muted)',
                        cursor: opt.available || opt.key === 'custom' ? 'pointer' : 'not-allowed',
                        opacity: !opt.available && opt.key !== 'custom' ? 0.5 : 1,
                        fontSize: '0.75rem',
                        fontWeight: 700,
                      }}
                    >
                      {isUploading && opt.key === 'custom' ? 'Uploading...' : opt.label}
                    </button>
                  ))}
                </div>
                <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImageUpload} />
              </div>
            )}

            {/* Text Editing */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 800, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>
                  Title
                </label>
                <input
                  value={titleText}
                  onChange={(e) => setTitleText(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '9px 12px',
                    borderRadius: '10px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    fontFamily: 'inherit',
                  }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 800, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>
                  Group Name
                </label>
                <input
                  value={subtitleText}
                  onChange={(e) => setSubtitleText(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '9px 12px',
                    borderRadius: '10px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.84rem',
                    fontFamily: 'inherit',
                  }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 800, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>
                  Short Description
                </label>
                <textarea
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  rows={4}
                  placeholder="Write a crisp hook, meeting instructions, or what to bring..."
                  style={{
                    width: '100%',
                    minHeight: '108px',
                    boxSizing: 'border-box',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    fontSize: '0.85rem',
                    lineHeight: 1.5,
                    resize: 'vertical',
                    fontFamily: 'inherit',
                  }}
                />
              </div>
            </div>

            {/* Export & Share Buttons */}
            <div style={{ display: 'flex', gap: '8px', paddingTop: '4px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={shareNativeImage}
                disabled={!!exportStatus}
                className="btn btn-primary interactive-press"
                style={{
                  flex: '1 1 150px',
                  padding: '12px',
                  borderRadius: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '7px',
                  fontSize: '0.84rem',
                  fontWeight: 800,
                  color: '#FFFFFF',
                  opacity: exportStatus ? 0.7 : 1,
                }}
              >
                <Share2 size={15} /> {exportStatus === 'share' ? 'Preparing...' : 'Share Story / WhatsApp'}
              </button>
              <button
                type="button"
                onClick={exportAsPng}
                disabled={!!exportStatus}
                className="btn btn-outline interactive-press"
                style={{
                  padding: '12px 14px',
                  borderRadius: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  opacity: exportStatus ? 0.7 : 1,
                }}
              >
                <Download size={15} /> {exportStatus === 'png' ? '...' : 'PNG'}
              </button>
              <button
                type="button"
                onClick={exportAsPdf}
                disabled={!!exportStatus}
                className="btn btn-outline interactive-press"
                style={{
                  padding: '12px 14px',
                  borderRadius: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  opacity: exportStatus ? 0.7 : 1,
                }}
              >
                <Printer size={15} /> PDF
              </button>
              <button
                type="button"
                onClick={copyToClipboard}
                disabled={!!exportStatus}
                aria-label="Copy flyer image"
                className="btn btn-outline interactive-press"
                style={{
                  padding: '12px 14px',
                  borderRadius: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: exportStatus === 'copy' ? 'var(--brand-accent)' : undefined,
                  opacity: exportStatus && exportStatus !== 'copy' ? 0.7 : 1,
                }}
              >
                {exportStatus === 'copy' ? <Check size={15} /> : <Copy size={15} />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
