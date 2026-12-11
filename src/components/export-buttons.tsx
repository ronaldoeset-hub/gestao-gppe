"use client";

import { Download, FileSpreadsheet, FileText } from "lucide-react";

type ExportButtonsProps = {
  filename: string;
  rows: Record<string, string | number | undefined>[];
  title?: string;
  subtitle?: string;
};

const money = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL"
});

function formatCell(header: string, value: string | number | undefined) {
  if (typeof value !== "number") return String(value ?? "");
  const h = header.toLowerCase();
  if (h.includes("saldo") || h.includes("total") || h.includes("valor"))
    return money.format(value);
  if (h.includes("%") || h.includes("execu"))
    return `${value.toLocaleString("pt-BR")}%`;
  return value.toLocaleString("pt-BR");
}

export function ExportButtons({ filename, rows, title, subtitle }: ExportButtonsProps) {
  async function exportExcel() {
    if (!rows.length) return;
    const headers = Object.keys(rows[0] ?? {});
    const escapeCell = (value: string | number | undefined) => {
      const text = String(value ?? "");
      return `"${text.replace(/"/g, '""')}"`;
    };
    const csv = [
      headers.map(escapeCell).join(";"),
      ...rows.map((row) => headers.map((header) => escapeCell(row[header])).join(";"))
    ].join("\r\n");
    const blob = new Blob([`﻿${csv}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${filename}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function exportPdf() {
    if (!rows.length) return;
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 12;
    const headers = Object.keys(rows[0] ?? {});
    const geradoEm = new Date().toLocaleString("pt-BR");
    const titulo = title ?? "Relatório GPPE";

    let brasao: string | null = null;
    try {
      const resp = await fetch("/brasao-aguas-lindas.png");
      const blob = await resp.blob();
      brasao = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch {
      brasao = null;
    }

    const header = () => {
      doc.setFillColor(11, 42, 74);
      doc.rect(0, 0, pageW, 30, "F");
      doc.setFillColor(245, 197, 24);
      doc.rect(0, 30, pageW, 1.6, "F");
      if (brasao) doc.addImage(brasao, "PNG", margin, 3, 18, 24);
      const x = margin + 23;
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.text("Prefeitura de Águas Lindas de Goiás", x, 10);
      doc.setFontSize(11);
      doc.text("Secretaria Municipal de Educação", x, 16);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text(
        "Gerência de Projetos e Programas Educacionais (GPPE) · EduConecta GPPE",
        x,
        22
      );
      doc.setFontSize(8);
      doc.text(`Gerado em ${geradoEm}`, pageW - margin, 10, { align: "right" });
      doc.text(`${rows.length} registros`, pageW - margin, 16, { align: "right" });
    };

    const footer = (page: number, total: number) => {
      doc.setTextColor(90, 90, 90);
      doc.setFontSize(8);
      doc.text(
        "SME/GPPE · EduConecta GPPE · gppeaguaslindassme.com.br",
        margin,
        pageH - 7
      );
      doc.text(`Página ${page} de ${total}`, pageW - margin, pageH - 7, {
        align: "right"
      });
    };

    // Larguras proporcionais: primeira coluna estreita, nome largo
    const usable = pageW - margin * 2;
    const weights = headers.map((h, i) => {
      const lower = h.toLowerCase();
      if (i === 0) return 1;
      if (lower.includes("unidade") || lower.includes("escola") || lower.includes("nome"))
        return 4.2;
      if (lower.includes("tipo")) return 1.2;
      return 1.8;
    });
    const weightSum = weights.reduce((a, b) => a + b, 0);
    const widths = weights.map((w) => (w / weightSum) * usable);

    let y = 0;
    const tableHeader = () => {
      doc.setFillColor(11, 42, 74);
      doc.rect(margin, y, usable, 8, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      let x = margin;
      headers.forEach((h, i) => {
        const align = i > 1 ? "right" : "left";
        doc.text(h, align === "right" ? x + widths[i] - 2 : x + 2, y + 5.5, { align });
        x += widths[i];
      });
      y += 8;
    };

    header();
    doc.setTextColor(11, 42, 74);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text(titulo, margin, 42);
    if (subtitle) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(70, 70, 70);
      doc.text(subtitle, margin, 48);
      y = 53;
    } else {
      y = 48;
    }
    tableHeader();

    doc.setFontSize(9);
    rows.forEach((row, index) => {
      if (y > pageH - 16) {
        doc.addPage();
        header();
        y = 38;
        tableHeader();
        doc.setFontSize(9);
      }
      if (index % 2 === 1) {
        doc.setFillColor(238, 243, 248);
        doc.rect(margin, y, usable, 7, "F");
      }
      let x = margin;
      headers.forEach((h, i) => {
        const text = formatCell(h, row[h]);
        const align = i > 1 ? "right" : "left";
        doc.setFont("helvetica", i === 1 ? "bold" : "normal");
        doc.setTextColor(30, 30, 30);
        const clipped = doc.splitTextToSize(text, widths[i] - 4)[0] ?? text;
        doc.text(clipped, align === "right" ? x + widths[i] - 2 : x + 2, y + 5, {
          align
        });
        x += widths[i];
      });
      y += 7;
    });

    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p += 1) {
      doc.setPage(p);
      footer(p, totalPages);
    }
    doc.save(`${filename}.pdf`);
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={exportExcel}
        disabled={!rows.length}
        aria-label={`Exportar ${filename} em CSV`}
        className="inline-flex h-10 items-center gap-2 rounded-xl bg-sme-navy px-4 text-sm font-semibold text-white transition hover:bg-sme-blue focus:outline-none focus:ring-2 focus:ring-sme-yellow focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
        CSV
      </button>
      <button
        type="button"
        onClick={exportPdf}
        disabled={!rows.length}
        aria-label={`Exportar ${filename} em PDF`}
        className="inline-flex h-10 items-center gap-2 rounded-xl border border-sme-line bg-white px-4 text-sm font-semibold text-sme-ink transition hover:bg-sme-surface focus:outline-none focus:ring-2 focus:ring-sme-yellow focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <FileText className="h-4 w-4" aria-hidden="true" />
        PDF
      </button>
      <span className="sr-only">
        <Download className="h-4 w-4" aria-hidden="true" />
      </span>
    </div>
  );
}
