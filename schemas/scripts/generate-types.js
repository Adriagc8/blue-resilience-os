#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const { compileFromFile } = require("json-schema-to-typescript");

const SCHEMAS_DIR = path.resolve(__dirname, "..");
const EVENTS_DIR = path.join(SCHEMAS_DIR, "events");
const OUT_DIR = path.join(SCHEMAS_DIR, "generated", "ts");

const EVENT_TYPES = [
  "cleanup_logged",
  "iot_signal",
  "lab_result",
  "pmds_dataset_ingested",
  "intervention_created",
  "intervention_updated",
];

async function generate() {
  if (!fs.existsSync(OUT_DIR)) {
    fs.mkdirSync(OUT_DIR, { recursive: true });
  }

  const opts = { bannerComment: "" };

  // Envelope
  const envelopePath = path.join(SCHEMAS_DIR, "envelope.json");
  const envelopeTs = await compileFromFile(envelopePath, opts);
  fs.writeFileSync(path.join(OUT_DIR, "envelope.d.ts"), envelopeTs, "utf8");
  console.log("Generated generated/ts/envelope.d.ts");

  // Event payloads
  for (const eventType of EVENT_TYPES) {
    const v1Path = path.join(EVENTS_DIR, eventType, "v1.json");
    if (!fs.existsSync(v1Path)) {
      console.warn("Skip (missing):", v1Path);
      continue;
    }
    const name = eventType.replace(/_/g, "-") + "-v1";
    const ts = await compileFromFile(v1Path, { ...opts, additionalProperties: false });
    const safeName = eventType.replace(/-/g, "_");
    const outFile = path.join(OUT_DIR, `${safeName}-v1.d.ts`);
    fs.writeFileSync(outFile, ts, "utf8");
    console.log("Generated generated/ts/" + path.basename(outFile));
  }

  // Index that re-exports envelope and payload types
  const indexLines = [
    "/* Auto-generated from schemas. Do not edit by hand. */",
    'export * from "./envelope";',
    ...EVENT_TYPES.map((t) => {
      const base = t.replace(/-/g, "_") + "-v1";
      return `export * from "./${base}";`;
    }),
  ];
  fs.writeFileSync(path.join(OUT_DIR, "index.d.ts"), indexLines.join("\n") + "\n", "utf8");
  console.log("Generated generated/ts/index.d.ts");
}

generate().catch((err) => {
  console.error(err);
  process.exit(1);
});
