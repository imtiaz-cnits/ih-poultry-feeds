export interface PdfExportOptions {
  filename?: string;
  reportTitle?: string;
  /** Skip triggering automatic browser download (useful when only generating File/Blob) */
  skipDownload?: boolean;
}

export interface GeneratedPdfResult {
  blob: Blob;
  file: File;
  filename: string;
  download: () => void;
}

const BANGLA_DIGIT_MAP: Record<string, string> = {
  "০": "0",
  "১": "1",
  "২": "2",
  "৩": "3",
  "৪": "4",
  "৫": "5",
  "৬": "6",
  "৭": "7",
  "৮": "8",
  "৯": "9",
};

const BANGLA_SLUG_REPLACEMENTS: Array<[RegExp, string]> = [
  [/ক্যাশ\s*মেমো/g, "Cash-Memo"],
  [/ইনভয়েস|ইনভয়েস|মেমো/g, "Invoice"],
  [/পাবলিক\s*কাস্টমার|খুচরা\s*বিক্রয়|খুচরা\s*বিক্রয়/g, "Public-Sales"],
  [/ডেইলি\s*কালেকশন\s*খাতা|ডেইলি\s*কালেকশন/g, "Daily-Collection"],
  [/পারচেজ|ক্রয়|ক্রয়/g, "Purchase"],
  [/কাস্টমার\s*প্রোফাইল|কাস্টমার/g, "Customer-Statement"],
  [/সরবরাহকারী\s*প্রোফাইল|সরবরাহকারী/g, "Supplier-Statement"],
  [/নিজস্ব\s*গাড়ি|গাড়ি\s*ও\s*পরিবহন|গাড়ি|গাড়ির|ট্রিপ/g, "Vehicle-Report"],
  [/ড্রাইভার|লোডার|স্টাফ/g, "Staff-Bill"],
  [/বিনিময়|বিনিময়/g, "Exchange-Voucher"],
  [/রিটার্ন|ফেরত/g, "Return-Voucher"],
  [/চালান/g, "Delivery-Challan"],
  [/মেসার্স\s*ইমাম\s*হাসমী/g, "IH-Poultry-Feeds"],
  [/রিপোর্ট/g, "Report"],
  [/তালিকা/g, "List"],
  [/হিসাব/g, "Statement"],
];

/**
 * Produces a 100% ASCII-safe PDF filename so WhatsApp, Windows, Android & iOS
 * never corrupt Bangla UTF-8 characters into mojibake (e.g. `à¦•à§...pdf`).
 */
export function sanitizePdfFilename(raw: string): string {
  let str = String(raw || "IH-Poultry-Feeds-Document")
    .replace(/\.pdf$/i, "")
    .replace(/[০-৯]/g, (d) => BANGLA_DIGIT_MAP[d] || d);

  for (const [pattern, replacement] of BANGLA_SLUG_REPLACEMENTS) {
    str = str.replace(pattern, ` ${replacement} `);
  }

  // Strip all remaining non-ASCII / unsafe filename characters
  let ascii = str
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  // Deduplicate repeated brand tokens (e.g. IH-Poultry-Feeds-IH-...)
  ascii = ascii
    .replace(/IH-Poultry-Feeds-IH-Poultry-Feeds/gi, "IH-Poultry-Feeds")
    .replace(/Cash-Memo-IH-/gi, "IH-Cash-Memo-")
    .replace(/^IH-IH-/i, "IH-");

  if (!ascii || ascii.length < 3) {
    const today = new Date().toISOString().split("T")[0];
    ascii = `IH-Poultry-Feeds-Document-${today}`;
  } else if (!/^IH-/i.test(ascii)) {
    ascii = `IH-${ascii}`;
  }

  return `${ascii.slice(0, 80)}.pdf`;
}

/**
 * Automatically locates the exact print-layout DOM node on the current page or open print modal.
 * Priority matches our app's print stylesheets:
 *  1. Explicit selector/element passed by caller
 *  2. Active modal print portal (`.modal-print-portal`) when a voucher/memo/challan/staff modal is open
 *  3. Dedicated named print sheets (`#invoicePrintSheet`, `#purchasePrintSheet`, `#customerPrintStatement`, `#supplierPrintStatement`, `#dailyCollectionPrintSheet`, `#vehiclesPrintArea`)
 *  4. Dedicated `.print-only` report container
 *  5. Fallback to `<main>` printable area
 */
