declare module "pdfkit" {
  import { Readable } from "stream";

  interface PdfTextOptions {
    width?: number;
    align?: "left" | "center" | "right" | "justify";
    lineBreak?: boolean;
    ellipsis?: boolean | string;
    lineGap?: number;
  }

  class PDFDocument extends Readable {
    page: {
      width: number;
      height: number;
      margins: { top: number; bottom: number; left: number; right: number };
    };
    x: number;
    y: number;

    constructor(options?: { size?: string; margin?: number });

    registerFont(name: string, src: string): this;
    font(name: string): this;
    fontSize(size: number): this;
    fillColor(color: string): this;
    text(text: string, options?: PdfTextOptions): this;
    text(text: string, x: number, y: number, options?: PdfTextOptions): this;
    moveDown(lines?: number): this;
    addPage(): this;
    save(): this;
    restore(): this;
    rect(x: number, y: number, w: number, h: number): this;
    fill(color?: string): this;
    end(): void;
  }

  export = PDFDocument;
}
