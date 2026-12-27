import { z } from "zod";

// Albanian wording for zod's built-in messages, so a schema without its own message never shows English.

const FORMATS: Record<string, string> = {
  email: "Emaili nuk është i vlefshëm.",
  url: "Linku nuk është i vlefshëm.",
  uuid: "Zgjedhja nuk është e vlefshme.",
  date: "Data nuk është e vlefshme.",
  datetime: "Data nuk është e vlefshme.",
  time: "Ora nuk është e vlefshme.",
};

z.config({
  localeError: (issue) => {
    switch (issue.code) {
      case "invalid_type":
        return issue.input === undefined || issue.input === null ? "Kjo fushë është e detyrueshme." : "Vlera nuk është e vlefshme.";
      case "too_small":
        if (issue.origin === "string") return Number(issue.minimum) <= 1 ? "Kjo fushë është e detyrueshme." : `Duhen të paktën ${issue.minimum} shenja.`;
        if (issue.origin === "array") return `Duhen të paktën ${issue.minimum}.`;
        return issue.inclusive === false ? `Duhet të jetë më shumë se ${issue.minimum}.` : `Duhet të jetë të paktën ${issue.minimum}.`;
      case "too_big":
        if (issue.origin === "string") return `Lejohen deri në ${issue.maximum} shenja.`;
        if (issue.origin === "array") return `Lejohen deri në ${issue.maximum}.`;
        return issue.inclusive === false ? `Duhet të jetë më pak se ${issue.maximum}.` : `Duhet të jetë deri në ${issue.maximum}.`;
      case "invalid_format":
        return FORMATS[issue.format] ?? "Formati nuk është i vlefshëm.";
      case "invalid_value":
        return "Zgjedhja nuk është e vlefshme.";
      default:
        return "Vlera nuk është e vlefshme.";
    }
  },
});