export function findBestPrintableElement(explicit?: HTMLElement | string | null): HTMLElement | null {
  if (typeof document === "undefined") return null;

  if (explicit) {
    if (typeof explicit === "string") {
      const found = document.querySelector<HTMLElement>(explicit);
      if (found) return found;
    } else {
      return explicit;
    }
  }

  // If a print modal portal is mounted, always prefer it (Challan, Thermal Cash Memo, Exchange Voucher, Return Voucher, Staff Bill, Purchase Voucher)
  const portals = Array.from(document.querySelectorAll<HTMLElement>(".modal-print-portal"));
  if (portals.length > 0) {
    const activePortal = portals[portals.length - 1];
    if (activePortal && activePortal.innerHTML.trim().length > 20) {
      return activePortal;
    }
  }

  const namedSelectors = [
    "#invoicePrintSheet",
    "#purchasePrintSheet",
    "#customerPrintStatement",
    "#supplierPrintStatement",
    "#dailyCollectionPrintSheet",
    "#vehiclesPrintArea",
    "[data-print-sheet='true']",
  ];
  for (const sel of namedSelectors) {
    const el = document.querySelector<HTMLElement>(sel);
    if (el) return el;
  }

  // Dedicated print-only full report template (preferred over small print-only headers)
  const printOnlyNodes = Array.from(document.querySelectorAll<HTMLElement>(".print-only"));
  if (printOnlyNodes.length > 0) {
    const withTable = printOnlyNodes.find((n) => n.querySelector("table"));
    if (withTable) return withTable;
    const substantial = printOnlyNodes.find((n) => (n.textContent || "").trim().length > 120);
    if (substantial) return substantial;
  }

  // Fallback to main workspace content
  return document.querySelector<HTMLElement>("main") || document.body;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    if (document.body.contains(a)) document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  }, 1500);
}

/**
 * Generates a print-exact multi-page A4 PDF (Blob + File) from any printable sheet/table DOM node
 * with full Bangla typography, Royal Grain Navy headers, and logo fidelity.
 */
