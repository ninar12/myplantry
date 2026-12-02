import { GoogleGenAI } from "@google/genai";

export const ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_GEMINI_API_KEY! });

// Primary model for every Gemini call site. Override with the GEMINI_MODEL env var
// (e.g. in Vercel) to switch models without a code change if Google retires this one.
export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

// Google-maintained alias that always points at a current Flash model. Used as a
// fallback when the primary model call fails (retired model, transient 5xx, etc.).
export const GEMINI_FALLBACK_MODEL = "gemini-flash-latest";
