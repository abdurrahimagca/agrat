import atkinson from "@fontsource/atkinson-hyperlegible/index.css?inline";
import atkinsonBold from "@fontsource/atkinson-hyperlegible/700.css?inline";
import atkinsonItalic from "@fontsource/atkinson-hyperlegible/400-italic.css?inline";
import geist from "@fontsource-variable/geist/index.css?inline";
import literata from "@fontsource-variable/literata/index.css?inline";
import literataItalic from "@fontsource-variable/literata/wght-italic.css?inline";
import sourceSerif from "@fontsource-variable/source-serif-4/index.css?inline";
import sourceSerifItalic from "@fontsource-variable/source-serif-4/wght-italic.css?inline";

export const fonts = {
  literata: {
    name: "Literata",
    family: "'Literata Variable', serif",
    css: literata + literataItalic,
  },
  "source-serif": {
    name: "Source Serif",
    family: "'Source Serif 4 Variable', serif",
    css: sourceSerif + sourceSerifItalic,
  },
  geist: { name: "Geist", family: "'Geist Variable', sans-serif", css: geist },
  atkinson: {
    name: "Atkinson Hyperlegible",
    family: "'Atkinson Hyperlegible', sans-serif",
    css: atkinson + atkinsonBold + atkinsonItalic,
  },
};

/** "original" keeps the fonts of the book. */
export type FontId = "original" | keyof typeof fonts;

/** The CSS that loads a font inside a book. A book's own address is a blob, so files need the origin in front. */
export const fontFaces = ({ css }: { css: string }) =>
  css.replaceAll("url(/", `url(${location.origin}/`);