export async function generatePrintPdf(
  elementOrSelector?: HTMLElement | string | null,
  options?: PdfExportOptions
): Promise<GeneratedPdfResult> {
  if (typeof window === "undefined") {
    throw new Error("PDF generation is only available in browser");
  }

  const [{ default: jsPDF }, html2canvasModule] = await Promise.all([
    import("jspdf"),
    import("html2canvas-pro"),
  ]);
  const html2canvas = (html2canvasModule as any).default || html2canvasModule;

  const filename = sanitizePdfFilename(options?.filename || options?.reportTitle || "ih-poultry-feeds-report");
  const targetEl = findBestPrintableElement(elementOrSelector);

  if (!targetEl) {
    throw new Error("প্রিন্ট করার মতো কোনো টেবিল বা মেমো পাওয়া যায়নি");
  }

  // Offscreen clean A4 light-mode clone matching @media print layout
  const container = document.createElement("div");
  container.style.position = "fixed";
  container.style.top = "0";
  container.style.left = "-12000px";
  container.style.width = "794px"; // A4 width at 96 DPI
  container.style.backgroundColor = "#ffffff";
  container.style.color = "#0f172a";
  container.style.zIndex = "-9999";
  container.style.padding = "14px";
  container.style.boxSizing = "border-box";
  container.classList.remove("dark");

  const clone = targetEl.cloneNode(true) as HTMLElement;
  clone.style.display = "block";
  clone.style.visibility = "visible";
  clone.style.opacity = "1";
  clone.style.position = "static";
  clone.style.width = "100%";
  clone.style.maxWidth = "100%";
  clone.style.minHeight = "auto";
  clone.style.backgroundColor = "#ffffff";
  clone.style.color = "#0f172a";
  clone.style.boxShadow = "none";
  clone.style.borderRadius = "0";
  clone.classList.remove("hidden", "dark", "modal-print-portal", "print-only");

  // Strip screen-only controls (no-print / print:hidden) from clone
  clone
    .querySelectorAll(".no-print, .print\\:hidden, [data-no-pdf='true']")
    .forEach((node) => node.remove());

  // Reveal all print-only headers, logos, tables, and signature blocks inside clone
  clone
    .querySelectorAll<HTMLElement>(".print-only, .print\\:block, .print\\:flex, .print\\:table")
    .forEach((el) => {
      el.classList.remove("hidden");
      if (el.classList.contains("print:flex")) {
        el.style.display = "flex";
      } else if (el.classList.contains("print:table")) {
        el.style.display = "table";
      } else {
        el.style.display = "block";
      }
      el.style.visibility = "visible";
    });

  // Expand overflow-x-auto containers so wide tables never clip horizontally in PDF
  clone.querySelectorAll<HTMLElement>(".overflow-x-auto, .overflow-hidden").forEach((el) => {
    el.style.overflow = "visible";
  });

  container.appendChild(clone);
  document.body.appendChild(container);

  try {
    // Wait for web fonts (Baloo Da 2 / Valley Sans) and all images (logo1.png) to load cleanly
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready.catch(() => {});
    }
    const imgs = Array.from(clone.querySelectorAll("img"));
    await Promise.all(
      imgs.map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete && img.naturalWidth > 0) return resolve();
            const timer = setTimeout(resolve, 2500);
            img.onload = () => {
              clearTimeout(timer);
              resolve();
            };
            img.onerror = () => {
              clearTimeout(timer);
              resolve();
            };
          })
      )
    );

    const canvas = await html2canvas(clone, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      logging: false,
      backgroundColor: "#ffffff",
      windowWidth: 794,
    });

    const imgWidth = 190; // 210mm A4 - 20mm margins
    const pageHeightMm = 297;
    const marginMm = 10;
    const printableHeightMm = pageHeightMm - marginMm * 2; // 277mm

    const imgHeight = (canvas.height * imgWidth) / canvas.width;
    const pdf = new jsPDF("p", "mm", "a4");

    if (imgHeight <= printableHeightMm) {
      const imgData = canvas.toDataURL("image/jpeg", 0.96);
      pdf.addImage(imgData, "JPEG", marginMm, marginMm, imgWidth, imgHeight);
    } else {
      const pageCanvasHeight = Math.floor((canvas.width * printableHeightMm) / imgWidth);
      let renderedHeight = 0;
      let pageIndex = 0;

      while (renderedHeight < canvas.height) {
        if (pageIndex > 0) pdf.addPage();
        const sourceY = renderedHeight;
        const sliceHeight = Math.min(pageCanvasHeight, canvas.height - sourceY);

        const pageCanvas = document.createElement("canvas");
        pageCanvas.width = canvas.width;
        pageCanvas.height = sliceHeight;

        const ctx = pageCanvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
          ctx.drawImage(
            canvas,
            0,
            sourceY,
            canvas.width,
            sliceHeight,
            0,
            0,
            canvas.width,
            sliceHeight
          );
          const pageSliceHeightMm = (sliceHeight * imgWidth) / canvas.width;
          const pageImgData = pageCanvas.toDataURL("image/jpeg", 0.96);
          pdf.addImage(pageImgData, "JPEG", marginMm, marginMm, imgWidth, pageSliceHeightMm);
        }

        renderedHeight += pageCanvasHeight;
        pageIndex++;
      }
    }

    const blob = pdf.output("blob");
    const file = new File([blob], filename, { type: "application/pdf" });
    const download = () => triggerBlobDownload(blob, filename);

    if (!options?.skipDownload) {
      download();
    }

    return { blob, file, filename, download };
  } finally {
    if (document.body.contains(container)) {
      document.body.removeChild(container);
    }
  }
}

/**
 * Backward-compatible helper used across report pages to download A4 PDF directly.
 */
export async function exportReportToPdf(
  elementOrSelector: HTMLElement | string,
  options?: PdfExportOptions
): Promise<void> {
  await generatePrintPdf(elementOrSelector, { ...options, skipDownload: false });
}
