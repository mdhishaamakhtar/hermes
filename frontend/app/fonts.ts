import { Archivo, Azeret_Mono, Schibsted_Grotesk } from "next/font/google";

/*
 * Archivo sets questions and headlines, Schibsted Grotesk the interface, and
 * Azeret Mono data and anything typed: its slashed zero keeps "0" and "O" apart
 * in a projected join code. Shared with global-error, which renders its own
 * document.
 */
export const sans = Schibsted_Grotesk({
  subsets: ["latin"],
  variable: "--font-schibsted",
  display: "swap",
});

export const mono = Azeret_Mono({
  subsets: ["latin"],
  variable: "--font-azeret",
  display: "swap",
});

export const display = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});
